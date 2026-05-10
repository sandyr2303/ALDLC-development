"""LangGraph StateGraph for the Production Monitoring loop (Loop 3).

Node sequence:
  START
    → ingest_alert
    → fetch_context
    → analyze_root_cause
    → generate_fix
    → test_fix
    → [conditional: tests passed?]
        • YES → security_scan
            → [conditional: scan passed?]
                • YES → open_pr → notify_human → END  ← interrupt here
                • NO  → END (failed)
        • NO  → END (failed)

CRITICAL: The graph NEVER auto-deploys. It always stops at notify_human and
requires an explicit human approval webhook callback to proceed further (which
would be handled outside this graph in the API layer — merged = human action).
"""

from __future__ import annotations

from typing import Any, Literal

from langgraph.graph import END, START, StateGraph
from langgraph.checkpoint.memory import MemorySaver

from src.loops.monitoring.nodes import (
    analyze_root_cause,
    fetch_context,
    generate_fix,
    ingest_alert,
    notify_human,
    open_pr,
    security_scan,
    test_fix,
)
from src.loops.monitoring.state import MonitoringState


# ── Edge routing functions ────────────────────────────────────────────────────

def route_after_test_fix(
    state: MonitoringState,
) -> Literal["security_scan", "__end__"]:
    """Only proceed to security scan if tests passed."""
    if state.get("status") == "failed":
        return END
    if state.get("error"):
        return END
    return "security_scan"


def route_after_security_scan(
    state: MonitoringState,
) -> Literal["open_pr", "__end__"]:
    """Only open a PR if the security scan is clean."""
    scan = state.get("security_scan")
    if scan and scan["passed"]:
        return "open_pr"
    return END


def route_after_analyze(
    state: MonitoringState,
) -> Literal["generate_fix", "__end__"]:
    """
    If confidence is very low and more data is needed, stop early and notify.
    Otherwise proceed to fix generation.
    """
    root_cause = state.get("root_cause")
    if root_cause is None:
        return END
    # If confidence < 0.3 and no fix is proposed, don't generate speculative fixes
    if root_cause["confidence_score"] < 0.3 and root_cause["needs_more_data"]:
        return END
    return "generate_fix"


# ── Graph construction ────────────────────────────────────────────────────────

def build_monitoring_graph() -> StateGraph:
    """
    Construct the Production Monitoring LangGraph with all nodes and edges.
    """
    builder: StateGraph = StateGraph(MonitoringState)

    # ── Register nodes ────────────────────────────────────────────────────────
    builder.add_node("ingest_alert", ingest_alert)
    builder.add_node("fetch_context", fetch_context)
    builder.add_node("analyze_root_cause", analyze_root_cause)
    builder.add_node("generate_fix", generate_fix)
    builder.add_node("test_fix", test_fix)
    builder.add_node("security_scan", security_scan)
    builder.add_node("open_pr", open_pr)
    builder.add_node("notify_human", notify_human)

    # ── Linear edges ──────────────────────────────────────────────────────────
    builder.add_edge(START, "ingest_alert")
    builder.add_edge("ingest_alert", "fetch_context")
    builder.add_edge("fetch_context", "analyze_root_cause")

    # ── Conditional: skip fix gen if confidence too low ───────────────────────
    builder.add_conditional_edges(
        "analyze_root_cause",
        route_after_analyze,
        {"generate_fix": "generate_fix", END: END},
    )

    builder.add_edge("generate_fix", "test_fix")

    # ── Conditional: only scan if tests passed ────────────────────────────────
    builder.add_conditional_edges(
        "test_fix",
        route_after_test_fix,
        {"security_scan": "security_scan", END: END},
    )

    # ── Conditional: only open PR if scan clean ───────────────────────────────
    builder.add_conditional_edges(
        "security_scan",
        route_after_security_scan,
        {"open_pr": "open_pr", END: END},
    )

    builder.add_edge("open_pr", "notify_human")
    builder.add_edge("notify_human", END)

    return builder


def compile_monitoring_graph(checkpointer: MemorySaver | None = None) -> Any:
    """
    Compile the monitoring graph.

    Interrupts BEFORE notify_human — the PR is created but no Slack message
    is sent until the graph is explicitly resumed by the API layer after
    internal validation.  This prevents notification storms on flaky test runs.
    """
    builder = build_monitoring_graph()

    if checkpointer is None:
        checkpointer = MemorySaver()

    return builder.compile(
        checkpointer=checkpointer,
        # Pause before the final human notification so the API layer can do
        # a last-chance sanity check (e.g. confirm the PR was actually created).
        interrupt_before=["notify_human"],
    )
