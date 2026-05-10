# ADR-004: E2B Firecracker MicroVMs for AI-Generated Code Execution

| Field       | Value                      |
|-------------|----------------------------|
| Status      | Accepted                   |
| Date        | 2025-05-10                 |
| Deciders    | Platform Architecture, Security |
| Ticket      | ALDLC-89                   |

---

## Context

ALDLC agents generate, modify, and validate source code as part of the SDLC workflow. Before proposing a pull request, agents must:

1. **Execute tests** against generated code to verify correctness
2. **Lint and type-check** modified files
3. **Run build pipelines** to confirm nothing is broken
4. **Execute arbitrary code** when validating AI-generated scripts and migration files

This code execution must be **isolated** from:

- The ALDLC platform infrastructure (a compromised agent generating malicious code must not be able to escape into the host cluster)
- Other customer workloads (multi-tenant isolation requirement)
- The underlying Kubernetes node (container escape prevention)

We evaluated four sandboxing approaches:

| Approach | Isolation level | Cold start | Persistent FS | Agent API | Maturity |
|----------|----------------|-----------|---------------|-----------|---------|
| **E2B Firecracker** | MicroVM (hardware) | ~150ms | Yes (per-session) | REST + WebSocket | Production |
| Docker-in-Docker | Container | ~500ms | Yes | Docker socket | Not recommended (security) |
| gVisor (runsc) | Syscall interception | ~300ms | Yes | Standard k8s | Beta |
| Kata Containers | VM | ~2000ms | Yes | Standard k8s | Stable |
| WASM (wasmtime) | WASM sandbox | ~10ms | Limited | Custom | Emerging |
| Native Kubernetes Jobs | Container | ~200ms | No | k8s API | Stable |

Key security requirements:

- **Hardware-level isolation**: Container escape vulnerabilities (e.g., runc CVE-2024-21626) must not provide a path to the host
- **No persistent cross-session access**: Each code execution session starts from a clean snapshot
- **Network isolation**: Generated code must not be able to make arbitrary outbound network calls during execution
- **Filesystem isolation**: Agent-provided code cannot read from paths outside the session sandbox
- **Resource limits**: CPU and memory caps enforced at the hypervisor level, not just cgroups

---

## Decision

We select **E2B** (using AWS Firecracker MicroVMs) as the code execution sandbox for all AI-generated code evaluation.

### What E2B provides

E2B is a developer-facing sandbox-as-a-service platform built on top of AWS Firecracker — the same MicroVM technology used by AWS Lambda. Each sandbox is:

- A **full Linux environment** (Ubuntu 22.04) with the agent's chosen language runtime pre-installed
- **Hardware-isolated** via KVM and the Firecracker VMM — a separate guest kernel per sandbox
- **Booted from a snapshot** in approximately **150ms cold start** (vs ~2s for traditional VMs)
- **Destroyed immediately** after task completion or timeout

### Architecture within ALDLC

```
┌────────────────────────────────────────────────────┐
│                  Agent Pod (EKS)                    │
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │              Code Agent (LangGraph)          │   │
│  │                                              │   │
│  │  1. Generate patch/script via LLM            │   │
│  │  2. Request sandbox via MCP code-exec tool   │   │
│  │  3. Upload code artifacts to sandbox         │   │
│  │  4. Execute commands in sandbox              │   │
│  │  5. Stream stdout/stderr back to agent       │   │
│  │  6. Evaluate results, update state           │   │
│  └──────────────────┬───────────────────────────┘  │
│                     │ MCP (HTTP)                    │
└─────────────────────┼──────────────────────────────┘
                      │
                      ▼
         ┌────────────────────────┐
         │  aldlc/code-exec MCP  │
         │       Server          │
         │  (E2B Client SDK)     │
         └────────────┬───────────┘
                      │ E2B REST API (TLS)
                      │ (Customer's E2B API key)
                      ▼
         ┌────────────────────────────────────────┐
         │         E2B Cloud                       │
         │  ┌────────────────────────────────┐    │
         │  │   Firecracker MicroVM          │    │
         │  │   ┌──────────────────────────┐ │    │
         │  │   │  Ubuntu 22.04 guest OS   │ │    │
         │  │   │  - Python 3.12           │ │    │
         │  │   │  - Node.js 20            │ │    │
         │  │   │  - Go 1.22               │ │    │
         │  │   │  - Rust 1.77             │ │    │
         │  │   │  - Docker                │ │    │
         │  │   └──────────────────────────┘ │    │
         │  │   KVM isolation                │    │
         │  └────────────────────────────────┘    │
         └────────────────────────────────────────┘
```

### Implementation details

1. **E2B templates**: Pre-built sandbox templates (snapshots) are maintained for each supported language stack. Templates are rebuilt weekly and on each language runtime security patch. Custom templates can be registered per customer.

2. **Session lifecycle**: Sandboxes are created per-task and destroyed immediately upon task completion or the configured timeout (`E2B_SANDBOX_TIMEOUT`, default 300s production, 60s staging).

3. **Network policy**: By default, sandboxes have egress blocked to everything except the package registry allowlist (npmjs.com, pypi.org, pkg.go.dev). Customers may configure additional allowlisted endpoints.

4. **Filesystem access**: Code artifacts are uploaded via the E2B filesystem API. Agents cannot read files outside `/workspace` in the sandbox.

5. **Output capture**: All stdout, stderr, and exit codes are streamed back to the agent via WebSocket for real-time processing. Maximum output size is 10MB per execution to prevent memory exhaustion.

6. **Cost attribution**: Each sandbox execution records duration in milliseconds and sandbox type in the `activity_log` table, feeding into the `/admin/costs` cost breakdown endpoint.

```python
# Example usage within code agent node
from e2b_code_interpreter import Sandbox

async def run_tests_in_sandbox(code_diff: str, test_command: str) -> ExecutionResult:
    async with Sandbox(
        api_key=settings.E2B_API_KEY,
        template="aldlc-python312",
        timeout=300,
        metadata={"task_id": task_id, "org_id": org_id}
    ) as sbx:
        # Upload the code
        await sbx.filesystem.write("/workspace/patch.diff", code_diff)
        
        # Apply and test
        result = await sbx.process.start_and_wait(
            f"cd /workspace && git apply patch.diff && {test_command}"
        )
        
        return ExecutionResult(
            stdout=result.stdout,
            stderr=result.stderr,
            exit_code=result.exit_code,
            duration_ms=result.duration_ms
        )
```

---

## Consequences

### Positive

- **~150ms cold start**: Firecracker's snapshot-based boot is fast enough for synchronous agent feedback loops without requiring persistent warm sandbox pools
- **MicroVM-level isolation**: Hardware virtualization provides a security boundary that is not vulnerable to container escape exploits. Kernel-level CVEs in guest OS do not affect the ALDLC host infrastructure
- **Full Linux environment**: Unlike WASM sandboxes, E2B supports any Linux program — compilers, Docker, arbitrary binaries — giving the code agent unrestricted test execution capability
- **Managed infrastructure**: E2B handles hypervisor operations, host scaling, and sandbox cleanup. ALDLC does not need to maintain bare-metal KVM infrastructure
- **Developer-friendly API**: The E2B SDK abstracts sandbox lifecycle, filesystem operations, and streaming output, reducing agent integration code to ~50 lines
- **Customer API key model**: Customers use their own E2B accounts and API keys, consistent with ADR-003 (customer VPC data isolation). E2B does not share code across customer accounts

### Negative

- **External dependency**: E2B is an external SaaS dependency. E2B outages block code validation tasks (though spec generation and human review steps are unaffected). Mitigated by a circuit breaker that falls back to "validation skipped — manual review required" mode
- **Network latency**: Sandbox API calls traverse the public internet (TLS-encrypted). This adds 20–80ms per execution call. Acceptable for test execution (which itself takes seconds) but noted for very fast unit test suites
- **Cost per execution**: E2B charges per sandbox-second. High-frequency code generation agents (bulk PR creation mode) can accumulate significant E2B costs. The model router (ADR-005) must account for this in total task cost
- **E2B vendor dependency**: If E2B changes pricing or availability, migration to a self-hosted Firecracker deployment or Kata Containers is the fallback. The MCP abstraction layer (ADR-002) ensures agents do not have direct E2B SDK calls — only the `aldlc/code-exec` MCP server does, minimizing migration scope

### Neutral

- gVisor was considered as a self-hosted alternative. It provides syscall-level isolation (not hardware-level) and requires patching the Kubernetes runtime. The operational overhead outweighs the cost savings at current scale
- Self-hosted Firecracker is on the roadmap for on-premises (air-gapped) deployments (Q4)

---

## Alternatives Considered

**Docker-in-Docker**: Rejected on security grounds. The Docker socket approach is a well-known privilege escalation vector. Even with rootless Docker, container-to-host escapes are a known risk class.

**Native Kubernetes Jobs**: Provide container-level isolation only. Pod security admission policies reduce but cannot eliminate container escape risks. Insufficient for the security posture required by enterprise customers.

**WASM (wasmtime/Wasmer)**: Excellent for pure computation sandboxing with ~10ms startup. However, WASM sandboxes cannot run native binaries (compilers, Docker, git), making them unsuitable for real-world test suite execution. Revisit if WASM system interface (WASI) matures sufficiently.

**Kata Containers**: Self-hosted VM-level isolation with ~2s cold start. Viable alternative if E2B becomes unavailable, but requires significant Kubernetes node configuration (nested virtualization enabled on EC2 metal instances). Documented as the contingency migration path.

---

## Review

This ADR will be reviewed if:
- E2B cold start exceeds 500ms consistently (impacting agent latency SLAs)
- E2B pricing increases cause execution costs to exceed 15% of total task COGS
- A critical security vulnerability is discovered in the E2B isolation boundary
- Customer requirements mandate an on-premises execution environment (triggers air-gapped ADR)
