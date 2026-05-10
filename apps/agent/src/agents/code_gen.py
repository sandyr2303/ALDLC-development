"""Code Generation Agent — uses gpt-5.5 via the model router."""

from __future__ import annotations

import json
import re
from typing import Any

import structlog

from src.agents.base import BaseAgent
from src.model_router import ModelResponse

logger = structlog.get_logger(__name__)

SYSTEM_PROMPT = """\
You are an expert software engineer. Given an architecture plan and requirements spec,
generate production-quality source code.

RULES:
1. Write clean, idiomatic code with complete type annotations (Python 3.12+).
2. Every module must have a docstring explaining its purpose.
3. No hardcoded secrets — use environment variables or injected config.
4. Include inline comments for non-obvious logic.
5. Generate one file at a time, each clearly delimited.
6. Prefer composition over inheritance; prefer pure functions over stateful classes.
7. All I/O must be async (asyncio / httpx / aiofiles).
8. Customer code NEVER leaves customer VPC — do not make external network calls in generated code.

OUTPUT FORMAT:
Return a JSON object where keys are file paths (relative to project root) and values are file contents.
Example: {"src/service.py": "...", "src/models.py": "..."}
"""


class CodeGenAgent(BaseAgent):
    """Generates source code from architecture + spec."""

    def __init__(self, project_id: str) -> None:
        super().__init__(agent_id="code-gen-agent", project_id=project_id)

    async def generate(
        self,
        spec: dict[str, Any],
        architecture_plan: dict[str, Any],
        task_id: str,
        *,
        prior_code: dict[str, str] | None = None,
        security_feedback: str | None = None,
    ) -> dict[str, str]:
        """
        Generate source files.

        Args:
            spec: Requirements spec dict.
            architecture_plan: Output from ArchitectureAgent.plan().
            task_id: Trace ID for this build task.
            prior_code: Previously generated code (provided on security-retry).
            security_feedback: CVE / issue description from the security scan.

        Returns:
            Dict mapping filename → file content.
        """
        memory_context = await self._build_memory_context(spec)

        retry_section = ""
        if security_feedback and prior_code:
            retry_section = (
                "\n\nSECURITY SCAN FAILED — REWRITE REQUIRED:\n"
                f"{security_feedback}\n\n"
                "CURRENT CODE TO FIX:\n"
                + "\n\n".join(
                    f"### {fname}\n```\n{content}\n```"
                    for fname, content in (prior_code or {}).items()
                )
            )

        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"REQUIREMENTS SPEC:\n```json\n{json.dumps(spec, indent=2)}\n```\n\n"
                    f"ARCHITECTURE PLAN:\n```json\n{json.dumps(architecture_plan, indent=2)}\n```"
                    f"{memory_context}"
                    f"{retry_section}"
                    "\n\nGenerate the source code JSON."
                ),
            },
        ]

        response: ModelResponse = await self.invoke(
            "code_generation",
            messages,
            task_id=task_id,
            node_name="generate_code",
            temperature=0.1,
            max_tokens=32768,
        )

        files = _parse_file_map(response.content)

        logger.info(
            "code_gen.complete",
            task_id=task_id,
            file_count=len(files),
            cost_usd=response.cost_usd,
            is_retry=bool(security_feedback),
        )

        return files

    async def _build_memory_context(self, spec: dict[str, Any]) -> str:
        similar = await self.mem0_client.recall_project_context(
            spec.get("title", "code generation")
        )
        if not similar:
            return ""
        snippets = "\n---\n".join(m.get("memory", "") for m in similar[:3])
        return f"\n\nRELEVANT PROJECT CONTEXT FROM MEMORY:\n{snippets}"


def _parse_file_map(content: str) -> dict[str, str]:
    """Extract {filename: content} mapping from model response."""
    content = content.strip()

    # Remove outer markdown fence if present
    fence_match = re.match(r"```(?:json)?\n([\s\S]+?)\n```", content)
    if fence_match:
        content = fence_match.group(1)

    try:
        result = json.loads(content)
        if isinstance(result, dict):
            return {k: str(v) for k, v in result.items()}
    except json.JSONDecodeError:
        pass

    # Fallback: try to extract ```filename``` blocks
    files: dict[str, str] = {}
    blocks = re.finditer(
        r"###\s+(?P<fname>[^\n]+)\n```(?:\w+)?\n(?P<code>[\s\S]+?)\n```",
        content,
    )
    for m in blocks:
        files[m.group("fname").strip()] = m.group("code")

    if not files:
        files["generated/output.py"] = content

    return files
