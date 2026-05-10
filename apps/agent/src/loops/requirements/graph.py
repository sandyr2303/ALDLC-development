"""LangGraph StateGraph for the Requirements Discovery loop (Loop 1)."""

from __future__ import annotations

from typing import Any, Literal

from langgraph.graph import END, START, StateGraph
from langgraph.checkpoint.memory import MemorySaver

from src.loops.requirements.nodes import (
    cluster,
    generate_spec,
    ingest,
    score,
    write_back,
)
from src.loops.requirements.state import RequirementsState


# ── Edge routing functions ────────────────────────────────────────────────────

def route_after_generate_spec(
    state: RequirementsState,
) -> Literal["write_back", "__end__"]:
    """
    After spec generation the graph STOPS and waits for human approval.
    The FastAPI /dispatch endpoint will resume the graph (via checkpoint)
    when the human approval webhook is received.
    """
    if state.get("status") == "waiting_approval":
        return END  # Interrupt — wait for human

    if state.get("status") == "rejected":
        return END  # Terminal failure

    return "write_back"


def route_after_ingest(
    state: RequirementsState,
) -> Literal["cluster", "__end__"]:
    if not state.get("raw_signals"):
        return END  # Nothing ingested — bail
    return "cluster"


def build_requirements_graph() -> StateGraph:
    """
    Construct and compile the Requirements Discovery LangGraph.

    Node sequence:
        START → ingest → cluster → score → generate_spec
             → [human approval gate / END]
             → write_back → END
    """
    builder: StateGraph = StateGraph(RequirementsState)

    # ── Register nodes ────────────────────────────────────────────────────────
    builder.add_node("ingest", ingest)
    builder.add_node("cluster", cluster)
    builder.add_node("score", score)
    builder.add_node("generate_spec", generate_spec)
    builder.add_node("write_back", write_back)

    # ── Edges ─────────────────────────────────────────────────────────────────
    builder.add_edge(START, "ingest")

    builder.add_conditional_edges(
        "ingest",
        route_after_ingest,
        {"cluster": "cluster", END: END},
    )

    builder.add_edge("cluster", "score")
    builder.add_edge("score", "generate_spec")

    builder.add_conditional_edges(
        "generate_spec",
        route_after_generate_spec,
        {"write_back": "write_back", END: END},
    )

    builder.add_edge("write_back", END)

    return builder


def compile_requirements_graph(checkpointer: MemorySaver | None = None) -> Any:
    """
    Compile the requirements graph with optional checkpointing.

    The compiled graph supports .invoke() and .ainvoke() for async execution,
    and .get_state() / .update_state() for the human-in-the-loop approval flow.
    """
    builder = build_requirements_graph()

    if checkpointer is None:
        checkpointer = MemorySaver()

    return builder.compile(
        checkpointer=checkpointer,
        # Interrupt BEFORE write_back so a human must approve the spec first.
        interrupt_before=["write_back"],
    )
