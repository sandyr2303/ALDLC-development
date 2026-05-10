"""Node functions for the Requirements Discovery loop."""

from __future__ import annotations

import json
import time
import uuid
from typing import Any

import httpx
import structlog

from src.config import get_settings
from src.loops.requirements.state import (
    AcceptanceCriterion,
    Cluster,
    RawSignal,
    RequirementsSpec,
    RequirementsState,
)
from src.model_router import ModelRouter
from src.observability.langsmith import trace_task

logger = structlog.get_logger(__name__)
router = ModelRouter()


# ── Node: ingest ──────────────────────────────────────────────────────────────

async def ingest(state: RequirementsState) -> dict[str, Any]:
    """
    Ingest signals from Jira, Slack, Notion, GitHub, Gmail via MCP servers.

    Each MCP call is made via the internal MCP gateway. Signals are deduplicated
    by source_id before being returned.
    """
    task_id = state["task_id"]
    project_id = state["project_id"]
    s = get_settings()

    with trace_task(task_id, "requirements", "ingest"):
        logger.info("requirements.ingest.start", task_id=task_id, project_id=project_id)

        all_signals: list[RawSignal] = []
        ingested_sources: list[str] = []
        seen_ids: set[str] = set()

        async with httpx.AsyncClient(timeout=30.0) as client:
            # ── Jira ──────────────────────────────────────────────────────────
            try:
                resp = await client.post(
                    s.mcp_jira_url + "/tools/search_issues",
                    json={
                        "project_key": project_id,
                        "status": ["Open", "In Progress", "Backlog"],
                        "max_results": 50,
                    },
                    headers={"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"},
                )
                resp.raise_for_status()
                for issue in resp.json().get("issues", []):
                    sid = f"jira:{issue['id']}"
                    if sid not in seen_ids:
                        seen_ids.add(sid)
                        all_signals.append(
                            RawSignal(
                                source="jira",
                                source_id=issue["id"],
                                content=f"{issue.get('summary','')}\n{issue.get('description','')}",
                                author=issue.get("reporter", ""),
                                timestamp=_parse_ts(issue.get("created")),
                                url=issue.get("url"),
                            )
                        )
                ingested_sources.append("jira")
            except Exception as exc:
                logger.warning("requirements.ingest.jira_failed", error=str(exc))

            # ── Slack ──────────────────────────────────────────────────────────
            try:
                resp = await client.post(
                    s.mcp_slack_url + "/tools/search_messages",
                    json={"query": f"project:{project_id}", "count": 100},
                    headers={"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"},
                )
                resp.raise_for_status()
                for msg in resp.json().get("messages", []):
                    sid = f"slack:{msg['ts']}"
                    if sid not in seen_ids:
                        seen_ids.add(sid)
                        all_signals.append(
                            RawSignal(
                                source="slack",
                                source_id=msg["ts"],
                                content=msg.get("text", ""),
                                author=msg.get("user", ""),
                                timestamp=float(msg.get("ts", 0)),
                                url=msg.get("permalink"),
                            )
                        )
                ingested_sources.append("slack")
            except Exception as exc:
                logger.warning("requirements.ingest.slack_failed", error=str(exc))

            # ── Notion ────────────────────────────────────────────────────────
            try:
                resp = await client.post(
                    s.mcp_notion_url + "/tools/search",
                    json={"query": project_id, "page_size": 30},
                    headers={"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"},
                )
                resp.raise_for_status()
                for page in resp.json().get("results", []):
                    sid = f"notion:{page['id']}"
                    if sid not in seen_ids:
                        seen_ids.add(sid)
                        all_signals.append(
                            RawSignal(
                                source="notion",
                                source_id=page["id"],
                                content=_extract_notion_text(page),
                                author=page.get("created_by", {}).get("name", ""),
                                timestamp=_parse_ts(page.get("created_time")),
                                url=page.get("url"),
                            )
                        )
                ingested_sources.append("notion")
            except Exception as exc:
                logger.warning("requirements.ingest.notion_failed", error=str(exc))

            # ── GitHub ────────────────────────────────────────────────────────
            try:
                resp = await client.post(
                    s.mcp_github_url + "/tools/search_issues",
                    json={"query": f"project:{project_id} is:open", "per_page": 30},
                    headers={"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"},
                )
                resp.raise_for_status()
                for issue in resp.json().get("items", []):
                    sid = f"github:{issue['id']}"
                    if sid not in seen_ids:
                        seen_ids.add(sid)
                        all_signals.append(
                            RawSignal(
                                source="github",
                                source_id=str(issue["id"]),
                                content=f"{issue.get('title','')}\n{issue.get('body','')}",
                                author=issue.get("user", {}).get("login", ""),
                                timestamp=_parse_ts(issue.get("created_at")),
                                url=issue.get("html_url"),
                            )
                        )
                ingested_sources.append("github")
            except Exception as exc:
                logger.warning("requirements.ingest.github_failed", error=str(exc))

            # ── Gmail ─────────────────────────────────────────────────────────
            try:
                resp = await client.post(
                    s.mcp_gmail_url + "/tools/search_threads",
                    json={"query": f"subject:{project_id}", "max_results": 20},
                    headers={"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"},
                )
                resp.raise_for_status()
                for thread in resp.json().get("threads", []):
                    sid = f"gmail:{thread['id']}"
                    if sid not in seen_ids:
                        seen_ids.add(sid)
                        all_signals.append(
                            RawSignal(
                                source="gmail",
                                source_id=thread["id"],
                                content=thread.get("snippet", ""),
                                author=thread.get("from", ""),
                                timestamp=_parse_ts(thread.get("internalDate")),
                                url=None,
                            )
                        )
                ingested_sources.append("gmail")
            except Exception as exc:
                logger.warning("requirements.ingest.gmail_failed", error=str(exc))

        logger.info(
            "requirements.ingest.complete",
            task_id=task_id,
            signal_count=len(all_signals),
            sources=ingested_sources,
        )

        return {
            "raw_signals": all_signals,
            "ingestion_sources": ingested_sources,
        }


# ── Node: cluster ─────────────────────────────────────────────────────────────

async def cluster(state: RequirementsState) -> dict[str, Any]:
    """
    Cluster raw signals by theme using Gemini (long_context) for synthesis.
    Scores each cluster by business impact.
    """
    task_id = state["task_id"]
    signals = state["raw_signals"]

    if not signals:
        return {"clusters": [], "cost_usd": 0.0, "tokens_used": 0}

    with trace_task(task_id, "requirements", "cluster"):
        signals_json = json.dumps(
            [
                {
                    "source": s["source"],
                    "source_id": s["source_id"],
                    "content": s["content"][:500],
                    "author": s["author"],
                    "url": s.get("url"),
                }
                for s in signals
            ],
            indent=2,
        )

        from langchain_core.messages import HumanMessage, SystemMessage

        messages = [
            SystemMessage(
                content=(
                    "You are a product analyst. Group the following signals by theme. "
                    "For each cluster assign:\n"
                    "  - theme: string\n"
                    "  - signal_ids: list of source_id values\n"
                    "  - business_impact_score: float 0.0-1.0\n"
                    "  - rationale: string\n\n"
                    "Return JSON array of cluster objects."
                )
            ),
            HumanMessage(content=f"SIGNALS:\n```json\n{signals_json}\n```\n\nCluster these signals."),
        ]

        response = await router.invoke("long_context", messages)

        raw_clusters = _safe_json_parse(response.content, default=[])

        # Build signal lookup
        signal_map = {s["source_id"]: s for s in signals}

        clusters: list[Cluster] = []
        for rc in raw_clusters:
            matched: list[RawSignal] = []
            for sid in rc.get("signal_ids", []):
                if sid in signal_map:
                    matched.append(signal_map[sid])

            clusters.append(
                Cluster(
                    theme=rc.get("theme", "Uncategorized"),
                    signals=matched,
                    business_impact_score=float(rc.get("business_impact_score", 0.5)),
                    signal_count=len(matched),
                )
            )

        # Sort by business impact descending
        clusters.sort(key=lambda c: c["business_impact_score"], reverse=True)

        logger.info(
            "requirements.cluster.complete",
            task_id=task_id,
            cluster_count=len(clusters),
            cost_usd=response.cost_usd,
        )

        return {
            "clusters": clusters,
            "cost_usd": state.get("cost_usd", 0.0) + response.cost_usd,
            "tokens_used": state.get("tokens_used", 0) + response.tokens_used,
        }


# ── Node: score ───────────────────────────────────────────────────────────────

async def score(state: RequirementsState) -> dict[str, Any]:
    """
    Re-score clusters considering business context and urgency signals.
    Uses deepseek-v4 (formatting/scoring) for cost efficiency.
    """
    task_id = state["task_id"]
    clusters = state["clusters"]

    if not clusters:
        return {}

    with trace_task(task_id, "requirements", "score"):
        clusters_summary = [
            {
                "theme": c["theme"],
                "signal_count": c["signal_count"],
                "business_impact_score": c["business_impact_score"],
                "sample_signals": [
                    s["content"][:200] for s in c["signals"][:3]
                ],
            }
            for c in clusters
        ]

        from langchain_core.messages import HumanMessage, SystemMessage

        messages = [
            SystemMessage(
                content=(
                    "Re-score each cluster. Consider: frequency of mention, "
                    "recency, author seniority signals (CEO/CTO = high), "
                    "revenue impact keywords (churn, revenue, outage). "
                    "Return JSON array with fields: theme, business_impact_score (0-1)."
                )
            ),
            HumanMessage(
                content=f"CLUSTERS:\n```json\n{json.dumps(clusters_summary, indent=2)}\n```"
            ),
        ]

        response = await router.invoke("formatting", messages)
        scored = _safe_json_parse(response.content, default=[])

        # Merge scores back
        score_map = {s.get("theme"): s.get("business_impact_score") for s in scored}
        updated_clusters = []
        for c in clusters:
            new_score = score_map.get(c["theme"])
            if new_score is not None:
                updated = dict(c)
                updated["business_impact_score"] = float(new_score)
                updated_clusters.append(updated)
            else:
                updated_clusters.append(c)

        updated_clusters.sort(key=lambda c: c["business_impact_score"], reverse=True)

        return {
            "clusters": updated_clusters,
            "cost_usd": state.get("cost_usd", 0.0) + response.cost_usd,
            "tokens_used": state.get("tokens_used", 0) + response.tokens_used,
        }


# ── Node: generate_spec ───────────────────────────────────────────────────────

async def generate_spec(state: RequirementsState) -> dict[str, Any]:
    """
    Generate a structured requirements spec from clusters.
    Uses claude-opus-4-7 for architecture-quality reasoning.
    """
    task_id = state["task_id"]
    clusters = state["clusters"]
    project_id = state["project_id"]

    with trace_task(task_id, "requirements", "generate_spec"):
        clusters_json = json.dumps(
            [
                {
                    "theme": c["theme"],
                    "business_impact_score": c["business_impact_score"],
                    "signal_count": c["signal_count"],
                    "signals": [
                        {"source": s["source"], "content": s["content"][:300], "source_id": s["source_id"]}
                        for s in c["signals"][:5]
                    ],
                }
                for c in clusters
            ],
            indent=2,
        )

        from langchain_core.messages import HumanMessage, SystemMessage

        messages = [
            SystemMessage(
                content=(
                    "You are a senior product manager. Generate a structured requirements spec.\n\n"
                    "The spec must include:\n"
                    "- title: concise project title\n"
                    "- summary: 2-3 sentence overview\n"
                    "- acceptance_criteria: list of {id, description, provenance}\n"
                    "  where provenance = list of source_ids that motivated this criterion\n"
                    "- priority: critical|high|medium|low\n"
                    "- estimated_effort_days: float or null\n"
                    "- provenance: all contributing source_ids\n\n"
                    "Return valid JSON."
                )
            ),
            HumanMessage(
                content=(
                    f"PROJECT ID: {project_id}\n\n"
                    f"SIGNAL CLUSTERS:\n```json\n{clusters_json}\n```\n\n"
                    "Generate the requirements spec."
                )
            ),
        ]

        response = await router.invoke("architecture", messages)
        spec_raw = _safe_json_parse(response.content, default={})

        # Build typed spec
        spec = RequirementsSpec(
            title=spec_raw.get("title", f"Spec for {project_id}"),
            summary=spec_raw.get("summary", ""),
            clusters=clusters,
            acceptance_criteria=[
                AcceptanceCriterion(
                    id=ac.get("id", str(uuid.uuid4())[:8]),
                    description=ac.get("description", ""),
                    provenance=ac.get("provenance", []),
                )
                for ac in spec_raw.get("acceptance_criteria", [])
            ],
            priority=spec_raw.get("priority", "medium"),  # type: ignore[arg-type]
            estimated_effort_days=spec_raw.get("estimated_effort_days"),
            provenance=spec_raw.get("provenance", []),
            generated_at=time.time(),
        )

        logger.info(
            "requirements.generate_spec.complete",
            task_id=task_id,
            title=spec["title"],
            criteria_count=len(spec["acceptance_criteria"]),
            cost_usd=response.cost_usd,
        )

        return {
            "spec": spec,
            "status": "waiting_approval",
            "cost_usd": state.get("cost_usd", 0.0) + response.cost_usd,
            "tokens_used": state.get("tokens_used", 0) + response.tokens_used,
        }


# ── Node: write_back ──────────────────────────────────────────────────────────

async def write_back(state: RequirementsState) -> dict[str, Any]:
    """
    Write the approved spec back to Jira and/or Linear.
    Only runs after human approval.
    """
    task_id = state["task_id"]
    spec = state["spec"]
    s = get_settings()

    if spec is None:
        return {"error": "No spec to write back"}

    with trace_task(task_id, "requirements", "write_back"):
        jira_ticket_id: str | None = None
        linear_issue_id: str | None = None

        async with httpx.AsyncClient(timeout=30.0) as client:
            # ── Write to Jira ─────────────────────────────────────────────────
            try:
                ac_text = "\n".join(
                    f"- [{ac['id']}] {ac['description']}" for ac in spec["acceptance_criteria"]
                )
                resp = await client.post(
                    s.mcp_jira_url + "/tools/create_issue",
                    json={
                        "project_key": state["project_id"],
                        "issue_type": "Epic",
                        "summary": spec["title"],
                        "description": (
                            f"{spec['summary']}\n\n"
                            f"## Acceptance Criteria\n{ac_text}\n\n"
                            f"*Priority: {spec['priority']} | "
                            f"Effort: {spec.get('estimated_effort_days', 'TBD')} days*\n\n"
                            f"*Generated by ALDLC AI at task {task_id}*"
                        ),
                        "priority": spec["priority"],
                    },
                    headers={"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"},
                )
                resp.raise_for_status()
                jira_ticket_id = resp.json().get("id")
                logger.info(
                    "requirements.write_back.jira", task_id=task_id, ticket_id=jira_ticket_id
                )
            except Exception as exc:
                logger.error("requirements.write_back.jira_failed", error=str(exc))

            # ── Write to Linear (if configured) ───────────────────────────────
            if s.mcp_linear_url:
                try:
                    resp = await client.post(
                        s.mcp_linear_url + "/tools/create_issue",
                        json={
                            "title": spec["title"],
                            "description": spec["summary"],
                            "priority": _linear_priority(spec["priority"]),
                            "estimate": spec.get("estimated_effort_days"),
                        },
                        headers={
                            "Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"
                        },
                    )
                    resp.raise_for_status()
                    linear_issue_id = resp.json().get("id")
                    logger.info(
                        "requirements.write_back.linear",
                        task_id=task_id,
                        issue_id=linear_issue_id,
                    )
                except Exception as exc:
                    logger.error("requirements.write_back.linear_failed", error=str(exc))

        return {
            "jira_ticket_id": jira_ticket_id,
            "linear_issue_id": linear_issue_id,
            "status": "approved",
        }


# ── Helpers ───────────────────────────────────────────────────────────────────

def _parse_ts(value: Any) -> float:
    if value is None:
        return time.time()
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        from datetime import datetime, timezone
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
        except ValueError:
            try:
                return float(value) / 1000.0  # millis
            except ValueError:
                return time.time()
    return time.time()


def _extract_notion_text(page: dict[str, Any]) -> str:
    props = page.get("properties", {})
    parts: list[str] = []
    for prop in props.values():
        ptype = prop.get("type")
        if ptype == "title":
            parts.extend(t.get("plain_text", "") for t in prop.get("title", []))
        elif ptype == "rich_text":
            parts.extend(t.get("plain_text", "") for t in prop.get("rich_text", []))
    return " ".join(filter(None, parts))


def _linear_priority(priority: str) -> int:
    return {"critical": 1, "high": 2, "medium": 3, "low": 4}.get(priority, 3)


def _safe_json_parse(content: str, default: Any) -> Any:
    content = content.strip()
    if content.startswith("```"):
        lines = content.splitlines()
        start = 1
        end = len(lines)
        for i in range(len(lines) - 1, 0, -1):
            if lines[i].strip() == "```":
                end = i
                break
        content = "\n".join(lines[start:end])
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        return default
