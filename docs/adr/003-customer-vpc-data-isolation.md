# ADR-003: Customer VPC Data Isolation for Code and Embeddings

| Field       | Value                      |
|-------------|----------------------------|
| Status      | Accepted                   |
| Date        | 2025-05-10                 |
| Deciders    | Platform Architecture, Legal, Security |
| Ticket      | ALDLC-71                   |

---

## Context

Enterprise customers evaluating ALDLC face a fundamental objection: their source code is their most sensitive proprietary asset. Sending code to a SaaS platform — even for the purpose of AI-assisted improvement — creates unacceptable data residency, confidentiality, and regulatory risks for:

- **Financial services** (SOX, PCI-DSS): Source code for trading systems and payment processors cannot leave controlled environments
- **Healthcare** (HIPAA): Code that processes PHI carries the same classification as the data itself in some interpretations
- **Defense contractors** (ITAR, CMMC Level 2+): Export-controlled technology must remain in approved infrastructure
- **EU enterprises** (GDPR): Data residency requirements for customer data including code artifacts

We evaluated three architectural models:

| Model | Description | Data residency | Customer control | Vendor access |
|-------|-------------|----------------|------------------|---------------|
| **SaaS shared** | All data in ALDLC-operated infrastructure | Shared (ALDLC-controlled) | Low | Full |
| **Customer VPC** | All customer data stays in customer's own AWS/Azure/GCP | Customer-controlled | High | None |
| **Hybrid** | Metadata in ALDLC, code in customer VPC | Split | Medium | Metadata only |

---

## Decision

We adopt a **Customer VPC deployment model** for all customer code, embeddings, and derived artifacts. ALDLC Enterprise is deployed as a Helm chart into the customer's own Kubernetes cluster (any CNCF-conformant cluster) running within the customer's VPC.

### What stays in the customer VPC

| Data type | Storage | Access |
|-----------|---------|--------|
| Source code (cloned repositories) | Customer EFS/S3 | Agent pods within customer VPC only |
| Code embeddings (vector store) | Customer Qdrant/pgvector instance | Embedding service within customer VPC only |
| Spec documents | Customer RDS (PostgreSQL) | API pods within customer VPC only |
| Agent task outputs (diffs, PRs) | Customer RDS | API pods within customer VPC only |
| Incident logs and root-cause reports | Customer RDS | API pods within customer VPC only |
| LangGraph checkpoints | Customer RDS | Agent pods within customer VPC only |

### What flows to ALDLC infrastructure

| Data type | Destination | Purpose | Customer opt-out |
|-----------|-------------|---------|-----------------|
| Aggregated usage telemetry | ALDLC SaaS | Billing, license enforcement | No (required for licensing) |
| Helm chart updates | ALDLC ECR (public) | Platform upgrades | No |
| LLM API calls | Third-party LLM providers (see ADR-005) | Model inference | N/A (customer controls API keys) |

**Critical**: LLM API calls are made from within the customer VPC using the customer's own API keys. ALDLC never proxies or mediates LLM requests. The customer's source code is sent only to the LLM provider they have a direct contract with.

### Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Customer AWS Account                         │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                     Customer VPC                             │   │
│  │                                                              │   │
│  │  ┌──────────────┐   ┌─────────────┐   ┌──────────────────┐ │   │
│  │  │  EKS Cluster │   │  RDS (PG)   │   │  S3 / EFS        │ │   │
│  │  │  ┌─────────┐ │   │  ┌────────┐ │   │  ┌────────────┐  │ │   │
│  │  │  │ ALDLC   │◄├───┤  │ State  │ │   │  │ Code repos │  │ │   │
│  │  │  │ Platform│ │   │  │ + Specs│ │   │  │ Embeddings │  │ │   │
│  │  │  └────┬────┘ │   │  └────────┘ │   │  └────────────┘  │ │   │
│  │  │       │      │   └─────────────┘   └──────────────────┘ │   │
│  │  └───────┼──────┘                                           │   │
│  └──────────┼───────────────────────────────────────────────── ┘   │
│             │  NAT Gateway → Internet                               │
│             │                                                       │
│             ├──► api.openai.com (Customer's own key)                │
│             ├──► api.anthropic.com (Customer's own key)             │
│             └──► metrics.aldlc.example.com (usage counts only)      │
└─────────────────────────────────────────────────────────────────────┘
```

### Contractual guarantees

The ALDLC Master Service Agreement (MSA) includes:

1. **Section 8.2 — Data Isolation Guarantee**: ALDLC certifies, under penalty of contract termination and liquidated damages, that no customer source code, embeddings, or derived artifacts are accessed by ALDLC personnel or systems
2. **Section 8.3 — Audit Rights**: Customers may inspect ALDLC platform code and network egress configuration at any time with 48 hours notice
3. **Section 8.4 — Zero Vendor Lock-In**: All customer data remains in customer-controlled infrastructure. Terminating the ALDLC license results in zero data migration burden — the customer retains full ownership and access to all their data

### Deployment model

Customers deploy ALDLC via:

```bash
# Add ALDLC Helm repository
helm repo add aldlc https://charts.aldlc.example.com

# Install into customer cluster
helm install aldlc-platform aldlc/aldlc-platform \
  --namespace aldlc \
  --create-namespace \
  --values customer-values.yaml
```

ALDLC provides a Terraform module for bootstrapping the prerequisite infrastructure (EKS cluster, RDS, Redis) within the customer's account. The module is open-source and auditable.

---

## Consequences

### Positive

- **Contractual data isolation**: Can be written as a hard guarantee in the MSA, removing the most common enterprise procurement blocker
- **Regulatory compliance**: Financial services, healthcare, and government customers can deploy ALDLC within their existing compliant environments without additional controls
- **Zero vendor lock-in**: Customer data never leaves customer infrastructure. ALDLC can be uninstalled without data migration
- **Customer-controlled LLM routing**: Customers manage their own LLM API keys, contracts, and data processing agreements with LLM providers directly. ALDLC never has sight of code sent to LLMs
- **Security posture**: Reduces ALDLC's own attack surface — a breach of ALDLC infrastructure cannot expose customer code
- **Audit simplicity**: Customers' own CloudTrail, VPC flow logs, and SIEM cover all data access without requiring ALDLC-mediated audit exports

### Negative

- **Operational complexity**: Each customer deployment is an independent installation. Upgrades must be coordinated via a managed upgrade process (automated via the ALDLC operator)
- **Support overhead**: Customer infrastructure variability (different K8s versions, CNI plugins, IAM configurations) increases support complexity compared to a pure SaaS model
- **No cross-customer analytics**: ALDLC cannot build training datasets from customer code (which would be ethically problematic anyway), limiting certain product improvement feedback loops
- **Latency variability**: Agent performance depends on the customer's infrastructure quality. ALDLC can recommend but not control hardware specifications

### Neutral

- An ALDLC Kubernetes Operator is planned (Q3 roadmap) to automate upgrades, health monitoring, and support diagnostics within the customer VPC — addressing the operational complexity concern without violating data isolation

---

## Alternatives Considered

**Shared SaaS infrastructure with encryption**: Even with customer-managed encryption keys (BYOK), source code traverses ALDLC-operated systems before encryption. Insufficient for the target enterprise persona.

**Hybrid model (code in customer VPC, metadata in ALDLC)**: Reduces ALDLC's data liability but still requires the customer to trust ALDLC with metadata (commit hashes, file paths, author attribution) that may be sensitive in certain regulatory environments. The Customer VPC model is a strict superset.

**On-premises deployment (air-gapped)**: Considered for CMMC Level 3+ customers. Planned as a separate SKU in Q4, built on the same Helm chart foundation.

---

## Review

This ADR will be reviewed if:
- A major customer requests a managed-SaaS option with verifiable HSM-backed BYOK (may warrant a new ADR for a third deployment mode)
- The operational overhead of per-customer deployments exceeds 20% of engineering capacity
- Regulatory guidance changes to explicitly permit SaaS-hosted code analysis under specific contractual conditions
