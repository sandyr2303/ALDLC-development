/**
 * @aldlc/sandbox
 *
 * E2B Firecracker sandbox wrapper for safe AI code execution.
 * NEVER executes agent-generated code on the host process.
 */

export { SandboxManager, buildSandboxConfig } from './sandbox-manager.js';
export { CodeRunner } from './code-runner.js';

export type {
  SandboxConfig,
  Sandbox,
  SandboxStatus,
  SandboxStats,
  RunResult,
  TestResult,
  TestFailure,
  FileUpload,
  SupportedLanguage,
} from './types.js';
