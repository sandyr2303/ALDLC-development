"""BaseAgent — shared scaffolding for all ALDLC agents."""

from __future__ import annotations

import time
import uuid
from typing import Any

import httpx
import structlog

from src.config import get_settings
from src.memory.project_memory import ProjectMemoryManager
from src.model_router import ModelResponse, ModelRouter, TaskType
from src.observability.langsmith import trace_task

logger = structlog.get_logger(__name__)


class BaseAgent:
    """
    Base class for all ALDLC agents.

    Provides:
    - Model routing (never hardcodes a model)
    - Mem0-backed project memory
    - Structured activity logging back to the internal API
    - Retry-aware invocation helpers
    """

    def __init__(self, agent_id: str, project_id: str) -> None:
        self.agent_id = agent_id
        self.project_id = project_id
        self.mem0_client = ProjectMemoryManager(project_id=project_id, agent_id=agent_id)
        self.router = ModelRouter()
        self._settings = get_settings()
        self._http = httpx.AsyncClient(
            base_url=self._settings.internal_api_base_url,
            headers={"Authorization": f"Bearer {self._settings.api_secret_key.get_secret_value()}"},
            timeout=30.0,
        )

    # ── Core invocation ───────────────────────────────────────────────────────

    async def invoke(
        self,
        task_type: TaskType,
        messages: list[dict[str, str]],
        *,
        task_id: str,
        temperature: float = 0.2,
        max_tokens: int = 8192,
        node_name: str = "invoke",
    ) -> ModelResponse:
        """Route and invoke the appropriate model; log the action."""
        from langchain_core.messages import HumanMessage, SystemMessage

        lc_messages = []
        for m in messages:
            if m["role"] == "system":
                lc_messages.append(SystemMessage(content=m["content"]))
            else:
                lc_messages.append(HumanMessage(content=m["content"]))

        with trace_task(task_id, loop_name=type(self).__name__, node_name=node_name):
            response = await self.router.invoke(
                task_type,
                lc_messages,
                temperature=temperature,
                max_tokens=max_tokens,
            )

        await self.log_action(
            task_id=task_id,
            action=node_name,
            model_used=response.model_id,
            tokens_used=response.tokens_used,
            cost_usd=response.cost_usd,
        )

        return response

    # ── Activity logging ──────────────────────────────────────────────────────

    async def log_action(
        self,
        task_id: str,
        action: str,
        model_used: str,
        tokens_used: int,
        cost_usd: float,
        error_type: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> None:
        """Post an activity record to the internal API /activity endpoint."""
        payload: dict[str, Any] = {
            "task_id": task_id,
            "agent_id": self.agent_id,
            "project_id": self.project_id,
            "action": action,
            "model_used": model_used,
            "tokens_used": tokens_used,
            "cost_usd": cost_usd,
            "timestamp": time.time(),
        }
        if error_type:
            payload["error_type"] = error_type
        if extra:
            payload.update(extra)

        try:
            resp = await self._http.post("/activity", json=payload)
            resp.raise_for_status()
        except Exception as exc:
            logger.warning(
                "agent.log_action_failed",
                agent_id=self.agent_id,
                task_id=task_id,
                error=str(exc),
            )

    # ── Memory helpers ────────────────────────────────────────────────────────

    async def remember(
        self,
        content: str | dict[str, Any],
        memory_type: str,
        task_id: str,
    ) -> str:
        return await self.mem0_client.store(content, memory_type=memory_type, task_id=task_id)

    async def recall(self, query: str, *, limit: int = 5) -> list[dict[str, Any]]:
        return await self.mem0_client.recall_project_context(query)

    # ── Lifecycle ─────────────────────────────────────────────────────────────

    async def close(self) -> None:
        await self._http.aclose()

    async def __aenter__(self) -> "BaseAgent":
        return self

    async def __aexit__(self, *_: Any) -> None:
        await self.close()

    @staticmethod
    def new_task_id() -> str:
        return str(uuid.uuid4())
