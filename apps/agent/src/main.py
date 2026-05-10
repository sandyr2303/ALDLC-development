"""FastAPI server — ALDLC Agent Orchestration API.

Routes:
  POST /dispatch          — Start a new agent task (requirements / build / monitoring)
  GET  /status/:task_id   — Get task status + cost + current state
  POST /cancel/:task_id   — Cancel a running task
  POST /approve/:task_id  — Human approval: resume a waiting_approval task
  POST /reject/:task_id   — Human rejection: fail a waiting_approval task
  POST /webhook/alert     — Inbound webhook from CloudWatch/Datadog/Sentry/PagerDuty
"""

from __future__ import annotations

import asyncio
import uuid
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Literal

import structlog
import uvicorn
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from src.config import get_settings
from src.loops.build.graph import compile_build_graph
from src.loops.build.state import BuildState
from src.loops.monitoring.graph import compile_monitoring_graph
from src.loops.monitoring.state import MonitoringState
from src.loops.requirements.graph import compile_requirements_graph
from src.loops.requirements.state import RequirementsState
from src.observability.langsmith import configure_langsmith, configure_logging

logger = structlog.get_logger(__name__)

# ── Global compiled graphs (compiled once at startup) ──────────────────────────
_graphs: dict[str, Any] = {}
_task_registry: dict[str, dict[str, Any]] = {}


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    configure_logging()
    configure_langsmith()

    logger.info("agent.startup", version="0.1.0")

    from langgraph.checkpoint.memory import MemorySaver

    checkpointer = MemorySaver()
    _graphs["requirements"] = compile_requirements_graph(checkpointer=checkpointer)
    _graphs["build"] = compile_build_graph(checkpointer=checkpointer)
    _graphs["monitoring"] = compile_monitoring_graph(checkpointer=checkpointer)

    logger.info("agent.graphs_compiled", loop_count=len(_graphs))
    yield
    logger.info("agent.shutdown")


app = FastAPI(
    title="ALDLC Agent Orchestration API",
    version="0.1.0",
    description="Enterprise AI-powered SDLC automation agent layer",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Auth dependency ───────────────────────────────────────────────────────────

async def verify_api_key(request: Request) -> None:
    s = get_settings()
    auth_header = request.headers.get("Authorization", "")
    expected = f"Bearer {s.api_secret_key.get_secret_value()}"
    if auth_header != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing API key",
        )


# ── Request / Response models ─────────────────────────────────────────────────

class DispatchRequest(BaseModel):
    loop: Literal["requirements", "build", "monitoring"]
    project_id: str = Field(..., min_length=1, max_length=128)
    payload: dict[str, Any] = Field(default_factory=dict)
    metadata: dict[str, Any] = Field(default_factory=dict)


class DispatchResponse(BaseModel):
    task_id: str
    loop: str
    project_id: str
    status: str
    message: str


class TaskStatusResponse(BaseModel):
    task_id: str
    loop: str
    project_id: str
    status: str
    cost_usd: float
    tokens_used: int
    pr_url: str | None
    error: str | None
    metadata: dict[str, Any]


class ApprovalRequest(BaseModel):
    feedback: str | None = None
    approved_by: str = "human"


class AlertWebhookPayload(BaseModel):
    source: Literal["cloudwatch", "datadog", "sentry", "pagerduty"]
    project_id: str
    alert: dict[str, Any]


# ── Routes ────────────────────────────────────────────────────────────────────

@app.post(
    "/dispatch",
    response_model=DispatchResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(verify_api_key)],
)
async def dispatch(
    req: DispatchRequest,
    background_tasks: BackgroundTasks,
) -> DispatchResponse:
    """
    Dispatch a new agent task.

    - loop=requirements: starts Loop 1 (signal ingestion → spec → approval)
    - loop=build: starts Loop 2 (spec → code → security → PR → approval)
    - loop=monitoring: starts Loop 3 (alert → RCA → fix → PR → approval)
    """
    task_id = str(uuid.uuid4())
    graph = _graphs.get(req.loop)
    if graph is None:
        raise HTTPException(status_code=400, detail=f"Unknown loop: {req.loop!r}")

    initial_state = _build_initial_state(req, task_id)
    _task_registry[task_id] = {
        "loop": req.loop,
        "project_id": req.project_id,
        "status": "running",
        "cost_usd": 0.0,
        "tokens_used": 0,
        "pr_url": None,
        "error": None,
        "metadata": req.metadata,
    }

    background_tasks.add_task(_run_graph, graph, task_id, initial_state, req.loop)

    logger.info("dispatch.accepted", task_id=task_id, loop=req.loop, project_id=req.project_id)

    return DispatchResponse(
        task_id=task_id,
        loop=req.loop,
        project_id=req.project_id,
        status="running",
        message=f"Task {task_id} dispatched to {req.loop} loop",
    )


@app.get(
    "/status/{task_id}",
    response_model=TaskStatusResponse,
    dependencies=[Depends(verify_api_key)],
)
async def get_status(task_id: str) -> TaskStatusResponse:
    """Get current status, cost, and PR URL for a task."""
    info = _task_registry.get(task_id)
    if info is None:
        raise HTTPException(status_code=404, detail=f"Task {task_id!r} not found")

    return TaskStatusResponse(
        task_id=task_id,
        loop=info["loop"],
        project_id=info["project_id"],
        status=info["status"],
        cost_usd=info.get("cost_usd", 0.0),
        tokens_used=info.get("tokens_used", 0),
        pr_url=info.get("pr_url"),
        error=info.get("error"),
        metadata=info.get("metadata", {}),
    )


@app.post(
    "/cancel/{task_id}",
    dependencies=[Depends(verify_api_key)],
)
async def cancel_task(task_id: str) -> JSONResponse:
    """Cancel a running task. Cannot cancel tasks in waiting_approval state."""
    info = _task_registry.get(task_id)
    if info is None:
        raise HTTPException(status_code=404, detail=f"Task {task_id!r} not found")

    if info["status"] == "waiting_approval":
        raise HTTPException(
            status_code=409,
            detail="Cannot cancel a task waiting for human approval — use /reject instead",
        )

    if info["status"] in ("approved", "failed"):
        raise HTTPException(
            status_code=409,
            detail=f"Task is already in terminal state: {info['status']!r}",
        )

    _task_registry[task_id]["status"] = "failed"
    _task_registry[task_id]["error"] = "Cancelled by user"
    logger.info("task.cancelled", task_id=task_id)

    return JSONResponse({"task_id": task_id, "status": "cancelled"})


@app.post(
    "/approve/{task_id}",
    dependencies=[Depends(verify_api_key)],
)
async def approve_task(
    task_id: str,
    req: ApprovalRequest,
    background_tasks: BackgroundTasks,
) -> JSONResponse:
    """
    Human approval webhook — resumes a task that is waiting_approval.

    For the requirements loop: resumes write_back.
    For the build loop: triggers PR merge notification.
    For the monitoring loop: resumes notify_human (sends Slack message).
    """
    info = _task_registry.get(task_id)
    if info is None:
        raise HTTPException(status_code=404, detail=f"Task {task_id!r} not found")

    if info["status"] != "waiting_approval":
        raise HTTPException(
            status_code=409,
            detail=f"Task is not waiting for approval (status={info['status']!r})",
        )

    graph = _graphs.get(info["loop"])
    if graph is None:
        raise HTTPException(status_code=500, detail="Graph not found for loop")

    _task_registry[task_id]["status"] = "approved"
    _task_registry[task_id]["approved_by"] = req.approved_by

    background_tasks.add_task(
        _resume_graph,
        graph,
        task_id,
        info["loop"],
        {"status": "approved", "human_feedback": req.feedback},
    )

    logger.info("task.approved", task_id=task_id, approved_by=req.approved_by)
    return JSONResponse({"task_id": task_id, "status": "approved"})


@app.post(
    "/reject/{task_id}",
    dependencies=[Depends(verify_api_key)],
)
async def reject_task(
    task_id: str,
    req: ApprovalRequest,
) -> JSONResponse:
    """Human rejection — marks the task as failed and records feedback."""
    info = _task_registry.get(task_id)
    if info is None:
        raise HTTPException(status_code=404, detail=f"Task {task_id!r} not found")

    if info["status"] != "waiting_approval":
        raise HTTPException(
            status_code=409,
            detail=f"Task is not waiting for approval (status={info['status']!r})",
        )

    _task_registry[task_id]["status"] = "failed"
    _task_registry[task_id]["error"] = f"Rejected by human: {req.feedback or 'No reason given'}"

    logger.info("task.rejected", task_id=task_id, feedback=req.feedback)
    return JSONResponse({"task_id": task_id, "status": "rejected"})


@app.post(
    "/webhook/alert",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(verify_api_key)],
)
async def inbound_alert(
    payload: AlertWebhookPayload,
    background_tasks: BackgroundTasks,
) -> JSONResponse:
    """
    Receive production alerts from CloudWatch / Datadog / Sentry / PagerDuty.
    Automatically dispatches Loop 3 (monitoring) for the affected project.
    """
    task_id = str(uuid.uuid4())
    graph = _graphs["monitoring"]

    initial_state: MonitoringState = {  # type: ignore[typeddict-item]
        "task_id": task_id,
        "project_id": payload.project_id,
        "alert": {  # type: ignore[typeddict-item]
            "source": payload.source,
            "raw": payload.alert,
            **payload.alert,
        },
        "logs": "",
        "traces": [],
        "git_blame": "",
        "deployment_history": [],
        "root_cause": None,
        "fix_code": {},
        "test_results_json": None,
        "security_scan": None,
        "pr_url": None,
        "status": "running",
        "human_notified": False,
        "error": None,
        "cost_usd": 0.0,
        "tokens_used": 0,
        "messages": [],
    }

    _task_registry[task_id] = {
        "loop": "monitoring",
        "project_id": payload.project_id,
        "status": "running",
        "cost_usd": 0.0,
        "tokens_used": 0,
        "pr_url": None,
        "error": None,
        "metadata": {"alert_source": payload.source},
    }

    background_tasks.add_task(_run_graph, graph, task_id, initial_state, "monitoring")

    logger.info(
        "webhook.alert_received",
        task_id=task_id,
        source=payload.source,
        project_id=payload.project_id,
    )

    return JSONResponse(
        {"task_id": task_id, "status": "running", "message": "Monitoring loop dispatched"}
    )


@app.get("/health")
async def health() -> JSONResponse:
    return JSONResponse({"status": "ok", "graphs": list(_graphs.keys())})


# ── Background task executors ─────────────────────────────────────────────────

async def _run_graph(
    graph: Any,
    task_id: str,
    initial_state: dict[str, Any],
    loop_name: str,
) -> None:
    """Execute a LangGraph graph in the background, updating the task registry."""
    config = {"configurable": {"thread_id": task_id}}

    try:
        logger.info("graph.run.start", task_id=task_id, loop=loop_name)
        final_state: dict[str, Any] = await graph.ainvoke(initial_state, config=config)

        info = _task_registry.get(task_id, {})
        info["status"] = final_state.get("status", "failed")
        info["cost_usd"] = final_state.get("cost_usd", 0.0)
        info["tokens_used"] = final_state.get("tokens_used", 0)
        info["pr_url"] = final_state.get("pr_url")
        info["error"] = final_state.get("error")
        _task_registry[task_id] = info

        logger.info(
            "graph.run.done",
            task_id=task_id,
            loop=loop_name,
            status=info["status"],
            cost_usd=info["cost_usd"],
        )

    except asyncio.CancelledError:
        _task_registry.get(task_id, {})["status"] = "failed"
        _task_registry.get(task_id, {})["error"] = "Task cancelled"
        logger.warning("graph.run.cancelled", task_id=task_id)

    except Exception as exc:
        err_msg = f"{type(exc).__name__}: {exc}"
        info = _task_registry.get(task_id, {})
        info["status"] = "failed"
        info["error"] = err_msg
        _task_registry[task_id] = info
        logger.exception("graph.run.error", task_id=task_id, loop=loop_name, error=err_msg)


async def _resume_graph(
    graph: Any,
    task_id: str,
    loop_name: str,
    state_update: dict[str, Any],
) -> None:
    """Resume an interrupted LangGraph (after human approval)."""
    config = {"configurable": {"thread_id": task_id}}

    try:
        logger.info("graph.resume.start", task_id=task_id, loop=loop_name)

        # Update the checkpointed state with approval info
        await graph.aupdate_state(config, state_update)

        # Resume execution from the interrupt point
        final_state: dict[str, Any] = await graph.ainvoke(None, config=config)

        info = _task_registry.get(task_id, {})
        info["status"] = final_state.get("status", "approved")
        info["cost_usd"] = final_state.get("cost_usd", info.get("cost_usd", 0.0))
        info["tokens_used"] = final_state.get("tokens_used", info.get("tokens_used", 0))
        info["pr_url"] = final_state.get("pr_url", info.get("pr_url"))
        _task_registry[task_id] = info

        logger.info("graph.resume.done", task_id=task_id, loop=loop_name, status=info["status"])

    except Exception as exc:
        err_msg = f"{type(exc).__name__}: {exc}"
        _task_registry.get(task_id, {})["error"] = err_msg
        logger.exception("graph.resume.error", task_id=task_id, error=err_msg)


# ── State builder ─────────────────────────────────────────────────────────────

def _build_initial_state(req: DispatchRequest, task_id: str) -> dict[str, Any]:
    base: dict[str, Any] = {
        "task_id": task_id,
        "project_id": req.project_id,
        "cost_usd": 0.0,
        "tokens_used": 0,
        "error": None,
        "messages": [],
    }

    if req.loop == "requirements":
        return {
            **base,
            "raw_signals": [],
            "ingestion_sources": [],
            "clusters": [],
            "spec": None,
            "jira_ticket_id": None,
            "linear_issue_id": None,
            "status": "running",
            "human_feedback": None,
        }

    if req.loop == "build":
        spec = req.payload.get("spec")
        if not spec:
            raise HTTPException(
                status_code=422,
                detail="Build loop requires payload.spec (requirements spec dict)",
            )
        return {
            **base,
            "spec": spec,
            "architecture_plan": "",
            "generated_code": {},
            "test_code": {},
            "security_scan_result": None,
            "security_retry_count": 0,
            "pr_url": None,
            "status": "running",
        }

    if req.loop == "monitoring":
        alert = req.payload.get("alert")
        if not alert:
            raise HTTPException(
                status_code=422,
                detail="Monitoring loop requires payload.alert",
            )
        return {
            **base,
            "alert": alert,
            "logs": "",
            "traces": [],
            "git_blame": "",
            "deployment_history": [],
            "root_cause": None,
            "fix_code": {},
            "test_results_json": None,
            "security_scan": None,
            "pr_url": None,
            "status": "running",
            "human_notified": False,
        }

    raise HTTPException(status_code=400, detail=f"Unknown loop: {req.loop!r}")


# ── Entrypoint ────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    s = get_settings()
    uvicorn.run(
        "src.main:app",
        host=s.api_host,
        port=s.api_port,
        reload=s.environment == "development",
        log_level=s.log_level.lower(),
        access_log=True,
    )
