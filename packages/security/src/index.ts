/**
 * @aldlc/security
 *
 * Snyk vulnerability scanning, SonarQube quality gate enforcement,
 * and CVE resolution for AI-generated code in the ALDLC platform.
 */

export { SnykScanner } from './snyk-scanner.js';
export { SonarQubeScanner } from './sonarqube-scanner.js';
export { CVEResolver } from './cve-resolver.js';

export type {
  // Canonical types
  SecurityScanResult,
  Vulnerability,
  VulnerabilitySeverity,
  ScannerName,
  CVEData,
  CVEFixSuggestion,
  AffectedProduct,
  CodeChange,

  // Snyk-specific
  SnykResult,
  SnykIssue,
  SnykRawResponse,
  SnykScannerConfig,

  // SonarQube-specific
  SonarQubeResult,
  SonarQubeCondition,
  SonarQubeIssue,
  SonarQubeMetrics,
  SonarQubeScannerConfig,

  // Pipeline config
  ScanPipelineConfig,
  SnykApiVulnerability,
} from './types.js';

/**
 * Convenience: run both Snyk and SonarQube and merge results.
 * Returns combined passed/failed status — both must pass.
 */
export async function runFullSecurityScan(params: {
  code: Record<string, string>;
  snyk: import('./types.js').SnykScannerConfig;
  sonarqube: import('./types.js').SonarQubeScannerConfig;
}): Promise<{
  snyk: import('./types.js').SecurityScanResult;
  sonarqube: import('./types.js').SecurityScanResult;
  overallPassed: boolean;
  critical_count: number;
  high_count: number;
}> {
  const { SnykScanner } = await import('./snyk-scanner.js');
  const { SonarQubeScanner } = await import('./sonarqube-scanner.js');

  const snykScanner = new SnykScanner(params.snyk);
  const sonarScanner = new SonarQubeScanner(params.sonarqube);

  const [snykResult, sonarResult] = await Promise.all([
    snykScanner.scanToResult(params.code),
    sonarScanner.scanToResult(),
  ]);

  const overallPassed = snykResult.passed && sonarResult.passed;
  const critical_count = snykResult.critical_count + sonarResult.critical_count;
  const high_count = snykResult.high_count + sonarResult.high_count;

  return {
    snyk: snykResult,
    sonarqube: sonarResult,
    overallPassed,
    critical_count,
    high_count,
  };
}
