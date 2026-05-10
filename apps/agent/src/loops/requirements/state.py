"""RequirementsState — LangGraph state for the Requirements Discovery loop."""

from __future__ import annotations

from typing import Annotated, Any, Literal
from typing_extensions import TypedDict

from langgraph.graph.message import add_messages


class RawSignal(TypedDict):
    source: str          # "jira" | "slack" | "notion" | "github" | "gmail"
    source_id: str       # external ID (ticket, message, commit, thread)
    content: str
    author: str
    timestamp: float
    url: str | None


class Cluster(TypedDict):
    theme: str
    signals: list[RawSignal]
    business_impact_score: float   # 0.0–1.0
    signal_count: int


class AcceptanceCriterion(TypedDict):
    id: str
    description: str
    provenance: list[str]   # list of source_id references


class RequirementsSpec(TypedDict):
    title: str
    summary: str
    clusters: list[Cluster]
    acceptance_criteria: list[AcceptanceCriterion]
    priority: Literal["critical", "high", "medium", "low"]
    estimated_effort_days: float | None
    provenance: list[str]   # all contributing source IDs
    generated_at: float


class RequirementsState(TypedDict):
    # Identifiers
    task_id: str
    project_id: str

    # Ingestion
    raw_signals: list[RawSignal]
    ingestion_sources: list[str]   # which MCP sources were queried

    # Clustering
    clusters: list[Cluster]

    # Spec generation
    spec: RequirementsSpec | None

    # Write-back
    jira_ticket_id: str | None
    linear_issue_id: str | None

    # Human approval gate
    status: Literal["running", "waiting_approval", "approved", "rejected", "failed"]
    human_feedback: str | None

    # Cost tracking
    cost_usd: float
    tokens_used: int

    # Error
    error: str | None

    # LangGraph messages (for agent sub-calls)
    messages: Annotated[list[Any], add_messages]
