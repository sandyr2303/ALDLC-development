"""Test Generation Agent — uses qwen-3.5 via the model router."""

from __future__ import annotations

import json
import re
from typing import Any

import structlog

from src.agents.base import BaseAgent
from src.model_router import ModelResponse

logger = structlog.get_logger(__name__)

SYSTEM_PROMPT = """\
You are a senior QA engineer and test automation specialist.

Given source code files, write comprehensive automated tests that:
1. Cover all public functions and methods (aim for ≥ 90% branch coverage)
2. Include unit tests, integration tests, and edge-case tests
3. Use pytest with asyncio support (pytest-asyncio) for Python projects
4. Mock all external I/O (database, HTTP, filesystem) — no test should hit the network
5. Include property-based tests (hypothesis) for pure functions with complex inputs
6. Test error paths and boundary conditions explicitly
7. Name tests descriptively: test_<function>_<scenario>_<expected>

OUTPUT FORMAT:
Return a JSON object where keys are test file paths and values are the test file contents.
Example: {"tests/test_service.py": "import pytest\\n..."}
"""


class TestGenAgent(BaseAgent):
    """Generates test suites from source code."""

    def __init__(self, project_id: str) -> None:
        super().__init__(agent_id="test-gen-agent", project_id=project_id)

    async def generate_tests(
        self,
        source_files: dict[str, str],
        spec: dict[str, Any],
        task_id: str,
    ) -> dict[str, str]:
        """
        Generate test files for the given source files.

        Args:
            source_files: {filename: content} from CodeGenAgent.
            spec: Requirements spec with acceptance criteria.
            task_id: Trace ID.

        Returns:
            Dict mapping test filename → test file content.
        """
        source_summary = "\n\n".join(
            f"### {fname}\n```python\n{content[:3000]}\n```"
            for fname, content in source_files.items()
        )

        acceptance_criteria = spec.get("acceptance_criteria", [])
        criteria_text = "\n".join(
            f"- {c}" for c in acceptance_criteria
        ) if acceptance_criteria else "Not specified — infer from code."

        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"ACCEPTANCE CRITERIA:\n{criteria_text}\n\n"
                    f"SOURCE FILES TO TEST:\n{source_summary}\n\n"
                    "Generate comprehensive test files as a JSON object."
                ),
            },
        ]

        response: ModelResponse = await self.invoke(
            "test_generation",
            messages,
            task_id=task_id,
            node_name="write_tests",
            temperature=0.05,
            max_tokens=32768,
        )

        test_files = _parse_file_map(response.content)

        logger.info(
            "test_gen.complete",
            task_id=task_id,
            test_file_count=len(test_files),
            cost_usd=response.cost_usd,
        )

        return test_files


def _parse_file_map(content: str) -> dict[str, str]:
    """Extract {filename: content} mapping from model response."""
    content = content.strip()

    fence_match = re.match(r"```(?:json)?\n([\s\S]+?)\n```", content)
    if fence_match:
        content = fence_match.group(1)

    try:
        result = json.loads(content)
        if isinstance(result, dict):
            return {k: str(v) for k, v in result.items()}
    except json.JSONDecodeError:
        pass

    files: dict[str, str] = {}
    blocks = re.finditer(
        r"###\s+(?P<fname>[^\n]+)\n```(?:\w+)?\n(?P<code>[\s\S]+?)\n```",
        content,
    )
    for m in blocks:
        files[m.group("fname").strip()] = m.group("code")

    if not files:
        files["tests/test_generated.py"] = content

    return files
