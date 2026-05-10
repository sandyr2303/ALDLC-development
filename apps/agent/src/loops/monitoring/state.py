"""MonitoringState — LangGraph state for the Production Monitoring loop."""

from __future__ import annotations

from typing import Annotated, Any, Literal
from typing_extensions import TypedDict

from langgraph.graph.message import add_messages


class AlertPayload(TypedDict):
    source: Literal["cloudwatch", "datadog", "sentry", "pagerduty"]
    alert_id: str
    title: str
    description: str
    severity: Literal["critical", "high", "medium", "low"]
    timestamp: float
    service: str
    environment: str
    raw: dict[str, Any]


class RootCauseHypothesis(TypedDict):
    root_cause: str
    confidence_score: float        # 0.0–1.0
    affected_components: list[str]
    evidence: list[str]
    proposed_fix_description: str
    needs_more_data: bool
    additional_data_needed: list[str]
    related_incidents: list[dict[str, Any]]


class SecurityScanSummary(TypedDict):
    passed: bool
    issue_count: int
    critical_count: int


class MonitoringState(TypedDict):
    # Identifiers
    task_id: str
    project_id: str

    # Input
    alert: AlertPayload

    # Context gathered
    logs: str
    traces: list[dict[str, Any]]
    git_blame: str
    deployment_history: list[dict[str, Any]]

    # Analysis
    root_cause: RootCauseHypothesis | None

    # Fix
    fix_code: dict[str, str]        # filename → patched content
    test_results_json: str | None   # JSON output from sandbox test run
    security_scan: SecurityScanSummary | None

    # Output
    pr_url: str | None

    # Human approval
    status: Literal["running", "investigating", "fix_ready", "waiting_approval", "approved", "failed"]
    human_notified: bool
    error: str | None

    # Cost tracking
    cost_usd: float
    tokens_used: int

    # LangGraph messages
    messages: Annotated[list[Any], add_messages]
