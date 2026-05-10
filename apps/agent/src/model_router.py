"""Model Router — routes tasks to the correct LLM and tracks cost."""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Literal

import structlog
from langchain_anthropic import ChatAnthropic
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI

from src.config import get_settings

logger = structlog.get_logger(__name__)

TaskType = Literal[
    "architecture",
    "security_review",
    "root_cause_analysis",
    "code_generation",
    "code_review",
    "long_context",
    "test_generation",
    "docs",
    "formatting",
]


@dataclass
class ModelResponse:
    """Structured response envelope from the model router."""

    call_id: str
    model_id: str
    task_type: TaskType
    content: str
    raw_message: BaseMessage
    tokens_input: int
    tokens_output: int
    tokens_used: int
    cost_usd: float
    latency_ms: float
    metadata: dict[str, Any] = field(default_factory=dict)


class ModelRouter:
    """Routes tasks to the appropriate model and tracks usage + cost."""

    ROUTING_TABLE: dict[TaskType, str] = {
        # ~15% of tasks — deep reasoning / security
        "architecture": "claude-opus-4-7",
        "security_review": "claude-opus-4-7",
        "root_cause_analysis": "claude-opus-4-7",
        # ~15% of tasks — code generation
        "code_generation": "gpt-5.5",
        "code_review": "gpt-5.5",
        # ~20% of tasks — long context synthesis
        "long_context": "gemini-3.1-pro",
        # ~50% of tasks — test generation / docs / formatting
        "test_generation": "qwen-3.5",
        "docs": "qwen-3.5",
        "formatting": "deepseek-v4",
    }

    def __init__(self) -> None:
        self._settings = get_settings()
        self._llm_cache: dict[str, BaseChatModel] = {}

    # ── Public API ────────────────────────────────────────────────────────────

    def get_model_id(self, task_type: TaskType) -> str:
        return self.ROUTING_TABLE[task_type]

    def get_llm(self, task_type: TaskType) -> BaseChatModel:
        """Return (cached) LangChain chat model for the given task type."""
        model_id = self.get_model_id(task_type)
        if model_id not in self._llm_cache:
            self._llm_cache[model_id] = self._build_llm(model_id)
        return self._llm_cache[model_id]

    async def invoke(
        self,
        task_type: TaskType,
        messages: list[BaseMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 8192,
        metadata: dict[str, Any] | None = None,
    ) -> ModelResponse:
        """Invoke the appropriate model and return a rich ModelResponse."""
        model_id = self.get_model_id(task_type)
        llm = self._build_llm(model_id, temperature=temperature, max_tokens=max_tokens)

        call_id = str(uuid.uuid4())
        t0 = time.monotonic()

        logger.info(
            "model_router.invoke",
            call_id=call_id,
            model_id=model_id,
            task_type=task_type,
            message_count=len(messages),
        )

        raw: BaseMessage = await llm.ainvoke(messages)

        latency_ms = (time.monotonic() - t0) * 1000.0

        tokens_input, tokens_output = self._extract_token_counts(raw)
        tokens_used = tokens_input + tokens_output
        cost_usd = self._calc_cost(model_id, tokens_input, tokens_output)

        logger.info(
            "model_router.response",
            call_id=call_id,
            model_id=model_id,
            tokens_used=tokens_used,
            cost_usd=cost_usd,
            latency_ms=round(latency_ms, 1),
        )

        return ModelResponse(
            call_id=call_id,
            model_id=model_id,
            task_type=task_type,
            content=str(raw.content),
            raw_message=raw,
            tokens_input=tokens_input,
            tokens_output=tokens_output,
            tokens_used=tokens_used,
            cost_usd=cost_usd,
            latency_ms=latency_ms,
            metadata=metadata or {},
        )

    # ── Private helpers ───────────────────────────────────────────────────────

    def _build_llm(
        self,
        model_id: str,
        temperature: float = 0.2,
        max_tokens: int = 8192,
    ) -> BaseChatModel:
        s = self._settings

        if model_id.startswith("claude"):
            return ChatAnthropic(  # type: ignore[call-arg]
                model=model_id,
                api_key=s.anthropic_api_key.get_secret_value(),
                base_url=s.anthropic_base_url,
                temperature=temperature,
                max_tokens=max_tokens,
            )

        if model_id.startswith("gpt"):
            return ChatOpenAI(
                model=model_id,
                api_key=s.openai_api_key.get_secret_value(),
                base_url=s.openai_base_url,
                temperature=temperature,
                max_tokens=max_tokens,
            )

        if model_id.startswith("gemini"):
            return ChatGoogleGenerativeAI(
                model=model_id,
                google_api_key=s.google_api_key.get_secret_value(),
                temperature=temperature,
                max_output_tokens=max_tokens,
            )

        if model_id.startswith("qwen"):
            # Qwen via OpenAI-compatible DashScope endpoint
            return ChatOpenAI(
                model=model_id,
                api_key=s.dashscope_api_key.get_secret_value(),
                base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
                temperature=temperature,
                max_tokens=max_tokens,
            )

        if model_id.startswith("deepseek"):
            return ChatOpenAI(
                model=model_id,
                api_key=s.deepseek_api_key.get_secret_value(),
                base_url="https://api.deepseek.com/v1",
                temperature=temperature,
                max_tokens=max_tokens,
            )

        raise ValueError(f"Unknown model_id: {model_id!r}")

    @staticmethod
    def _extract_token_counts(msg: BaseMessage) -> tuple[int, int]:
        """Extract (input_tokens, output_tokens) from usage metadata if available."""
        usage = getattr(msg, "usage_metadata", None) or getattr(
            msg, "response_metadata", {}
        ).get("usage", {})
        if not usage:
            return 0, 0
        # Anthropic / OpenAI / Gemini differ slightly in field names
        inp = (
            usage.get("input_tokens")
            or usage.get("prompt_tokens")
            or usage.get("promptTokenCount")
            or 0
        )
        out = (
            usage.get("output_tokens")
            or usage.get("completion_tokens")
            or usage.get("candidatesTokenCount")
            or 0
        )
        return int(inp), int(out)

    def _calc_cost(self, model_id: str, tokens_input: int, tokens_output: int) -> float:
        s = self._settings
        cost_in = s.model_cost_input_per_m.get(model_id, 0.0) * tokens_input / 1_000_000
        cost_out = s.model_cost_output_per_m.get(model_id, 0.0) * tokens_output / 1_000_000
        return round(cost_in + cost_out, 8)
