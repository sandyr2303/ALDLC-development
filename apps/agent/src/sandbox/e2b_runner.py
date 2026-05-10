"""E2B Firecracker sandbox wrapper.

Customer code NEVER leaves the customer VPC — this module enforces that by
running all generated code in an isolated E2B Firecracker microVM.  The
sandbox is torn down after each use regardless of outcome.
"""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import AsyncIterator

import structlog
from e2b import AsyncSandbox  # type: ignore[import-untyped]

from src.config import get_settings

logger = structlog.get_logger(__name__)


@dataclass
class SandboxResult:
    """Result of executing code inside a microVM."""

    stdout: str
    stderr: str
    exit_code: int
    files: dict[str, str] = field(default_factory=dict)

    @property
    def success(self) -> bool:
        return self.exit_code == 0


class E2BSandboxRunner:
    """
    Manages E2B Firecracker microVM sandboxes for safe code execution.

    Usage:
        async with E2BSandboxRunner.session(task_id=task_id) as runner:
            result = await runner.run_python(code)
    """

    def __init__(self, task_id: str) -> None:
        self.task_id = task_id
        self._settings = get_settings()
        self._sandbox: AsyncSandbox | None = None

    # ── Context manager ───────────────────────────────────────────────────────

    @classmethod
    @asynccontextmanager
    async def session(cls, task_id: str) -> AsyncIterator["E2BSandboxRunner"]:
        """Async context manager — guarantees sandbox teardown on exit."""
        runner = cls(task_id)
        await runner._start()
        try:
            yield runner
        finally:
            await runner._stop()

    async def _start(self) -> None:
        s = self._settings
        logger.info("sandbox.starting", task_id=self.task_id, template=s.e2b_sandbox_template)
        self._sandbox = await AsyncSandbox.create(
            template=s.e2b_sandbox_template,
            api_key=s.e2b_api_key.get_secret_value(),
            timeout=s.e2b_sandbox_timeout_seconds,
        )
        logger.info("sandbox.started", task_id=self.task_id, sandbox_id=self._sandbox.sandbox_id)

    async def _stop(self) -> None:
        if self._sandbox is not None:
            try:
                await self._sandbox.kill()
                logger.info("sandbox.stopped", task_id=self.task_id)
            except Exception as exc:
                logger.warning("sandbox.stop_error", task_id=self.task_id, error=str(exc))
            finally:
                self._sandbox = None

    # ── Execution helpers ─────────────────────────────────────────────────────

    async def run_python(
        self,
        code: str,
        *,
        timeout: int = 120,
        env: dict[str, str] | None = None,
    ) -> SandboxResult:
        """Execute Python code in the sandbox."""
        return await self._exec(f"python3 -c {_shell_quote(code)}", timeout=timeout, env=env)

    async def run_command(
        self,
        command: str,
        *,
        timeout: int = 120,
        env: dict[str, str] | None = None,
    ) -> SandboxResult:
        """Execute an arbitrary shell command in the sandbox."""
        return await self._exec(command, timeout=timeout, env=env)

    async def write_file(self, path: str, content: str) -> None:
        """Write a file into the sandbox filesystem."""
        assert self._sandbox is not None, "Sandbox not started"
        await self._sandbox.files.write(path, content)
        logger.debug("sandbox.file_written", path=path, size=len(content))

    async def read_file(self, path: str) -> str:
        """Read a file from the sandbox filesystem."""
        assert self._sandbox is not None, "Sandbox not started"
        data: bytes = await self._sandbox.files.read(path)
        return data.decode("utf-8", errors="replace")

    async def install_packages(self, packages: list[str]) -> SandboxResult:
        """Install Python packages via pip."""
        pkg_str = " ".join(packages)
        return await self._exec(
            f"pip install --quiet {pkg_str}",
            timeout=180,
        )

    async def run_tests(
        self,
        test_dir: str = ".",
        *,
        framework: str = "pytest",
        timeout: int = 240,
    ) -> SandboxResult:
        """Run the test suite and return structured results."""
        if framework == "pytest":
            cmd = f"python3 -m pytest {test_dir} --tb=short --json-report --json-report-file=test_report.json -q"
        elif framework == "unittest":
            cmd = f"python3 -m unittest discover -s {test_dir} -v"
        else:
            raise ValueError(f"Unsupported test framework: {framework!r}")

        result = await self._exec(cmd, timeout=timeout)

        # Attempt to capture test report JSON
        try:
            report_json = await self.read_file("test_report.json")
            result.files["test_report.json"] = report_json
        except Exception:
            pass

        return result

    async def run_snyk_scan(self, project_path: str = ".") -> SandboxResult:
        """Run Snyk open-source vulnerability scan inside sandbox."""
        s = self._settings
        env = {"SNYK_TOKEN": s.snyk_token.get_secret_value()}
        install = await self._exec("npm install -g snyk --quiet", timeout=120, env=env)
        if not install.success:
            return install
        return await self._exec(
            f"snyk test {project_path} --json",
            timeout=180,
            env=env,
        )

    # ── Internal ──────────────────────────────────────────────────────────────

    async def _exec(
        self,
        command: str,
        *,
        timeout: int = 120,
        env: dict[str, str] | None = None,
    ) -> SandboxResult:
        assert self._sandbox is not None, "Sandbox not started — use E2BSandboxRunner.session()"

        logger.debug("sandbox.exec", task_id=self.task_id, command=command[:120])

        try:
            proc = await asyncio.wait_for(
                self._sandbox.process.start(
                    cmd=command,
                    env_vars=env or {},
                ),
                timeout=timeout + 5,
            )
            output = await asyncio.wait_for(proc.wait(), timeout=timeout)

            result = SandboxResult(
                stdout=output.stdout or "",
                stderr=output.stderr or "",
                exit_code=output.exit_code if output.exit_code is not None else -1,
            )
        except asyncio.TimeoutError:
            result = SandboxResult(
                stdout="",
                stderr=f"Command timed out after {timeout}s",
                exit_code=124,
            )

        logger.debug(
            "sandbox.exec_done",
            task_id=self.task_id,
            exit_code=result.exit_code,
            stdout_len=len(result.stdout),
            stderr_len=len(result.stderr),
        )
        return result


def _shell_quote(s: str) -> str:
    """Minimal shell-safe quoting for passing code strings."""
    return "'" + s.replace("'", "'\"'\"'") + "'"
