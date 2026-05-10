# ADR-002: Model Context Protocol (MCP) for Agent-to-Tool Communication

| Field       | Value                     |
|-------------|---------------------------|
| Status      | Accepted                  |
| Date        | 2025-05-10                |
| Deciders    | Platform Architecture Team |
| Ticket      | ALDLC-58                  |

---

## Context

ALDLC agents need to invoke a heterogeneous set of external capabilities — GitHub, Jira, CI pipelines, vector search, code execution, monitoring systems, and customer-specific internal tools. A standard protocol is required so that:

1. New tool integrations can be added by customers without modifying agent source code
2. Tools can be versioned, discovered, and invoked uniformly across all agent types (spec, code, test, incident)
3. Security boundaries are enforced — agents cannot invoke tools they are not authorized for
4. Tool capabilities are machine-readable, enabling LLMs to select the correct tool automatically

We evaluated the following integration approaches:

| Approach | Flexibility | Standardization | Security model | Ecosystem |
|----------|-------------|-----------------|----------------|-----------|
| **MCP** | High | High (open standard) | Per-server auth | 9,400+ servers |
| LangChain Tools | Medium | Medium | Custom per-tool | Mature, but proprietary |
| OpenAPI function calling | High | High | OAuth/API keys | Large, but no discovery |
| gRPC internal services | Low | Low | mTLS | Zero ecosystem |
| REST adapter pattern | Medium | Low | Custom | Custom |

The Model Context Protocol (MCP) was originally developed by Anthropic and donated to the **Linux Foundation** in early 2025, establishing it as a vendor-neutral open standard. As of May 2025, the MCP ecosystem contains over **9,400 published servers** covering the majority of SaaS tools encountered in enterprise software delivery pipelines.

---

## Decision

We adopt **MCP (Model Context Protocol)** as the universal protocol for all agent-to-tool communication in ALDLC.

### Architecture

```
┌─────────────────────────────────────────────────────┐
│                   LangGraph Agent                    │
│  (spec_agent / code_agent / test_agent / rca_agent) │
└─────────────────────────┬───────────────────────────┘
                          │  MCP client SDK (stdio/SSE/HTTP)
          ┌───────────────┼───────────────────┐
          │               │                   │
   ┌──────▼──────┐ ┌──────▼──────┐  ┌────────▼────────┐
   │  GitHub MCP │ │  Jira MCP   │  │  Custom Org MCP  │
   │   Server    │ │   Server    │  │    Server        │
   └─────────────┘ └─────────────┘  └─────────────────┘
          │               │                   │
        GitHub API      Jira API          Internal APIs
```

### Implementation decisions

1. **MCP server deployment**: Each MCP server runs as a sidecar container in the agent pod or as a standalone Kubernetes service depending on resource profile. Lightweight adapters (GitHub, Jira) run as sidecars. Heavy servers (vector search, code execution gateway) run as separate deployments.

2. **Transport**: HTTP+SSE transport is used for all servers (not stdio) to support multi-tenant routing and Kubernetes-native health checks.

3. **Tool authorization**: Each MCP server validates the `X-Org-Id` header against a per-org tool allowlist stored in PostgreSQL. Agents receive only the tool subset their org has licensed.

4. **Tool discovery**: At agent startup, the MCP client calls `tools/list` on all registered servers. Tool manifests (name, description, input schema) are injected into the agent's system prompt as JSON, enabling zero-configuration LLM tool selection.

5. **Custom org tools**: Customers can register their own MCP servers via the admin API (`POST /admin/mcp-servers`). ALDLC provides a Python and TypeScript MCP server SDK scaffold to reduce onboarding time.

6. **Versioning**: MCP server versions are pinned per org. Breaking changes in upstream MCP servers are gated behind an opt-in migration process.

### Built-in MCP Servers

| Server | Purpose | Transport |
|--------|---------|-----------|
| `aldlc/github` | PR creation, code review, webhook events | HTTP+SSE |
| `aldlc/jira` | Ticket creation, status updates, sprint sync | HTTP+SSE |
| `aldlc/vector-search` | Codebase embedding retrieval (RAG) | HTTP+SSE |
| `aldlc/code-exec` | E2B sandbox gateway (wraps ADR-004) | HTTP+SSE |
| `aldlc/monitoring` | PagerDuty/Datadog alert ingestion | HTTP+SSE |
| `aldlc/confluence` | Documentation retrieval and authoring | HTTP+SSE |
| `aldlc/slack` | Notification dispatch, approval requests | HTTP+SSE |

---

## Consequences

### Positive

- **9,400+ existing servers**: The majority of tools ALDLC customers use are already available as MCP servers, reducing integration effort for new tool categories to near-zero
- **Linux Foundation governance**: Vendor-neutral ownership eliminates lock-in risk. The protocol will outlive any single vendor
- **LLM-native design**: MCP tool manifests are structured for LLM consumption. Claude, GPT-4, and Gemini all support MCP natively, enabling seamless multi-model tool use (see ADR-005)
- **Uniform security model**: All tool authorization flows through a single MCP gateway middleware, simplifying audit and compliance
- **Customer extensibility**: Enterprises can extend ALDLC with internal tools without modifying platform code — a key differentiator versus closed platforms
- **Streaming support**: MCP supports streaming tool responses, enabling progressive output (e.g., streaming compilation logs) back to the agent

### Negative

- **Protocol immaturity**: MCP 1.0 was finalized in early 2025. Certain edge cases (binary payloads, long-running streaming tools) have known rough edges that require workarounds
- **Operational overhead**: Running 7+ MCP servers per environment adds deployment complexity. Managed via Helm subcharts and monitored via a dedicated `mcp_server_health` check endpoint
- **Latency overhead**: The MCP RPC round-trip adds 5–15ms per tool invocation compared to direct SDK calls. Acceptable for SDLC workflows but noted for high-frequency use cases
- **Debugging complexity**: Tracing failures across agent → MCP → external API requires distributed tracing (OpenTelemetry spans propagated through all MCP calls)

### Neutral

- LangGraph agents invoke MCP tools via the `mcp` Python package's `ClientSession`. No custom transport layer is required
- MCP tool responses are typed via JSON Schema, providing the same validation guarantees as typed LangChain tools

---

## Alternatives Considered

**LangChain Tools directly**: Would require rewriting tool integrations for each new LLM framework (if we ever need to migrate from LangGraph). MCP provides framework independence.

**OpenAPI function calling**: While OpenAPI schemas can be auto-converted to LLM function definitions, there is no standard discovery mechanism or security model. MCP standardizes these.

**Internal gRPC services**: Maximum control but zero ecosystem benefit. Building all integrations in-house would consume 6+ months of engineering time that MCP servers provide for free.

---

## Review

This ADR will be reviewed if:
- MCP ecosystem growth stalls below 15,000 servers by Q4 2025 (indicating failed adoption)
- A competing standard achieves broader LLM vendor support
- MCP protocol changes introduce breaking changes requiring significant migration effort
