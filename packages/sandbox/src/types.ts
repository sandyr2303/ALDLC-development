/**
 * Sandbox type definitions.
 */

export type SupportedLanguage = 'python' | 'typescript' | 'bash';

export interface SandboxConfig {
  /** E2B sandbox template ID. Defaults to a pre-built ALDLC template. */
  readonly templateId?: string;
  /** API key for E2B cloud. */
  readonly apiKey: string;
  /** Maximum sandbox lifetime in milliseconds. Default: 5 minutes. */
  readonly timeoutMs?: number;
  /** CPU cores to allocate. Default: 2. */
  readonly cpuCount?: number;
  /** Memory in MB to allocate. Default: 1024. */
  readonly memoryMb?: number;
  /** Environment variables to inject into the sandbox. */
  readonly env?: Record<string, string>;
  /** Pre-installed packages. Speeds up cold start when pre-baked in the template. */
  readonly preInstalledPackages?: string[];
}

export interface Sandbox {
  readonly id: string;
  readonly templateId: string;
  readonly createdAt: string;
  readonly timeoutMs: number;
  readonly status: SandboxStatus;
}

export type SandboxStatus = 'initializing' | 'ready' | 'running' | 'destroyed' | 'error';

export interface RunResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
  readonly success: boolean;
  readonly durationMs: number;
  readonly timedOut: boolean;
}

export interface TestResult {
  readonly passed: boolean;
  readonly totalTests: number;
  readonly passedTests: number;
  readonly failedTests: number;
  readonly skippedTests: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
  readonly durationMs: number;
  readonly failures: TestFailure[];
}

export interface TestFailure {
  readonly testName: string;
  readonly errorMessage: string;
  readonly stackTrace: string | null;
  readonly file: string | null;
  readonly line: number | null;
}

export interface FileUpload {
  readonly remotePath: string;
  readonly content: string;
}

export interface SandboxStats {
  readonly totalCreated: number;
  readonly totalDestroyed: number;
  readonly currentActive: number;
  readonly averageColdStartMs: number;
  readonly averageRunDurationMs: number;
  readonly errorCount: number;
}
