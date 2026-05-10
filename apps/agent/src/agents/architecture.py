"""Architecture Planning Agent — uses claude-opus-4-7 via the model router."""

from __future__ import annotations

import json
from typing import Any

import structlog

from src.agents.base import BaseAgent
from src.model_router import ModelResponse

logger = structlog.get_logger(__name__)

SYSTEM_PROMPT = """\
You are a senior software architect working inside an enterprise AI-powered SDLC platform.

Given a requirements spec, produce a comprehensive architecture plan with:
1. High-level system components and their responsibilities
2. Technology choices with justification (prefer boring, proven tech unless there is a compelling reason)
3. Data flow diagrams in Mermaid syntax
4. API contracts (OpenAPI-style) for each service boundary
5. Non-functional requirements: scalability, reliability, security posture
6. Dependency list (libraries, external services)
7. Risk register with mitigations

CONSTRAINTS:
- Customer code NEVER leaves customer VPC — design for VPC-local deployment
- All inter-service communication must be authenticated (mTLS or JWT)
- Prefer async / event-driven patterns where latency allows
- Flag any architectural decision that will affect the security scan scope

Output valid JSON that matches the ArchitecturePlan schema.
"""


class ArchitectureAgent(BaseAgent):
    """Plans the software architecture from a requirements spec."""

    def __init__(self, project_id: str) -> None:
        super().__init__(agent_id="architecture-agent", project_id=project_id)

    async def plan(
        self,
        spec: dict[str, Any],
        task_id: str,
    ) -> dict[str, Any]:
        """
        Produce an architecture plan for the given requirements spec.

        Returns a dict conforming to the ArchitecturePlan schema.
        """
        # Retrieve similar past architectures from memory
        similar = await self.mem0_client.search(
            query=spec.get("title", "software architecture"),
            memory_type="architecture_plan",
            limit=3,
        )
        memory_context = ""
        if similar:
            memory_context = "\n\nRELEVANT PAST ARCHITECTURE DECISIONS:\n" + "\n---\n".join(
                m.get("memory", "") for m in similar
            )

        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"REQUIREMENTS SPEC:\n```json\n{json.dumps(spec, indent=2)}\n```"
                    f"{memory_context}"
                    "\n\nProduce the architecture plan JSON."
                ),
            },
        ]

        response: ModelResponse = await self.invoke(
            "architecture",
            messages,
            task_id=task_id,
            node_name="plan_architecture",
            max_tokens=16384,
        )

        plan = _parse_json_response(response.content)

        # Store in project memory
        await self.mem0_client.store_architecture(
            arch_plan=json.dumps(plan), task_id=task_id
        )

        logger.info(
            "architecture.plan_complete",
            task_id=task_id,
            components=len(plan.get("components", [])),
            cost_usd=response.cost_usd,
        )

        return plan


def _parse_json_response(content: str) -> dict[str, Any]:
    """Extract JSON object from model response, tolerating markdown fences."""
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
        return json.loads(content)  # type: ignore[no-any-return]
    except json.JSONDecodeError:
        # Fallback: return raw content wrapped in a dict
        return {"raw_plan": content}
