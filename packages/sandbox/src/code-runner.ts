/**
 * CodeRunner
 *
 * Executes code inside an E2B Firecracker sandbox.
 * Handles language-specific execution strategies and parses test output.
 */

import type { RunResult, SupportedLanguage, TestResult, TestFailure } from './types.js';

interface E2BSandboxInstance {
  process: {
    start: (opts: {
      cmd: string;
      onStdout?: (data: { line: string }) => void;
      onStderr?: (data: { line: string }) => void;
    }) => Promise<E2BProcess>;
  };
  filesystem: {
    write: (path: string, content: string) => Promise<void>;
    makeDir: (path: string) => Promise<void>;
  };
}

interface E2BProcess {
  wait: () => Promise<{ exitCode: number }>;
  kill: () => Promise<void>;
}

export class CodeRunner {
  private readonly sandbox: E2BSandboxInstance;

  constructor(sandbox: E2BSandboxInstance) {
    this.sandbox = sandbox;
  }

  async runCode(
    code: string,
    language: SupportedLanguage,
    timeoutMs = 30_000,
  ): Promise<RunResult> {
    const startMs = Date.now();
    const stdoutLines: string[] = [];
    const stderrLines: string[] = [];

    const { entrypoint, setupCommands } = this.buildExecutionPlan(code, language);

    // Write source file
    await this.sandbox.filesystem.makeDir('/workspace');
    await this.sandbox.filesystem.write(entrypoint.filePath, entrypoint.content);

    // Run setup commands (e.g., npm install, pip install)
    for (const cmd of setupCommands) {
      const proc = await this.sandbox.process.start({
        cmd,
        onStdout: (d) => { stdoutLines.push(d.line); },
        onStderr: (d) => { stderrLines.push(d.line); },
      });
      const result = await this.withTimeout(proc, timeoutMs);
      if (result.exitCode !== 0) {
        return {
          stdout: stdoutLines.join('\n'),
          stderr: stderrLines.join('\n'),
          exitCode: result.exitCode,
          success: false,
          durationMs: Date.now() - startMs,
          timedOut: false,
        };
      }
    }

    // Execute the main command
    let timedOut = false;
    const proc = await this.sandbox.process.start({
      cmd: entrypoint.command,
      onStdout: (d) => { stdoutLines.push(d.line); },
      onStderr: (d) => { stderrLines.push(d.line); },
    });

    let exitResult: { exitCode: number };
    try {
      exitResult = await this.withTimeout(proc, timeoutMs);
    } catch (err) {
      if (err instanceof TimeoutError) {
        timedOut = true;
        await proc.kill().catch(() => void 0);
        exitResult = { exitCode: 124 }; // Standard timeout exit code
      } else {
        throw err;
      }
    }

    return {
      stdout: stdoutLines.join('\n'),
      stderr: stderrLines.join('\n'),
      exitCode: exitResult.exitCode,
      success: exitResult.exitCode === 0 && !timedOut,
      durationMs: Date.now() - startMs,
      timedOut,
    };
  }

  async runTests(
    testCommand: string,
    testFiles: Record<string, string>,
    timeoutMs = 120_000,
  ): Promise<TestResult> {
    const startMs = Date.now();
    const stdoutLines: string[] = [];
    const stderrLines: string[] = [];

    // Write all test files
    await this.sandbox.filesystem.makeDir('/workspace');
    for (const [filePath, content] of Object.entries(testFiles)) {
      const absolutePath = filePath.startsWith('/') ? filePath : `/workspace/${filePath}`;
      const dir = absolutePath.split('/').slice(0, -1).join('/');
      await this.sandbox.filesystem.makeDir(dir);
      await this.sandbox.filesystem.write(absolutePath, content);
    }

    const proc = await this.sandbox.process.start({
      cmd: `cd /workspace && ${testCommand}`,
      onStdout: (d) => { stdoutLines.push(d.line); },
      onStderr: (d) => { stderrLines.push(d.line); },
    });

    let exitResult: { exitCode: number };
    try {
      exitResult = await this.withTimeout(proc, timeoutMs);
    } catch (err) {
      if (err instanceof TimeoutError) {
        await proc.kill().catch(() => void 0);
        exitResult = { exitCode: 124 };
      } else {
        throw err;
      }
    }

    const stdout = stdoutLines.join('\n');
    const stderr = stderrLines.join('\n');
    const failures = this.parseTestFailures(stdout, stderr, testCommand);
    const stats = this.parseTestStats(stdout, stderr, testCommand);

    return {
      passed: exitResult.exitCode === 0,
      totalTests: stats.total,
      passedTests: stats.passed,
      failedTests: stats.failed,
      skippedTests: stats.skipped,
      stdout,
      stderr,
      exitCode: exitResult.exitCode,
      durationMs: Date.now() - startMs,
      failures,
    };
  }

  private buildExecutionPlan(
    code: string,
    language: SupportedLanguage,
  ): {
    entrypoint: { filePath: string; content: string; command: string };
    setupCommands: string[];
  } {
    switch (language) {
      case 'python': {
        return {
          entrypoint: {
            filePath: '/workspace/main.py',
            content: code,
            command: 'cd /workspace && python3 main.py',
          },
          setupCommands: [],
        };
      }
      case 'typescript': {
        // Write a minimal package.json for tsx execution
        const pkgJson = JSON.stringify(
          { type: 'module', dependencies: { tsx: '^4.19.0' } },
          null,
          2,
        );
        return {
          entrypoint: {
            filePath: '/workspace/main.ts',
            content: code,
            command: 'cd /workspace && npx tsx main.ts',
          },
          setupCommands: [
            'cd /workspace && echo \'' + pkgJson + '\' > package.json && npm install --silent',
          ],
        };
      }
      case 'bash': {
        return {
          entrypoint: {
            filePath: '/workspace/main.sh',
            content: `#!/usr/bin/env bash\nset -euo pipefail\n${code}`,
            command: 'bash /workspace/main.sh',
          },
          setupCommands: ['chmod +x /workspace/main.sh'],
        };
      }
      default: {
        const exhaustive: never = language;
        throw new Error(`Unsupported language: ${String(exhaustive)}`);
      }
    }
  }

  private parseTestFailures(
    stdout: string,
    stderr: string,
    testCommand: string,
  ): TestFailure[] {
    const failures: TestFailure[] = [];
    const combined = `${stdout}\n${stderr}`;

    // Jest / Vitest failure pattern
    if (testCommand.includes('jest') || testCommand.includes('vitest')) {
      const failPattern = /● (.+?)\n\n\s+(.+?)(?=\n\n●|\n\nTest Suites:|\Z)/gs;
      let match: RegExpExecArray | null;
      while ((match = failPattern.exec(combined)) !== null) {
        failures.push({
          testName: match[1]?.trim() ?? 'Unknown test',
          errorMessage: match[2]?.trim() ?? '',
          stackTrace: null,
          file: null,
          line: null,
        });
      }
      return failures;
    }

    // Pytest failure pattern
    if (testCommand.includes('pytest')) {
      const failPattern = /FAILED (.+?) - (.+)/g;
      let match: RegExpExecArray | null;
      while ((match = failPattern.exec(combined)) !== null) {
        const [filePart, lineNumStr] = (match[1] ?? '').split('::')[0]?.split(':') ?? [];
        failures.push({
          testName: match[1]?.trim() ?? 'Unknown test',
          errorMessage: match[2]?.trim() ?? '',
          stackTrace: null,
          file: filePart ?? null,
          line: lineNumStr !== undefined ? parseInt(lineNumStr, 10) : null,
        });
      }
      return failures;
    }

    // Generic: look for FAIL / ERROR lines
    const errorLines = combined.split('\n').filter(
      (l) => l.match(/^\s*(FAIL|ERROR|✗|✕|×)/),
    );
    for (const line of errorLines) {
      failures.push({
        testName: line.trim(),
        errorMessage: line.trim(),
        stackTrace: null,
        file: null,
        line: null,
      });
    }

    return failures;
  }

  private parseTestStats(
    stdout: string,
    stderr: string,
    _testCommand: string,
  ): { total: number; passed: number; failed: number; skipped: number } {
    const combined = `${stdout}\n${stderr}`;

    // Jest pattern: "Tests: 3 failed, 10 passed, 13 total"
    const jestMatch = /Tests:\s+(?:(\d+)\s+failed,\s+)?(?:(\d+)\s+passed,\s+)?(\d+)\s+total/i.exec(combined);
    if (jestMatch !== null) {
      const failed = parseInt(jestMatch[1] ?? '0', 10);
      const passed = parseInt(jestMatch[2] ?? '0', 10);
      const total = parseInt(jestMatch[3] ?? '0', 10);
      return { total, passed, failed, skipped: total - passed - failed };
    }

    // Pytest pattern: "5 passed, 1 failed, 2 warnings"
    const pytestMatch = /(\d+)\s+passed(?:,\s+(\d+)\s+failed)?(?:,\s+(\d+)\s+skipped)?/i.exec(combined);
    if (pytestMatch !== null) {
      const passed = parseInt(pytestMatch[1] ?? '0', 10);
      const failed = parseInt(pytestMatch[2] ?? '0', 10);
      const skipped = parseInt(pytestMatch[3] ?? '0', 10);
      return { total: passed + failed + skipped, passed, failed, skipped };
    }

    return { total: 0, passed: 0, failed: 0, skipped: 0 };
  }

  private async withTimeout(
    proc: E2BProcess,
    timeoutMs: number,
  ): Promise<{ exitCode: number }> {
    return Promise.race([
      proc.wait(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new TimeoutError(timeoutMs)), timeoutMs),
      ),
    ]);
  }
}

class TimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Process timed out after ${timeoutMs}ms`);
    this.name = 'TimeoutError';
  }
}
