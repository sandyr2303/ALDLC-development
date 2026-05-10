# ADR-001: LangGraph as the Agent Orchestration Framework

| Field       | Value                     |
|-------------|---------------------------|
| Status      | Accepted                  |
| Date        | 2025-05-10                |
| Deciders    | Platform Architecture Team |
| Ticket      | ALDLC-42                  |

---

## Context

ALDLC Enterprise requires a durable, production-grade orchestration layer that can:

- Coordinate multi-step AI agents performing SDLC tasks (spec generation, code review, incident RCA, PR authoring)
- Persist agent state across long-running processes that may span minutes to hours
- Support human-in-the-loop approval gates at arbitrary steps in a workflow
- Provide observability and debuggability into individual reasoning steps
- Handle failures and retarts without re-running completed steps

We evaluated three major frameworks:

| Framework  | Stars (GitHub) | Downloads/month | Production maturity | Checkpointing | Streaming | Notes |
|------------|---------------|-----------------|---------------------|---------------|-----------|-------|
| **LangGraph** | 14.2k       | 47M             | High                | Yes (built-in)| Yes       | Part of LangChain ecosystem |
| CrewAI     | 27k           | 4.2M            | Medium              | No native     | Limited   | Simple role-based agents |
| AutoGen    | 36k           | 2.8M            | Medium              | Experimental  | No        | Microsoft-backed, research-oriented |
| Haystack   | 18k           | 1.1M            | Medium              | No            | No        | Pipeline-focused, not agent-native |

Key requirements that drove the evaluation:

1. **Durable execution**: Agent tasks can be interrupted by pod restarts (node drains, deployments). The framework must resume from the last checkpoint rather than restart from scratch.
2. **Time-travel debugging**: Engineers need to replay a failed workflow from any historical state to diagnose issues without re-invoking expensive LLM calls.
3. **Human approval gates**: Spec approval and incident fix approval require human review before the agent continues. These gates must be suspendable and resumable.
4. **Multi-agent coordination**: Orchestrator agents must delegate to specialized sub-agents (coder, reviewer, tester) with typed, validated inter-agent messaging.
5. **Streaming**: Real-time token streaming to the web UI during agent reasoning steps.
6. **Observability**: Integration with LangSmith for trace visualization and cost tracking per run.

---

## Decision

We select **LangGraph** (v0.2+) as the sole orchestration framework for all ALDLC agents.

Specific implementation decisions:

- Use **LangGraph Cloud / LangGraph Server** for the hosted runtime with built-in PostgreSQL checkpointing
- Deploy a self-hosted LangGraph Server within the customer VPC (satisfying ADR-003) backed by the platform RDS instance
- Represent each SDLC workflow (spec → code → test → review → merge) as a **StateGraph** with typed state schemas using Pydantic v2
- Persist agent checkpoints in the `langgraph_checkpoints` table in RDS PostgreSQL
- Use LangGraph's `interrupt()` mechanism for human approval gates
- Stream agent output via the LangGraph streaming API with server-sent events (SSE) to the web frontend
- All LangGraph runs tagged with `org_id`, `project_id`, and `task_id` for multi-tenant trace isolation

```python
# Example graph structure
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.postgres import PostgresSaver

class SDLCState(TypedDict):
    task_id: str
    project_id: str
    spec: Optional[str]
    code_diff: Optional[str]
    test_results: Optional[TestResults]
    approval_status: Literal["pending", "approved", "rejected"]

workflow = StateGraph(SDLCState)
workflow.add_node("spec_agent", spec_agent_node)
workflow.add_node("human_review", human_review_node)   # interrupt here
workflow.add_node("code_agent", code_agent_node)
workflow.add_node("test_agent", test_agent_node)
workflow.add_node("pr_agent", pr_agent_node)

checkpointer = PostgresSaver.from_conn_string(settings.DATABASE_URL)
graph = workflow.compile(checkpointer=checkpointer, interrupt_before=["human_review"])
```

---

## Consequences

### Positive

- **47M monthly downloads** gives confidence in stability and community support, with rapid issue resolution
- **Built-in checkpointing** with PostgreSQL backend eliminates the need to build custom state persistence
- **Time-travel debugging** via LangGraph Studio allows engineers to replay any failed run from any intermediate state, dramatically reducing MTTR
- **First-class streaming** with token-level SSE enables rich real-time UI updates
- **LangSmith integration** provides per-task cost attribution (tokens × model pricing) feeding into the `/admin/costs` endpoint
- **Human-in-the-loop** via `interrupt()` is natively supported — no custom polling or webhook plumbing required
- **Multi-agent delegation** via subgraphs allows cleanly scoped specialist agents without complex orchestration code

### Negative

- **LangChain dependency**: LangGraph is part of the LangChain ecosystem. If LangChain Inc. changes licensing or pricing, migration effort is non-trivial (estimated 2–3 sprint weeks)
- **Learning curve**: Developers unfamiliar with graph-based state machines require ~1 week of onboarding before becoming productive
- **PostgreSQL checkpoint growth**: Long-lived workflows generate large checkpoint records. A periodic purge job must be implemented to prevent unbounded table growth
- **Vendor-hosted option dependency**: LangGraph Cloud adds an external vendor dependency. Using self-hosted LangGraph Server mitigates this at the cost of operational overhead

### Neutral

- MCP tool invocations (ADR-002) are called from within LangGraph nodes using the MCP client SDK — no special integration required
- E2B sandbox execution (ADR-004) is called as a tool from within the code agent node

---

## Alternatives Considered

**CrewAI**: Simpler API and excellent for role-based multi-agent demos, but lacks native checkpointing. Building durable state on top of CrewAI would require significant custom engineering that LangGraph provides out-of-the-box.

**AutoGen**: Strong for conversational multi-agent scenarios and excellent research tooling, but its async runtime and experimental checkpointing make it unsuitable for production workloads requiring deterministic replay.

**Custom orchestrator**: Building a bespoke state machine with Temporal or AWS Step Functions was considered. Rejected because it would require implementing all agent-specific logic (streaming, LLM integration, tool routing) from scratch, adding 2–3 months of development time.

---

## Review

This ADR will be reviewed if:
- LangGraph monthly downloads drop below 10M (indicating ecosystem decline)
- A critical security vulnerability is found in the LangGraph runtime
- Customer SLA requirements necessitate sub-second agent step latency (LangGraph adds ~10–50ms overhead per node)
