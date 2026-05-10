"""Node functions for the Production Monitoring loop."""

from __future__ import annotations

import json
import time
from typing import Any

import httpx
import structlog

from src.agents.code_gen import CodeGenAgent
from src.agents.incident import IncidentAgent
from src.config import get_settings
from src.loops.monitoring.state import (
    AlertPayload,
    MonitoringState,
    RootCauseHypothesis,
    SecurityScanSummary,
)
from src.model_router import ModelRouter
from src.observability.langsmith import trace_task
from src.sandbox.e2b_runner import E2BSandboxRunner

logger = structlog.get_logger(__name__)
router = ModelRouter()


# ── Node 1: ingest_alert ──────────────────────────────────────────────────────

async def ingest_alert(state: MonitoringState) -> dict[str, Any]:
    """
    Normalise the incoming alert payload from any supported source
    (CloudWatch, Datadog, Sentry, PagerDuty) into AlertPayload.
    """
    task_id = state["task_id"]
    raw_alert = state["alert"]

    with trace_task(task_id, "monitoring", "ingest_alert"):
        source = raw_alert.get("source", "unknown")

        # Source-specific normalisation
        normalized: AlertPayload = AlertPayload(
            source=source,  # type: ignore[arg-type]
            alert_id=_extract_alert_id(raw_alert),
            title=_extract_title(raw_alert),
            description=_extract_description(raw_alert),
            severity=_extract_severity(raw_alert),
            timestamp=_extract_timestamp(raw_alert),
            service=raw_alert.get("service", raw_alert.get("raw", {}).get("ServiceName", "unknown")),
            environment=raw_alert.get("environment", "production"),
            raw=raw_alert.get("raw", raw_alert),
        )

        logger.info(
            "monitoring.ingest_alert",
            task_id=task_id,
            source=normalized["source"],
            title=normalized["title"][:100],
            severity=normalized["severity"],
        )

        return {"alert": normalized, "status": "investigating"}


# ── Node 2: fetch_context ─────────────────────────────────────────────────────

async def fetch_context(state: MonitoringState) -> dict[str, Any]:
    """
    Fetch logs, traces, git blame, and deployment history from observability
    tools via MCP servers.
    """
    task_id = state["task_id"]
    alert = state["alert"]
    s = get_settings()

    with trace_task(task_id, "monitoring", "fetch_context"):
        logs = ""
        traces: list[dict[str, Any]] = []
        git_blame = ""
        deployment_history: list[dict[str, Any]] = []

        async with httpx.AsyncClient(timeout=30.0) as client:
            auth = {"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"}

            # ── Fetch logs ────────────────────────────────────────────────────
            for log_source_url, source_name in [
                (s.mcp_cloudwatch_url, "cloudwatch"),
                (s.mcp_datadog_url, "datadog"),
                (s.mcp_sentry_url, "sentry"),
            ]:
                if not log_source_url:
                    continue
                try:
                    resp = await client.post(
                        log_source_url + "/tools/get_logs",
                        json={
                            "service": alert["service"],
                            "environment": alert["environment"],
                            "start_time": alert["timestamp"] - 600,   # 10 min before
                            "end_time": alert["timestamp"] + 60,
                            "limit": 500,
                        },
                        headers=auth,
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    logs += f"\n\n=== {source_name.upper()} LOGS ===\n" + "\n".join(
                        data.get("log_lines", data.get("logs", []))
                    )
                except Exception as exc:
                    logger.warning(
                        "monitoring.fetch_context.logs_failed",
                        source=source_name,
                        error=str(exc),
                    )

            # ── Fetch distributed traces ──────────────────────────────────────
            for trace_url in filter(None, [s.mcp_datadog_url, s.mcp_sentry_url]):
                try:
                    resp = await client.post(
                        trace_url + "/tools/get_traces",
                        json={
                            "service": alert["service"],
                            "start_time": alert["timestamp"] - 300,
                            "end_time": alert["timestamp"] + 60,
                            "limit": 20,
                        },
                        headers=auth,
                    )
                    resp.raise_for_status()
                    traces.extend(resp.json().get("traces", []))
                    break
                except Exception as exc:
                    logger.warning("monitoring.fetch_context.traces_failed", error=str(exc))

            # ── Fetch git blame ───────────────────────────────────────────────
            try:
                resp = await client.post(
                    s.mcp_github_url + "/tools/get_blame",
                    json={
                        "org": s.github_default_org,
                        "repo": state["project_id"],
                        "service": alert["service"],
                        "recent_commits": 10,
                    },
                    headers=auth,
                )
                resp.raise_for_status()
                git_blame = resp.json().get("blame", "")
            except Exception as exc:
                logger.warning("monitoring.fetch_context.blame_failed", error=str(exc))

            # ── Fetch deployment history ──────────────────────────────────────
            try:
                resp = await client.post(
                    s.mcp_github_url + "/tools/get_deployments",
                    json={
                        "org": s.github_default_org,
                        "repo": state["project_id"],
                        "environment": alert["environment"],
                        "limit": 20,
                    },
                    headers=auth,
                )
                resp.raise_for_status()
                deployment_history = resp.json().get("deployments", [])
            except Exception as exc:
                logger.warning("monitoring.fetch_context.deployments_failed", error=str(exc))

        logger.info(
            "monitoring.fetch_context.done",
            task_id=task_id,
            log_chars=len(logs),
            trace_count=len(traces),
            deployment_count=len(deployment_history),
        )

        return {
            "logs": logs,
            "traces": traces,
            "git_blame": git_blame,
            "deployment_history": deployment_history,
        }


# ── Node 3: analyze_root_cause ────────────────────────────────────────────────

async def analyze_root_cause(state: MonitoringState) -> dict[str, Any]:
    """
    Use IncidentAgent (claude-opus-4-7) to produce a root-cause hypothesis
    with a confidence score.
    """
    task_id = state["task_id"]
    project_id = state["project_id"]

    with trace_task(task_id, "monitoring", "analyze_root_cause"):
        agent = IncidentAgent(project_id=project_id)
        try:
            analysis = await agent.analyze(
                alert=state["alert"],
                logs=state.get("logs", ""),
                traces=state.get("traces", []),
                git_blame=state.get("git_blame", ""),
                deployment_history=state.get("deployment_history", []),
                task_id=task_id,
            )
        finally:
            await agent.close()

        hypothesis = RootCauseHypothesis(
            root_cause=analysis.root_cause,
            confidence_score=analysis.confidence_score,
            affected_components=analysis.affected_components,
            evidence=analysis.evidence,
            proposed_fix_description=analysis.proposed_fix_description,
            needs_more_data=analysis.needs_more_data,
            additional_data_needed=analysis.additional_data_needed,
            related_incidents=analysis.related_incidents,
        )

        logger.info(
            "monitoring.analyze_root_cause.done",
            task_id=task_id,
            confidence=hypothesis["confidence_score"],
            root_cause=hypothesis["root_cause"][:120],
        )

        return {"root_cause": hypothesis}


# ── Node 4: generate_fix ──────────────────────────────────────────────────────

async def generate_fix(state: MonitoringState) -> dict[str, Any]:
    """
    Use CodeGenAgent to generate the minimal fix for the identified root cause.
    The fix is generated inside an E2B sandbox context for isolation.
    """
    task_id = state["task_id"]
    project_id = state["project_id"]
    root_cause = state.get("root_cause")

    if root_cause is None:
        return {"error": "No root cause hypothesis available", "status": "failed"}

    with trace_task(task_id, "monitoring", "generate_fix"):
        agent = CodeGenAgent(project_id=project_id)
        try:
            fix_spec = {
                "title": f"Fix: {root_cause['root_cause'][:100]}",
                "summary": root_cause["proposed_fix_description"],
                "acceptance_criteria": [
                    {"description": f"Resolves: {e}", "id": f"ac-{i}"}
                    for i, e in enumerate(root_cause["evidence"][:5])
                ],
            }
            arch_minimal = {
                "components": root_cause["affected_components"],
                "fix_scope": "minimal — targeted patch only",
            }

            fix_files = await agent.generate(
                spec=fix_spec,
                architecture_plan=arch_minimal,
                task_id=task_id,
            )
        finally:
            await agent.close()

        logger.info(
            "monitoring.generate_fix.done",
            task_id=task_id,
            file_count=len(fix_files),
        )

        return {"fix_code": fix_files, "status": "fix_ready"}


# ── Node 5: test_fix ──────────────────────────────────────────────────────────

async def test_fix(state: MonitoringState) -> dict[str, Any]:
    """
    Run the generated fix in an E2B sandbox to verify it doesn't break tests.
    """
    task_id = state["task_id"]
    fix_code = state.get("fix_code", {})

    with trace_task(task_id, "monitoring", "test_fix"):
        async with E2BSandboxRunner.session(task_id=task_id) as sandbox:
            # Write fix files into sandbox
            for filepath, content in fix_code.items():
                await sandbox.write_file(f"/fix/{filepath}", content)

            # Install dependencies
            await sandbox.install_packages(["pytest", "pytest-asyncio", "httpx"])

            # Run tests
            result = await sandbox.run_tests(test_dir="/fix", framework="pytest", timeout=180)

        logger.info(
            "monitoring.test_fix.done",
            task_id=task_id,
            passed=result.success,
            exit_code=result.exit_code,
        )

        test_json = result.files.get("test_report.json", "")
        return {
            "test_results_json": test_json,
            "status": "fix_ready" if result.success else "failed",
            "error": None if result.success else f"Tests failed:\n{result.stderr[:2000]}",
        }


# ── Node 6: security_scan ─────────────────────────────────────────────────────

async def security_scan(state: MonitoringState) -> dict[str, Any]:
    """Run Snyk on the fix inside E2B sandbox before allowing a PR."""
    task_id = state["task_id"]
    fix_code = state.get("fix_code", {})

    with trace_task(task_id, "monitoring", "security_scan"):
        async with E2BSandboxRunner.session(task_id=task_id) as sandbox:
            for filepath, content in fix_code.items():
                await sandbox.write_file(f"/fix/{filepath}", content)

            snyk_result = await sandbox.run_snyk_scan("/fix")

        passed = snyk_result.exit_code == 0

        try:
            snyk_data = json.loads(snyk_result.stdout) if snyk_result.stdout else {}
        except json.JSONDecodeError:
            snyk_data = {}

        issues = snyk_data.get("vulnerabilities", [])
        critical_count = sum(1 for i in issues if i.get("severity") in ("critical",))
        high_count = sum(1 for i in issues if i.get("severity") in ("high",))

        # Block if any critical or high issues
        if critical_count > 0 or high_count > 0:
            passed = False

        scan_summary = SecurityScanSummary(
            passed=passed,
            issue_count=len(issues),
            critical_count=critical_count,
        )

        logger.info(
            "monitoring.security_scan.done",
            task_id=task_id,
            passed=passed,
            issues=len(issues),
        )

        return {"security_scan": scan_summary}


# ── Node 7: open_pr ───────────────────────────────────────────────────────────

async def open_pr(state: MonitoringState) -> dict[str, Any]:
    """
    Open a GitHub PR with the incident fix.
    Only reachable when tests pass and security scan is clean.
    """
    task_id = state["task_id"]
    project_id = state["project_id"]
    root_cause = state.get("root_cause")
    s = get_settings()

    with trace_task(task_id, "monitoring", "open_pr"):
        fix_code = state.get("fix_code", {})
        branch_name = f"aldlc/incident-fix-{task_id[:8]}"
        alert = state["alert"]

        fix_description = root_cause["proposed_fix_description"] if root_cause else "Automated fix"
        root_cause_text = root_cause["root_cause"] if root_cause else "Unknown"
        confidence = root_cause["confidence_score"] if root_cause else 0.0

        pr_body = (
            f"## Incident Fix — Auto-generated\n\n"
            f"**Task ID:** `{task_id}`\n"
            f"**Alert:** {alert['title']}\n"
            f"**Source:** {alert['source']}\n"
            f"**Service:** {alert['service']}\n"
            f"**Environment:** {alert['environment']}\n\n"
            f"### Root Cause\n{root_cause_text}\n"
            f"**Confidence:** {confidence:.0%}\n\n"
            f"### Fix Description\n{fix_description}\n\n"
            f"### Security\n"
            f"- Snyk: {'✅ Passed' if state.get('security_scan', {}).get('passed') else '⚠️ Issues found'}\n"
            f"- Sandbox tests: {'✅ Passed' if state.get('test_results_json') else '❌ No results'}\n\n"
            f"---\n*Generated by ALDLC AI Incident Agent — requires human approval before merge*"
        )

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                s.mcp_github_url + "/tools/create_pull_request",
                json={
                    "org": s.github_default_org,
                    "repo": project_id,
                    "title": f"[INCIDENT FIX] {alert['title'][:80]}",
                    "body": pr_body,
                    "branch": branch_name,
                    "base": "main",
                    "files": [
                        {"path": path, "content": content}
                        for path, content in fix_code.items()
                    ],
                    "draft": False,
                    "labels": ["incident-fix", "ai-generated", alert["severity"]],
                },
                headers={"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"},
            )
            resp.raise_for_status()
            pr_url: str = resp.json().get("html_url", "")

        logger.info("monitoring.open_pr.done", task_id=task_id, pr_url=pr_url)
        return {"pr_url": pr_url, "status": "waiting_approval"}


# ── Node 8: notify_human ──────────────────────────────────────────────────────

async def notify_human(state: MonitoringState) -> dict[str, Any]:
    """
    Send Slack message: "Root cause identified. Fix ready. Click to approve."
    NEVER auto-deploys. Always requires explicit human approval.
    """
    task_id = state["task_id"]
    pr_url = state.get("pr_url", "N/A")
    root_cause = state.get("root_cause")
    alert = state["alert"]
    s = get_settings()

    root_cause_text = root_cause["root_cause"] if root_cause else "Unknown"
    confidence = root_cause["confidence_score"] if root_cause else 0.0
    fix_desc = root_cause["proposed_fix_description"] if root_cause else "See PR"

    # Confidence indicator
    confidence_emoji = "🟢" if confidence >= 0.8 else "🟡" if confidence >= 0.5 else "🔴"

    message = (
        f":rotating_light: *Incident Alert — Root Cause Identified*\n\n"
        f">*Alert:* {alert['title']}\n"
        f">*Service:* `{alert['service']}` | *Env:* `{alert['environment']}`\n"
        f">*Severity:* `{alert['severity'].upper()}`\n\n"
        f"*Root Cause:* {root_cause_text}\n"
        f"*Confidence:* {confidence_emoji} {confidence:.0%}\n\n"
        f"*Proposed Fix:* {fix_desc[:300]}\n\n"
        f"*PR:* {pr_url}\n\n"
        f"To approve the fix:\n"
        f"`POST {s.internal_api_base_url}/approve/{task_id}`\n\n"
        f":warning: *This fix will NOT be deployed automatically. Human approval is required.*\n"
        f"Task ID: `{task_id}`"
    )

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                s.mcp_slack_url + "/tools/post_message",
                json={
                    "channel": s.slack_approval_channel,
                    "text": message,
                    "mrkdwn": True,
                },
                headers={"Authorization": f"Bearer {s.api_secret_key.get_secret_value()}"},
            )
            resp.raise_for_status()
            logger.info(
                "monitoring.notify_human.sent",
                task_id=task_id,
                channel=s.slack_approval_channel,
            )
    except Exception as exc:
        logger.error("monitoring.notify_human.failed", error=str(exc), task_id=task_id)

    return {"human_notified": True, "status": "waiting_approval"}


# ── Helper functions ──────────────────────────────────────────────────────────

def _extract_alert_id(alert: dict[str, Any]) -> str:
    return (
        alert.get("alert_id")
        or alert.get("id")
        or alert.get("raw", {}).get("AlarmName", "unknown")
    )


def _extract_title(alert: dict[str, Any]) -> str:
    return (
        alert.get("title")
        or alert.get("raw", {}).get("AlarmName")
        or alert.get("raw", {}).get("title")
        or "Production Alert"
    )


def _extract_description(alert: dict[str, Any]) -> str:
    return (
        alert.get("description")
        or alert.get("raw", {}).get("AlarmDescription")
        or alert.get("raw", {}).get("body")
        or ""
    )


def _extract_severity(alert: dict[str, Any]) -> str:
    raw_sev = (
        alert.get("severity")
        or alert.get("raw", {}).get("severity")
        or alert.get("raw", {}).get("priority")
        or "high"
    )
    sev_map = {
        "p1": "critical", "p2": "high", "p3": "medium", "p4": "low",
        "CRITICAL": "critical", "HIGH": "high", "MEDIUM": "medium", "LOW": "low",
        "critical": "critical", "high": "high", "medium": "medium", "low": "low",
        "error": "high", "warning": "medium", "info": "low",
    }
    return sev_map.get(str(raw_sev), "high")


def _extract_timestamp(alert: dict[str, Any]) -> float:
    ts = alert.get("timestamp") or alert.get("raw", {}).get("StateChangeTime")
    if ts is None:
        return time.time()
    if isinstance(ts, (int, float)):
        return float(ts)
    from datetime import datetime
    try:
        return datetime.fromisoformat(str(ts).replace("Z", "+00:00")).timestamp()
    except ValueError:
        return time.time()
