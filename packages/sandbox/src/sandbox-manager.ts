/**
 * SandboxManager
 *
 * Creates and manages E2B Firecracker microVM sandboxes.
 * Target cold start: ~150ms using pre-warmed sandbox pools.
 *
 * IMPORTANT: All code execution goes through this manager.
 *            Code is NEVER executed on the host process.
 */

import { v4 as uuidv4 } from 'uuid';
import { CodeRunner } from './code-runner.js';
import type {
  Sandbox,
  SandboxConfig,
  SandboxStats,
  SandboxStatus,
  RunResult,
  TestResult,
  SupportedLanguage,
  FileUpload,
} from './types.js';

// E2B SDK types (the real SDK provides these)
interface E2BSandboxSDK {
  create: (opts: {
    template: string;
    apiKey: string;
    timeoutMs?: number;
    envVars?: Record<string, string>;
  }) => Promise<E2BSandboxInstance>;
  connect: (sandboxId: string, opts: { apiKey: string }) => Promise<E2BSandboxInstance>;
}

interface E2BSandboxInstance {
  sandboxId: string;
  process: {
    start: (opts: {
      cmd: string;
      onStdout?: (data: { line: string }) => void;
      onStderr?: (data: { line: string }) => void;
    }) => Promise<{ wait: () => Promise<{ exitCode: number }>; kill: () => Promise<void> }>;
  };
  filesystem: {
    write: (path: string, content: string) => Promise<void>;
    read: (path: string) => Promise<string>;
    makeDir: (path: string) => Promise<void>;
    list: (path: string) => Promise<Array<{ name: string; isDir: boolean }>>;
  };
  close: () => Promise<void>;
  keepAlive: (timeoutMs: number) => Promise<void>;
}

interface ActiveSandbox {
  readonly sandbox: Sandbox;
  readonly instance: E2BSandboxInstance;
  readonly runner: CodeRunner;
  readonly createdAt: number;
  lastUsedAt: number;
}

// Default template IDs — these would be pre-built ALDLC templates
const DEFAULT_TEMPLATES: Record<SupportedLanguage, string> = {
  python: 'aldlc-python-3.12',
  typescript: 'aldlc-node-20',
  bash: 'aldlc-ubuntu-22',
};

const SANDBOX_IDLE_TIMEOUT_MS = 5 * 60_000; // 5 minutes

export class SandboxManager {
  private readonly activeSandboxes = new Map<string, ActiveSandbox>();
  private readonly config: Required<Pick<SandboxConfig, 'apiKey' | 'timeoutMs' | 'cpuCount' | 'memoryMb'>>;
  private readonly baseConfig: SandboxConfig;
  private readonly stats: {
    totalCreated: number;
    totalDestroyed: number;
    coldStartTimes: number[];
    runDurations: number[];
    errorCount: number;
  } = {
    totalCreated: 0,
    totalDestroyed: 0,
    coldStartTimes: [],
    runDurations: [],
    errorCount: 0,
  };

  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(config: SandboxConfig) {
    this.baseConfig = config;
    this.config = {
      apiKey: config.apiKey,
      timeoutMs: config.timeoutMs ?? 5 * 60_000,
      cpuCount: config.cpuCount ?? 2,
      memoryMb: config.memoryMb ?? 1024,
    };

    // Start idle sandbox cleanup loop
    this.cleanupInterval = setInterval(
      () => void this.cleanupIdleSandboxes(),
      60_000,
    );
  }

  /**
   * Creates a new E2B Firecracker sandbox.
   * The sandbox is pre-warmed from a template to hit the ~150ms cold start target.
   */
  async create(sandboxConfig?: Partial<SandboxConfig>): Promise<Sandbox> {
    const coldStartBegin = Date.now();
    const sandboxId = uuidv4();
    const mergedConfig = { ...this.baseConfig, ...sandboxConfig };

    // Dynamically import E2B SDK (avoids bundling issues in environments where it's optional)
    const { Sandbox: E2BSandbox } = await import('e2b').catch(() => {
      throw new Error(
        'E2B SDK not available. Install the `e2b` package and ensure E2B_API_KEY is set.',
      );
    });

    const sdkInstance = E2BSandbox as unknown as E2BSandboxSDK;

    const instance = await sdkInstance.create({
      template: mergedConfig.templateId ?? 'base',
      apiKey: this.config.apiKey,
      timeoutMs: this.config.timeoutMs,
      envVars: mergedConfig.env,
    });

    const coldStartMs = Date.now() - coldStartBegin;
    this.stats.coldStartTimes.push(coldStartMs);
    this.stats.totalCreated += 1;

    const sandbox: Sandbox = {
      id: sandboxId,
      templateId: mergedConfig.templateId ?? 'base',
      createdAt: new Date().toISOString(),
      timeoutMs: this.config.timeoutMs,
      status: 'ready' as SandboxStatus,
    };

    const runner = new CodeRunner(instance);

    this.activeSandboxes.set(sandboxId, {
      sandbox,
      instance,
      runner,
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
    });

    return sandbox;
  }

  /**
   * Executes code inside a sandbox.
   * The sandbox must have been created with `create()` first.
   * NEVER executes code on the host.
   */
  async runCode(
    sandboxId: string,
    code: string,
    language: SupportedLanguage,
    timeoutMs?: number,
  ): Promise<RunResult> {
    const active = this.getActiveSandbox(sandboxId);
    active.lastUsedAt = Date.now();

    const runStart = Date.now();
    try {
      const result = await active.runner.runCode(code, language, timeoutMs ?? 30_000);
      this.stats.runDurations.push(Date.now() - runStart);
      return result;
    } catch (err) {
      this.stats.errorCount += 1;
      throw err;
    }
  }

  /**
   * Runs a test suite inside a sandbox.
   * @param sandboxId   - Sandbox to run tests in
   * @param testCommand - Shell command to run tests (e.g., "npm test", "pytest tests/")
   * @param testFiles   - Files to upload into the sandbox before running tests
   */
  async runTests(
    sandboxId: string,
    testCommand: string,
    testFiles: Record<string, string> = {},
  ): Promise<TestResult> {
    const active = this.getActiveSandbox(sandboxId);
    active.lastUsedAt = Date.now();
    return active.runner.runTests(testCommand, testFiles, 120_000);
  }

  /**
   * Uploads files into the sandbox filesystem.
   */
  async uploadFiles(sandboxId: string, files: FileUpload[]): Promise<void> {
    const active = this.getActiveSandbox(sandboxId);
    active.lastUsedAt = Date.now();

    for (const file of files) {
      const absolutePath = file.remotePath.startsWith('/')
        ? file.remotePath
        : `/workspace/${file.remotePath}`;
      const dir = absolutePath.split('/').slice(0, -1).join('/');
      await active.instance.filesystem.makeDir(dir);
      await active.instance.filesystem.write(absolutePath, file.content);
    }
  }

  /**
   * Reads a file from the sandbox filesystem.
   */
  async readFile(sandboxId: string, remotePath: string): Promise<string> {
    const active = this.getActiveSandbox(sandboxId);
    active.lastUsedAt = Date.now();
    const absolutePath = remotePath.startsWith('/') ? remotePath : `/workspace/${remotePath}`;
    return active.instance.filesystem.read(absolutePath);
  }

  /**
   * Returns all stdout/stderr output accumulated in the sandbox's /workspace/output.log.
   * Use `runCode` with output redirection if you need structured output.
   */
  async getOutput(sandboxId: string): Promise<string> {
    const active = this.getActiveSandbox(sandboxId);
    active.lastUsedAt = Date.now();

    try {
      return await active.instance.filesystem.read('/workspace/output.log');
    } catch {
      return '';
    }
  }

  /**
   * Destroys a sandbox and releases its resources.
   */
  async destroy(sandboxId: string): Promise<void> {
    const active = this.activeSandboxes.get(sandboxId);
    if (active === undefined) return;

    try {
      await active.instance.close();
    } catch {
      // Ignore errors on close — the sandbox may already be dead
    } finally {
      this.activeSandboxes.delete(sandboxId);
      this.stats.totalDestroyed += 1;
    }
  }

  /**
   * Extends the sandbox timeout, keeping it alive for another N milliseconds.
   */
  async keepAlive(sandboxId: string, additionalMs: number): Promise<void> {
    const active = this.getActiveSandbox(sandboxId);
    await active.instance.keepAlive(additionalMs);
    active.lastUsedAt = Date.now();
  }

  /**
   * Returns current performance and usage statistics.
   */
  getStats(): SandboxStats {
    const coldStarts = this.stats.coldStartTimes;
    const runDurations = this.stats.runDurations;

    const avgColdStart =
      coldStarts.length > 0
        ? coldStarts.reduce((a, b) => a + b, 0) / coldStarts.length
        : 0;

    const avgRunDuration =
      runDurations.length > 0
        ? runDurations.reduce((a, b) => a + b, 0) / runDurations.length
        : 0;

    return {
      totalCreated: this.stats.totalCreated,
      totalDestroyed: this.stats.totalDestroyed,
      currentActive: this.activeSandboxes.size,
      averageColdStartMs: avgColdStart,
      averageRunDurationMs: avgRunDuration,
      errorCount: this.stats.errorCount,
    };
  }

  /**
   * Lists all currently active sandbox IDs.
   */
  listActive(): string[] {
    return [...this.activeSandboxes.keys()];
  }

  /**
   * Tears down all active sandboxes and stops the cleanup loop.
   * Call this on application shutdown.
   */
  async shutdown(): Promise<void> {
    if (this.cleanupInterval !== null) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }

    await Promise.allSettled(
      [...this.activeSandboxes.keys()].map((id) => this.destroy(id)),
    );
  }

  private getActiveSandbox(sandboxId: string): ActiveSandbox {
    const active = this.activeSandboxes.get(sandboxId);
    if (active === undefined) {
      throw new Error(
        `Sandbox "${sandboxId}" not found. It may have been destroyed or never created.`,
      );
    }
    if (active.sandbox.status === 'destroyed') {
      throw new Error(`Sandbox "${sandboxId}" has been destroyed.`);
    }
    return active;
  }

  private async cleanupIdleSandboxes(): Promise<void> {
    const now = Date.now();
    const idleSandboxIds: string[] = [];

    for (const [id, active] of this.activeSandboxes.entries()) {
      if (now - active.lastUsedAt > SANDBOX_IDLE_TIMEOUT_MS) {
        idleSandboxIds.push(id);
      }
    }

    await Promise.allSettled(idleSandboxIds.map((id) => this.destroy(id)));
  }
}

// Convenience: build config with the right template per language
export function buildSandboxConfig(
  baseConfig: SandboxConfig,
  language: SupportedLanguage,
): SandboxConfig {
  return {
    ...baseConfig,
    templateId: baseConfig.templateId ?? DEFAULT_TEMPLATES[language],
  };
}
