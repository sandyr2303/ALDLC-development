"""Project Memory Manager — Mem0 + voyage-code-3 embeddings."""

from __future__ import annotations

import json
from typing import Any

import structlog
from mem0 import MemoryClient

from src.config import get_settings

logger = structlog.get_logger(__name__)


class ProjectMemoryManager:
    """
    Wraps Mem0 MemoryClient to provide scoped project memory.

    All memories are tagged with project_id and agent_id so different
    agents working on the same project share a coherent context.

    Embeddings use voyage-code-3 (configured server-side in Mem0).
    """

    def __init__(self, project_id: str, agent_id: str) -> None:
        self.project_id = project_id
        self.agent_id = agent_id
        s = get_settings()
        self._client = MemoryClient(
            api_key=s.mem0_api_key.get_secret_value(),
            org_id=s.mem0_org_id,
            project_id=s.mem0_project_id,
        )

    # ── Core operations ───────────────────────────────────────────────────────

    async def store(
        self,
        content: str | dict[str, Any],
        *,
        memory_type: str = "general",
        task_id: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> str:
        """Store a memory entry; return the memory ID."""
        if isinstance(content, dict):
            content = json.dumps(content, ensure_ascii=False)

        tags = {
            "project_id": self.project_id,
            "agent_id": self.agent_id,
            "memory_type": memory_type,
        }
        if task_id:
            tags["task_id"] = task_id
        if metadata:
            tags.update(metadata)

        messages = [{"role": "assistant", "content": content}]
        result = await self._client.add(  # type: ignore[attr-defined]
            messages=messages,
            user_id=self.project_id,
            agent_id=self.agent_id,
            metadata=tags,
        )
        memory_id: str = result.get("id", "unknown")
        logger.debug(
            "memory.stored",
            memory_id=memory_id,
            memory_type=memory_type,
            project_id=self.project_id,
        )
        return memory_id

    async def search(
        self,
        query: str,
        *,
        memory_type: str | None = None,
        limit: int = 10,
    ) -> list[dict[str, Any]]:
        """Semantic search over project memories."""
        filters: dict[str, Any] = {"project_id": self.project_id}
        if memory_type:
            filters["memory_type"] = memory_type

        results = await self._client.search(  # type: ignore[attr-defined]
            query=query,
            user_id=self.project_id,
            agent_id=self.agent_id,
            limit=limit,
            filters=filters,
        )
        logger.debug(
            "memory.search",
            query=query[:80],
            result_count=len(results),
            project_id=self.project_id,
        )
        return results  # type: ignore[return-value]

    async def get_all(
        self,
        *,
        memory_type: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """Retrieve all memories for this project/agent."""
        filters: dict[str, Any] = {"project_id": self.project_id}
        if memory_type:
            filters["memory_type"] = memory_type

        results = await self._client.get_all(  # type: ignore[attr-defined]
            user_id=self.project_id,
            agent_id=self.agent_id,
            limit=limit,
            filters=filters,
        )
        return results  # type: ignore[return-value]

    async def delete(self, memory_id: str) -> None:
        """Delete a specific memory by ID."""
        await self._client.delete(memory_id)  # type: ignore[attr-defined]
        logger.debug("memory.deleted", memory_id=memory_id)

    # ── Convenience helpers ───────────────────────────────────────────────────

    async def store_spec(self, spec: dict[str, Any], task_id: str) -> str:
        """Store a requirements spec in project memory."""
        return await self.store(
            spec, memory_type="requirements_spec", task_id=task_id
        )

    async def store_architecture(self, arch_plan: str, task_id: str) -> str:
        """Store an architecture plan."""
        return await self.store(
            arch_plan, memory_type="architecture_plan", task_id=task_id
        )

    async def store_security_finding(
        self, finding: dict[str, Any], task_id: str
    ) -> str:
        """Store a security scan finding for future reference."""
        return await self.store(
            finding, memory_type="security_finding", task_id=task_id
        )

    async def store_incident(
        self, hypothesis: str, fix_summary: str, task_id: str
    ) -> str:
        """Store an incident root-cause + fix for institutional memory."""
        content = {
            "root_cause_hypothesis": hypothesis,
            "fix_summary": fix_summary,
        }
        return await self.store(
            content, memory_type="incident_resolution", task_id=task_id
        )

    async def recall_similar_incidents(self, alert_description: str) -> list[dict[str, Any]]:
        """Find past incidents similar to the current alert."""
        return await self.search(
            alert_description, memory_type="incident_resolution", limit=5
        )

    async def recall_project_context(self, query: str) -> list[dict[str, Any]]:
        """General project context retrieval."""
        return await self.search(query, limit=10)
