# PLATFORM.md — AI Agent Project Instructions
# Version: 1.0 | Updated: May 2026
# READ THIS ENTIRE FILE BEFORE TAKING ANY ACTION ON THIS PROJECT

---

## Project Identity

- **Product**: Enterprise AI-Powered SDLC Automation Platform
- **Segment**: Enterprise / mid-market engineering teams (50–5,000 devs)
- **NOT**: A consumer tool. NOT competing with Replit, Lovable, Bolt.new.
- **Differentiator**: Outer SDLC loop — requirements discovery + production monitoring loop.
- **Design Standard**: Enterprise-grade. Palantir/Datadog/Linear aesthetic. Dense, professional. NO startup vibes, NO gradients, NO emoji in UI chrome.

---

## Architecture — Non-Negotiable Decisions

| Concern | Decision | Rationale |
|---|---|---|
| Orchestration | LangGraph ONLY | Durable execution, checkpointing, production-grade |
| Agent-to-Tool | MCP (Model Context Protocol) | Industry standard, 9,400+ servers |
| Agent-to-Agent | A2A v1.0 | Cross-agent messaging standard |
| Sandboxing | E2B Firecracker microVMs | Isolation, ~150ms cold start |
| Code Embeddings | voyage-code-3 + Qdrant/pgvector | Best code retrieval, 13-17% better than alternatives |
| Agent Memory | Mem0 (primary) | 47K stars, LOCOMO benchmark winner |
| Durable Workflows | Temporal or Inngest | Long-running SDLC tasks, retry, audit |
| Frontend Streaming | AG-UI Protocol | Agent-to-UI event streaming |
| Auth | SAML 2.0 / OIDC / SCIM via WorkOS | Enterprise SSO required |

**DO NOT introduce CrewAI, AutoGen, or any alternative orchestration framework without explicit approval.**

---

## Model Routing Strategy

Route tasks through the model router — NEVER hardcode a single model.

| Task Type | Model | Target % of Tasks |
|---|---|---|
| Architecture decisions, root-cause analysis, security reasoning | Claude Opus 4.7 | ~15% |
| Complex code generation, multi-step reasoning | GPT-5.5 | ~15% |
| Long-context tasks, large file operations | Gemini 3.1 Pro | ~20% |
| Bulk operations, test generation, docs, formatting | Qwen 3.5 / DeepSeek V4 | ~50% |

Target gross margin: 60–70%. Cost per task must be tracked and surfaced in the admin dashboard.

---

## The Three Loops — Core Product

### Loop 1: Requirements Discovery
- Connect: Jira, Slack, Notion, GitHub, Gmail, Gong, Zendesk via MCP
- Agent reads → clusters → scores → generates structured spec
- Output written back to Jira/Linear
- Human MUST approve spec before any code is written

### Loop 2: Build Loop
- Flow: Spec → Architecture Agent → Code Agent → Test Agent → Security Gate → PR
- Security gate (Snyk + SonarQube) is INSIDE the loop, not optional
- If Snyk fails: agent reads CVE, rewrites, retries up to 3× autonomously
- PR only opens if ALL security gates pass
- Human approves PR before merge

### Loop 3: Production Monitoring
- Connect: CloudWatch, Datadog, Sentry, New Relic, PagerDuty, Grafana
- Alert fires → Agent investigates logs + traces → Root cause hypothesis
- Agent writes fix → sandbox test → security scan → PR → Slack notification
- Human approves PR → deploy → verification
- NEVER autonomous deploy to production. EVER.

---

## Data Privacy — Critical

- Customer code and project memory MUST stay in customer's own VPC
- NEVER send customer source code to platform backend servers
- Project Knowledge Store is deployed inside customer infrastructure
- This is a contractual guarantee — engineering must enforce it architecturally

---

## Code Standards

### Languages
- Backend: TypeScript (strict mode) or Python 3.12+. No JavaScript.
- Frontend: React 19 + TypeScript + Radix UI primitives
- IaC: Terraform (primary), Helm charts for Kubernetes deployment
- No other frameworks without explicit approval

### Quality Gates (ALL required, none optional)
- Test coverage: 80%+ minimum, no exceptions
- Snyk scan: must pass before any PR is opened
- SonarQube: quality gate must pass
- TypeScript: zero `any` types, strict mode enabled
- No hardcoded credentials, API keys, or secrets anywhere

### Secrets
- HashiCorp Vault or AWS Secrets Manager ONLY
- NEVER commit secrets to git. NEVER hardcode credentials. NEVER log secrets.

### Error Handling
- All errors must be structured (typed error objects, not string messages)
- All agent failures must be logged with: task_id, agent_id, model_used, tokens_used, error_type, timestamp
- All API errors must return RFC 7807 Problem Detail format

---

## Repository Structure

```
/
├── apps/
│   ├── api/          # Backend API (TypeScript/Fastify)
│   ├── web/          # Frontend (React 19 + Radix UI)
│   └── agent/        # Agent orchestration (LangGraph)
├── packages/
│   ├── mcp-connectors/   # All MCP server integrations
│   ├── memory/           # Mem0 + voyage-code-3 integration
│   ├── sandbox/          # E2B Firecracker wrapper
│   ├── model-router/     # Multi-model routing logic
│   └── security/         # Snyk + SonarQube integration
├── infra/
│   ├── terraform/        # Cloud infrastructure
│   └── helm/             # Kubernetes deployment charts
├── PLATFORM.md           # This file
└── docs/
    ├── adr/              # Architecture Decision Records
    └── api/              # OpenAPI 3.1 specs
```

---

## Forbidden Patterns

- ❌ DO NOT make architecture changes without opening a GitHub Discussion first
- ❌ DO NOT deploy to production. Staging only. Prod requires human approval.
- ❌ DO NOT modify `/packages/memory` or `/apps/agent/core` without explicit instruction
- ❌ DO NOT use `any` type in TypeScript
- ❌ DO NOT skip tests to meet a deadline
- ❌ DO NOT skip security scans — they are not optional
- ❌ DO NOT use gradients, emoji in UI chrome, or marketing-style copy in the product
- ❌ DO NOT introduce new dependencies without adding them to the approved list
- ❌ DO NOT merge without code review, even for small changes
- ❌ DO NOT send customer code to external APIs without explicit customer consent

---

## Design System Rules

- Primary color: #1B3A6B (deep navy)
- Accent: #2563EB (electric blue)
- Background: #0F172A (dark) / #F8FAFC (light)
- Typography: IBM Plex Mono for data/code, Inter for UI labels
- Dark mode is default
- No decorative animations — only functional ones (loading states, transitions)
- All data tables must be sortable and exportable
- Every agent action must be visible in the Activity Log with timestamp + cost

---

## When In Doubt

1. Check the ADRs in /docs/adr/ before making a structural decision
2. Open a GitHub Discussion for anything that affects the architecture
3. Ask: "Would a senior engineer at Palantir or Datadog approve this?" If no, don't do it.
4. Prefer boring, proven technology over novel, experimental alternatives
5. The product must feel like it has existed for 5 years, not like it was built in a weekend

---

*This file is the source of truth for all AI agents working on this project.*
*It is updated by the engineering lead whenever architectural decisions change.*
*Last updated: May 2026*
