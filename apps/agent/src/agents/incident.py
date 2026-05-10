"""Incident Investigation Agent — uses claude-opus-4-7 for deep root-cause analysis."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

import structlog

from src.agents.base import BaseAgent
from src.model_router import ModelResponse

logger = structlog.get_logger(__name__)

SYSTEM_PROMPT = """\
You are a senior site-reliability engineer and incident responder.

You are given:
- An alert payload (CloudWatch / Datadog / Sentry / PagerDuty)
- Application logs (last N lines before the alert)
- Distributed traces (if available)
- Recent git blame / commit history
- Deployment history

Your tasks:
1. Identify the root cause with high precision — don't guess; reason step-by-step.
2. Assign a confidence score (0.0–1.0) to your hypothesis.
3. Identify all affected components.
4. Propose a minimal, targeted fix.
5. List any related past incidents that suggest a systemic issue.

CONSTRAINTS:
- Be conservative: prefer "unknown" over a speculative root cause.
- Flag if you need more data to increase confidence above 0.7.
- The fix must be safe to apply via a PR — NEVER suggest direct DB mutations or infra changes.

Output valid JSON matching the IncidentAnalysis schema.
"""


@dataclass
class IncidentAnalysis:
    root_cause: str
    confidence_score: float
    affected_components: list[str]
    evidence: list[str]
    proposed_fix_description: str
    needs_more_data: bool
    additional_data_needed: list[str]
    related_incidents: list[dict[str, Any]]
    raw: dict[str, Any]


class IncidentAgent(BaseAgent):
    """Investigates production incidents and generates root-cause hypotheses."""

    def __init__(self, project_id: str) -> None:
        super().__init__(agent_id="incident-agent", project_id=project_id)

    async def analyze(
        self,
        alert: dict[str, Any],
        logs: str,
        traces: list[dict[str, Any]],
        git_blame: str,
        deployment_history: list[dict[str, Any]],
        task_id: str,
    ) -> IncidentAnalysis:
        """
        Perform root-cause analysis.

        Returns an IncidentAnalysis with confidence score.
        """
        # Retrieve similar past incidents from memory
        alert_desc = alert.get("description", alert.get("title", "production incident"))
        past_incidents = await self.mem0_client.recall_similar_incidents(alert_desc)

        past_section = ""
        if past_incidents:
            past_section = "\n\nPAST SIMILAR INCIDENTS:\n" + json.dumps(
                [m.get("memory") for m in past_incidents], indent=2
            )

        traces_str = json.dumps(traces[:5], indent=2) if traces else "No traces available."
        deployments_str = (
            json.dumps(deployment_history[-10:], indent=2)
            if deployment_history
            else "No deployment history."
        )

        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"ALERT:\n```json\n{json.dumps(alert, indent=2)}\n```\n\n"
                    f"APPLICATION LOGS (last 500 lines):\n```\n{logs[-20000:]}\n```\n\n"
                    f"TRACES:\n```json\n{traces_str}\n```\n\n"
                    f"RECENT GIT BLAME:\n```\n{git_blame[:5000]}\n```\n\n"
                    f"DEPLOYMENT HISTORY:\n```json\n{deployments_str}\n```"
                    f"{past_section}"
                    "\n\nProduce the IncidentAnalysis JSON."
                ),
            },
        ]

        response: ModelResponse = await self.invoke(
            "root_cause_analysis",
            messages,
            task_id=task_id,
            node_name="analyze_root_cause",
            max_tokens=8192,
        )

        raw = _parse_json_response(response.content)

        analysis = IncidentAnalysis(
            root_cause=raw.get("root_cause", "Unknown"),
            confidence_score=float(raw.get("confidence_score", 0.0)),
            affected_components=raw.get("affected_components", []),
            evidence=raw.get("evidence", []),
            proposed_fix_description=raw.get("proposed_fix_description", ""),
            needs_more_data=raw.get("needs_more_data", True),
            additional_data_needed=raw.get("additional_data_needed", []),
            related_incidents=raw.get("related_incidents", []),
            raw=raw,
        )

        # Store in memory for future incident correlation
        await self.mem0_client.store_incident(
            hypothesis=analysis.root_cause,
            fix_summary=analysis.proposed_fix_description,
            task_id=task_id,
        )

        logger.info(
            "incident.analysis_complete",
            task_id=task_id,
            root_cause=analysis.root_cause[:120],
            confidence=analysis.confidence_score,
            cost_usd=response.cost_usd,
        )

        return analysis


def _parse_json_response(content: str) -> dict[str, Any]:
    content = content.strip()
    if content.startswith("```"):
        lines = content.splitlines()
        content = "\n".join(lines[1:-1] if lines[-1] == "```" else lines[1:])
    try:
        return json.loads(content)  # type: ignore[no-any-return]
    except json.JSONDecodeError:
        return {"root_cause": content, "confidence_score": 0.0}
