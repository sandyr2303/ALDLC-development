# ADR-005: Multi-Model Smart Router for LLM Task Dispatch

| Field       | Value                      |
|-------------|----------------------------|
| Status      | Accepted                   |
| Date        | 2025-05-10                 |
| Deciders    | Platform Architecture, Finance |
| Ticket      | ALDLC-103                  |

---

## Context

ALDLC agents perform a wide variety of LLM tasks that differ dramatically in their requirements:

| Task type | Key requirement | Example |
|-----------|----------------|---------|
| Architecture reasoning | Deep multi-step reasoning | Generating a spec from an ambiguous Jira ticket |
| Code generation | Code quality, language accuracy | Writing a Python migration script |
| Long-context analysis | >100K token context windows | Analyzing an entire codebase for security patterns |
| Bulk classification | Low cost, high throughput | Categorizing 1000s of code comments for tech debt analysis |
| Incident RCA | Reasoning + structured output | Correlating 48 hours of metrics to a root cause |
| Document summarization | Speed, low cost | Summarizing a PR description |

Using a single model for all tasks produces one of two bad outcomes:
1. **Use a premium model everywhere** (e.g., GPT-4o or Claude Opus 4): Excellent quality, but unit economics become untenable. At $15/MTok input + $75/MTok output for Opus-class models, a single spec generation task consuming 50K tokens costs ~$4.50 — making the product uncompetitive at enterprise pricing
2. **Use a cheap model everywhere** (e.g., GPT-3.5 or Haiku): Acceptable costs but unacceptable quality for reasoning-heavy tasks, leading to customer churn

The gross margin target for ALDLC is **60–70%**. This is achievable only with intelligent per-task model selection.

We evaluated model routing strategies:

| Strategy | Description | Margin impact | Quality risk |
|----------|-------------|---------------|-------------|
| **Smart router** | Rule + ML-based routing per task type | +35–45% vs single model | Low (tested per task class) |
| Single premium model | Always Opus/GPT-4o | -20 to -40% margin | Lowest |
| Single cheap model | Always Haiku/GPT-3.5 | Best cost | High quality risk |
| Customer choice | Let customer pick | Variable | Customer-managed |
| LiteLLM proxy | Model-agnostic proxy | Neutral | Pass-through |

---

## Decision

We implement a **smart model router** that dispatches each LLM invocation to the optimal model based on task type, context length, latency requirement, and configured cost budget.

### Model roster (as of May 2025)

| Model | Provider | Strength | Cost (per MTok in/out) | Max context |
|-------|----------|----------|------------------------|-------------|
| **Claude Opus 4** | Anthropic | Complex reasoning, multi-step agent tasks | $15 / $75 | 200K |
| **GPT-4o** | OpenAI | Code generation, function calling | $5 / $15 | 128K |
| **Gemini 1.5 Pro** | Google | Long context, document analysis | $3.50 / $10.50 | 1M |
| **Qwen 2.5-72B** | Alibaba Cloud | Bulk classification, throughput | $0.90 / $0.90 | 32K |
| **Claude Haiku 3.5** | Anthropic | Fast summaries, simple classifications | $1 / $5 | 200K |
| **GPT-4o-mini** | OpenAI | Light code tasks, quick lookups | $0.15 / $0.60 | 128K |

### Routing rules

```python
class ModelRouter:
    """
    Routes each LLM task to the optimal model based on task classification,
    context window requirements, and configured cost budget.
    """

    ROUTING_TABLE = {
        TaskType.SPEC_GENERATION:      ("claude-opus-4",      "Reasoning-heavy, ambiguity resolution"),
        TaskType.CODE_GENERATION:      ("gpt-4o",             "High code quality, function calling"),
        TaskType.CODE_REVIEW:          ("gpt-4o",             "Code pattern recognition"),
        TaskType.TEST_GENERATION:      ("gpt-4o",             "Test framework expertise"),
        TaskType.LONG_CONTEXT_ANALYSIS:("gemini-1.5-pro",     ">100K context, codebase-wide analysis"),
        TaskType.INCIDENT_RCA:         ("claude-opus-4",       "Multi-step causal reasoning"),
        TaskType.BULK_CLASSIFICATION:  ("qwen-2.5-72b",       "High throughput, cost-sensitive"),
        TaskType.DOCUMENT_SUMMARY:     ("claude-haiku-3.5",   "Speed + low cost"),
        TaskType.PR_DESCRIPTION:       ("gpt-4o-mini",        "Lightweight text generation"),
        TaskType.EMBEDDING:            ("text-embedding-3-large", "OpenAI embedding model"),
    }

    def route(self, task: AgentTask) -> ModelConfig:
        base_model, reason = self.ROUTING_TABLE[task.type]

        # Override: if context exceeds model's window, upgrade to Gemini
        if task.estimated_tokens > 100_000 and base_model != "gemini-1.5-pro":
            base_model = "gemini-1.5-pro"
            reason = f"Context overflow from {reason}"

        # Override: if org has set cost_tier=economy, downgrade where safe
        if task.org.cost_tier == "economy" and task.type not in REASONING_TASKS:
            base_model = self._economy_fallback(base_model)

        return ModelConfig(
            model=base_model,
            routing_reason=reason,
            fallback_model=self._fallback(base_model)
        )
```

### Cost attribution

Every LLM invocation records:
- `model_used` (string)
- `tokens_in` (int)
- `tokens_out` (int)
- `cost_usd` (decimal, computed from live pricing table)
- `task_id` (FK to AgentTask)
- `org_id`

These records flow into the `activity_log` table and are surfaced via `GET /admin/costs` with breakdowns by model, task type, project, and time window. Customers receive transparent cost-per-task pricing enabling accurate chargeback.

### Target economics

| Model mix (estimated production) | % of tasks | Avg cost/task |
|----------------------------------|------------|----------------|
| Claude Opus 4                    | 20%        | $4.50          |
| GPT-4o                           | 35%        | $0.80          |
| Gemini 1.5 Pro                   | 10%        | $0.60          |
| Qwen 2.5-72B                     | 25%        | $0.09          |
| Claude Haiku / GPT-4o-mini       | 10%        | $0.05          |
| **Blended average**              | 100%       | **~$1.20**     |

At $1.20 blended LLM cost per task and a target price of $4.00 per task to the customer, gross margin after LLM costs is ~70% — within target. Infrastructure costs (EKS, RDS, Redis) account for approximately 8%, yielding ~62% gross margin at scale.

### Fallback and circuit breaker

Each model has a configured fallback:
- Opus 4 → GPT-4o → Claude Haiku 3.5 (quality-preserving degradation)
- Gemini 1.5 Pro → GPT-4o (context may need to be truncated)
- Qwen → GPT-4o-mini → Claude Haiku

A circuit breaker per provider opens after 3 consecutive API errors and stays open for 60 seconds. During open state, all tasks route to the fallback model and an alert is emitted.

---

## Consequences

### Positive

- **Target 60–70% gross margin**: The blended model cost of ~$1.20/task enables competitive pricing while maintaining strong unit economics
- **Best-in-class quality per task type**: Customers benefit from the optimal model for each task, not a compromise model that's mediocre everywhere
- **Cost transparency**: Per-task cost attribution gives customers and ALDLC operators full visibility into LLM spend — a significant differentiator vs black-box SaaS competitors
- **Provider diversification**: No single LLM provider dependency. If OpenAI has an outage, code generation routes to Claude Opus 4. If Anthropic has issues, reasoning tasks fall back to GPT-4o
- **Future-proof**: Adding new models (e.g., GPT-5, Claude 4 Sonnet) requires only updating the routing table and pricing config — no agent code changes

### Negative

- **Routing complexity**: The router adds a decision-making layer that can fail or produce suboptimal routing decisions. Requires ongoing evaluation against human-rated output quality
- **Multi-provider credential management**: API keys for 4+ providers must be rotated, secured, and monitored. Handled via Secrets Manager (ADR secrets module), but adds operational surface area
- **Pricing table maintenance**: Model pricing changes frequently. A stale pricing table produces incorrect cost attribution. Mitigated by a weekly automated pricing sync job against provider APIs
- **Quality regression risk**: Routing a task to a cheaper model to save cost may produce worse output, leading to more agent retries and higher total cost. Routing decisions are evaluated monthly against outcome quality metrics

### Neutral

- The routing table is hot-reloadable without deployment — changes to `routing_config` in the database are picked up within 60 seconds by all agent pods
- Customers in regulated industries (financial services) can configure their router to exclude specific providers (e.g., exclude non-EU providers for GDPR compliance)
- The router emits OpenTelemetry spans for every routing decision, enabling analysis of routing patterns and cost drift in the observability stack

---

## Alternatives Considered

**Single premium model (Opus/GPT-4o everywhere)**: Produces the best consistent quality but unit economics do not support the target gross margin. At $4.50/task average for Opus, the platform would need to charge >$15/task to achieve 70% margin — not competitive.

**Customer-selects model**: Simpler to implement but shifts the optimization burden to customers who lack the data to make good routing decisions. Also fragments the quality guarantee.

**LiteLLM as a unified proxy**: LiteLLM provides a great abstraction layer and was evaluated for the API client. However, routing logic needs to be within ALDLC's control for cost attribution and quality guarantees. LiteLLM's router is a potential future component to replace the custom router if its features mature.

**Train a routing classifier**: A fine-tuned binary classifier to route tasks was prototyped. Rejected for V1 because rule-based routing achieves 90%+ accuracy with zero inference cost and training data requirements. Planned for V2 when sufficient task outcome data is available.

---

## Review

This ADR will be reviewed:
- Quarterly, to assess whether model pricing shifts change the routing table or margin targets
- When a new major model releases that significantly outperforms the current roster on key task types
- If blended LLM cost per task drifts above $2.00 (triggering margin review)
- If a provider's quality drops measurably on its target task types (routing reassignment)
