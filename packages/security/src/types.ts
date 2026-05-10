/**
 * Security scanning types for the ALDLC platform.
 *
 * Used by Snyk scanner, SonarQube scanner, and CVE resolver.
 * All types are strict — no `any`, no optional on required fields.
 */

export type VulnerabilitySeverity = 'critical' | 'high' | 'medium' | 'low';
export type ScannerName = 'snyk' | 'sonarqube';

export interface SecurityScanResult {
  readonly passed: boolean;
  readonly scanner: ScannerName;
  readonly vulnerabilities: Vulnerability[];
  readonly critical_count: number;
  readonly high_count: number;
  readonly medium_count: number;
  readonly low_count: number;
  readonly scan_duration_ms: number;
  readonly timestamp: string;
}

export interface Vulnerability {
  readonly id: string;
  readonly cve_id: string | null;
  readonly severity: VulnerabilitySeverity;
  readonly title: string;
  readonly description: string;
  readonly affected_file: string;
  readonly affected_line: number | null;
  readonly fix_available: boolean;
  readonly fix_suggestion: string | null;
  readonly cvss_score: number | null;
  readonly cwe_ids: string[];
  readonly references: string[];
}

export interface CVEData {
  readonly id: string;
  readonly description: string;
  readonly publishedAt: string;
  readonly lastModifiedAt: string;
  readonly cvssScore: number | null;
  readonly cvssVector: string | null;
  readonly severity: VulnerabilitySeverity;
  readonly cweIds: string[];
  readonly references: string[];
  readonly affectedProducts: AffectedProduct[];
}

export interface AffectedProduct {
  readonly vendor: string;
  readonly product: string;
  readonly versionStart: string | null;
  readonly versionEnd: string | null;
  readonly versionFixed: string | null;
}

export interface CVEFixSuggestion {
  readonly cveId: string;
  readonly affectedFile: string;
  readonly affectedLine: number | null;
  readonly rootCause: string;
  readonly fixDescription: string;
  readonly codeChange: CodeChange | null;
  readonly alternativeApproaches: string[];
  readonly confidence: number; // 0.0 – 1.0
  readonly autoApplicable: boolean;
}

export interface CodeChange {
  readonly file: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly originalCode: string;
  readonly fixedCode: string;
  readonly explanation: string;
}

// Snyk-specific types
export interface SnykResult {
  readonly projectId: string;
  readonly displayTargetFile: string;
  readonly issues: SnykIssue[];
  readonly rawResponse: SnykRawResponse;
}

export interface SnykIssue {
  readonly id: string;
  readonly title: string;
  readonly severity: VulnerabilitySeverity;
  readonly cve: string | null;
  readonly cwe: string[];
  readonly cvssScore: number | null;
  readonly description: string;
  readonly fixedIn: string[] | null;
  readonly isPatchable: boolean;
  readonly isUpgradable: boolean;
  readonly packageName: string;
  readonly packageVersion: string;
  readonly from: string[];
  readonly semver: {
    vulnerable: string[];
    unaffected: string;
  };
}

export interface SnykRawResponse {
  readonly ok: boolean;
  readonly issues: {
    vulnerabilities: SnykApiVulnerability[];
    licenses: SnykApiLicense[];
  };
  readonly dependencyCount: number;
  readonly org: string;
  readonly policy: string;
  readonly packageManager: string;
}

export interface SnykApiVulnerability {
  id: string;
  title: string;
  severity: string;
  identifiers?: { CVE?: string[]; CWE?: string[] };
  cvssScore?: number;
  description: string;
  fixedIn?: string[];
  isPatchable?: boolean;
  isUpgradable?: boolean;
  packageName?: string;
  version?: string;
  from?: string[];
  semver?: {
    vulnerable: string[];
    unaffected: string;
  };
}

export interface SnykApiLicense {
  id: string;
  severity: string;
  packageName?: string;
}

// SonarQube-specific types
export interface SonarQubeResult {
  readonly projectKey: string;
  readonly status: 'OK' | 'WARN' | 'ERROR' | 'NONE';
  readonly conditions: SonarQubeCondition[];
  readonly issues: SonarQubeIssue[];
  readonly metrics: SonarQubeMetrics;
}

export interface SonarQubeCondition {
  readonly metric: string;
  readonly operator: 'LT' | 'GT' | 'EQ' | 'NE';
  readonly errorThreshold: string;
  readonly actualValue: string;
  readonly status: 'OK' | 'ERROR';
}

export interface SonarQubeIssue {
  readonly key: string;
  readonly rule: string;
  readonly severity: string;
  readonly type: 'BUG' | 'VULNERABILITY' | 'CODE_SMELL' | 'SECURITY_HOTSPOT';
  readonly message: string;
  readonly component: string;
  readonly line: number | null;
  readonly effort: string | null;
  readonly tags: string[];
}

export interface SonarQubeMetrics {
  readonly coverage: number | null;
  readonly duplications: number | null;
  readonly maintainabilityRating: string | null;
  readonly reliabilityRating: string | null;
  readonly securityRating: string | null;
  readonly codeSmells: number;
  readonly bugs: number;
  readonly vulnerabilities: number;
  readonly securityHotspots: number;
}

// Scan pipeline types
export interface ScanPipelineConfig {
  readonly snyk: SnykScannerConfig;
  readonly sonarqube: SonarQubeScannerConfig;
  readonly maxRetries?: number;
}

export interface SnykScannerConfig {
  readonly apiToken: string;
  readonly orgId: string;
  readonly baseUrl?: string;
  readonly severity?: VulnerabilitySeverity; // Minimum severity to report
}

export interface SonarQubeScannerConfig {
  readonly serverUrl: string;
  readonly token: string;
  readonly projectKey: string;
  readonly qualityGateName?: string;
  readonly timeoutMs?: number;
}
