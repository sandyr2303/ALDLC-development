"""LangSmith tracing integration + structured logging bootstrap."""

from __future__ import annotations

import logging
import os
import sys
from contextlib import contextmanager
from typing import Any, Generator

import structlog
from langsmith import Client as LangSmithClient
from langsmith import traceable

from src.config import get_settings


def configure_logging() -> None:
    """Configure structlog for JSON-formatted structured logging."""
    log_level = getattr(logging, get_settings().log_level, logging.INFO)

    shared_processors: list[Any] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
    ]

    if sys.stdout.isatty():
        # Pretty output for local dev
        processors = [
            *shared_processors,
            structlog.dev.ConsoleRenderer(colors=True),
        ]
    else:
        # JSON for production / cloud log aggregation
        processors = [
            *shared_processors,
            structlog.processors.dict_tracebacks,
            structlog.processors.JSONRenderer(),
        ]

    structlog.configure(
        processors=processors,  # type: ignore[arg-type]
        wrapper_class=structlog.make_filtering_bound_logger(log_level),
        context_class=dict,
        logger_factory=structlog.PrintLoggerFactory(),
        cache_logger_on_first_use=True,
    )

    # Forward stdlib logging to structlog
    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=log_level,
    )


def configure_langsmith() -> None:
    """Set LangSmith env vars so LangChain auto-traces all calls."""
    s = get_settings()

    if not s.langsmith_api_key:
        return

    os.environ.setdefault("LANGCHAIN_TRACING_V2", "true" if s.langchain_tracing_v2 else "false")
    os.environ.setdefault("LANGCHAIN_ENDPOINT", s.langsmith_endpoint)
    os.environ.setdefault("LANGCHAIN_API_KEY", s.langsmith_api_key.get_secret_value())
    os.environ.setdefault("LANGCHAIN_PROJECT", s.langsmith_project)


def get_langsmith_client() -> LangSmithClient | None:
    """Return an authenticated LangSmith client, or None if not configured."""
    s = get_settings()
    if not s.langsmith_api_key:
        return None
    return LangSmithClient(
        api_url=s.langsmith_endpoint,
        api_key=s.langsmith_api_key.get_secret_value(),
    )


@contextmanager
def trace_task(
    task_id: str,
    loop_name: str,
    node_name: str,
    metadata: dict[str, Any] | None = None,
) -> Generator[None, None, None]:
    """Context manager that adds tracing context vars for the current node."""
    structlog.contextvars.clear_contextvars()
    structlog.contextvars.bind_contextvars(
        task_id=task_id,
        loop=loop_name,
        node=node_name,
        **(metadata or {}),
    )
    try:
        yield
    finally:
        structlog.contextvars.clear_contextvars()


def agent_traceable(name: str) -> Any:
    """Decorator: marks an async function as a LangSmith traceable span."""
    return traceable(name=name, run_type="chain")  # type: ignore[call-arg]
