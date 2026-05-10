/**
 * SnykScanner
 *
 * Scans AI-generated code for vulnerabilities using the Snyk API.
 * Returns a structured result with severity counts and fix suggestions.
 *
 * Used by the Build Loop for autonomous retry (max 3 times) on Critical/High findings.
 */

import type {
  SnykResult,
  SnykIssue,
  SnykRawResponse,
  SnykApiVulnerability,
  SnykScannerConfig,
  SecurityScanResult,
  Vulnerability,
  VulnerabilitySeverity,
} from './types.js';

// Snyk API shapes for test endpoint
interface SnykTestResponse {
  ok: boolean;
  issues: {
    vulnerabilities: SnykApiVulnerability[];
    licenses: Array<{ id: string; severity: string; packageName?: string }>;
  };
  dependencyCount: number;
  org: string;
  policy: string;
  packageManager: string;
  displayTargetFile: string;
  projectName: string;
}

interface SnykProjectCreateResponse {
  id: string;
  name: string;
  created: string;
}

function normalizeSeverity(raw: string): VulnerabilitySeverity {
  const lower = raw.toLowerCase();
  if (lower === 'critical') return 'critical';
  if (lower === 'high') return 'high';
  if (lower === 'medium') return 'medium';
  return 'low';
}

function mapSnykVulnerability(vuln: SnykApiVulnerability): SnykIssue {
  return {
    id: vuln.id,
    title: vuln.title,
    severity: normalizeSeverity(vuln.severity),
    cve: vuln.identifiers?.CVE?.[0] ?? null,
    cwe: vuln.identifiers?.CWE ?? [],
    cvssScore: vuln.cvssScore ?? null,
    description: vuln.description,
    fixedIn: vuln.fixedIn ?? null,
    isPatchable: vuln.isPatchable ?? false,
    isUpgradable: vuln.isUpgradable ?? false,
    packageName: vuln.packageName ?? '',
    packageVersion: vuln.version ?? '',
    from: vuln.from ?? [],
    semver: vuln.semver ?? { vulnerable: [], unaffected: '' },
  };
}

export class SnykScanner {
  private readonly config: SnykScannerConfig;
  private readonly baseUrl: string;

  constructor(config: SnykScannerConfig) {
    this.config = config;
    this.baseUrl = config.baseUrl ?? 'https://api.snyk.io';
  }

  /**
   * Scans a set of code files for vulnerabilities.
   *
   * The code map should be: `{ 'package.json': '...', 'package-lock.json': '...' }` etc.
   * Snyk primarily analyses dependency manifests but also supports code scanning (SAST).
   *
   * @param code - Map of filename to content
   */
  async scan(code: Record<string, string>): Promise<SnykResult> {
    // Detect the package manager from the files provided
    const packageManager = this.detectPackageManager(code);
    const projectDisplayFile = this.getDisplayFile(code, packageManager);

    // Upload files to Snyk for analysis via the test endpoint
    const testResponse = await this.runTest(code, packageManager);

    const issues = testResponse.issues.vulnerabilities.map(mapSnykVulnerability);

    const rawResponse: SnykRawResponse = {
      ok: testResponse.ok,
      issues: testResponse.issues,
      dependencyCount: testResponse.dependencyCount,
      org: testResponse.org,
      policy: testResponse.policy,
      packageManager: testResponse.packageManager,
    };

    return {
      projectId: `${this.config.orgId}/${testResponse.projectName ?? 'adhoc'}`,
      displayTargetFile: projectDisplayFile,
      issues,
      rawResponse,
    };
  }

  /**
   * Converts a SnykResult into a normalized list of Vulnerability objects.
   * Maps Snyk issue data to the platform's canonical Vulnerability type.
   */
  getVulnerabilities(result: SnykResult): Vulnerability[] {
    return result.issues.map((issue) => {
      const fixSuggestion = this.buildFixSuggestion(issue);

      return {
        id: issue.id,
        cve_id: issue.cve,
        severity: issue.severity,
        title: issue.title,
        description: issue.description,
        affected_file: result.displayTargetFile,
        affected_line: null, // Snyk doesn't always provide line numbers for dependency vulns
        fix_available: issue.isUpgradable || issue.isPatchable || (issue.fixedIn !== null && issue.fixedIn.length > 0),
        fix_suggestion: fixSuggestion,
        cvss_score: issue.cvssScore,
        cwe_ids: issue.cwe,
        references: issue.cve !== null ? [`https://nvd.nist.gov/vuln/detail/${issue.cve}`] : [],
      };
    });
  }

  /**
   * Wraps scan + getVulnerabilities into a single SecurityScanResult.
   */
  async scanToResult(code: Record<string, string>): Promise<SecurityScanResult> {
    const startMs = Date.now();
    const snykResult = await this.scan(code);
    const vulnerabilities = this.getVulnerabilities(snykResult);

    const minSeverity = this.config.severity ?? 'low';
    const filteredVulns = vulnerabilities.filter((v) =>
      this.severityAtLeast(v.severity, minSeverity),
    );

    const critical_count = filteredVulns.filter((v) => v.severity === 'critical').length;
    const high_count = filteredVulns.filter((v) => v.severity === 'high').length;
    const medium_count = filteredVulns.filter((v) => v.severity === 'medium').length;
    const low_count = filteredVulns.filter((v) => v.severity === 'low').length;

    const passed = critical_count === 0 && high_count === 0;

    return {
      passed,
      scanner: 'snyk',
      vulnerabilities: filteredVulns,
      critical_count,
      high_count,
      medium_count,
      low_count,
      scan_duration_ms: Date.now() - startMs,
      timestamp: new Date().toISOString(),
    };
  }

  private async runTest(
    code: Record<string, string>,
    packageManager: string,
  ): Promise<SnykTestResponse> {
    // Snyk's "test" API accepts a JSON payload with the package manifest content
    const payload: Record<string, unknown> = {
      packageManager,
      org: this.config.orgId,
    };

    // Include the package manifest content
    const manifestFile = this.getManifestFile(code, packageManager);
    if (manifestFile !== null) {
      payload['encodingType'] = 'plain';
      payload['files'] = {
        target: {
          contents: code[manifestFile] ?? '',
        },
      };

      // Include lock file if present
      const lockFile = this.getLockFile(code, packageManager);
      if (lockFile !== null && code[lockFile] !== undefined) {
        payload['files'] = {
          ...payload['files'] as Record<string, unknown>,
          additional: [{ contents: code[lockFile]! }],
        };
      }
    }

    const response = await fetch(
      `${this.baseUrl}/v1/test/${packageManager}?org=${this.config.orgId}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `token ${this.config.apiToken}`,
        },
        body: JSON.stringify(payload),
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Snyk API error ${response.status}: ${body}`);
    }

    return response.json() as Promise<SnykTestResponse>;
  }

  private detectPackageManager(code: Record<string, string>): string {
    if ('package.json' in code) return 'npm';
    if ('Pipfile' in code) return 'pip';
    if ('requirements.txt' in code) return 'pip';
    if ('pyproject.toml' in code) return 'pip';
    if ('pom.xml' in code) return 'maven';
    if ('build.gradle' in code || 'build.gradle.kts' in code) return 'gradle';
    if ('go.mod' in code) return 'gomodules';
    if ('Cargo.toml' in code) return 'cargo';
    if ('composer.json' in code) return 'composer';
    if ('Gemfile' in code) return 'rubygems';
    return 'npm';
  }

  private getManifestFile(code: Record<string, string>, packageManager: string): string | null {
    const manifests: Record<string, string[]> = {
      npm: ['package.json'],
      pip: ['requirements.txt', 'Pipfile', 'pyproject.toml'],
      maven: ['pom.xml'],
      gradle: ['build.gradle', 'build.gradle.kts'],
      gomodules: ['go.mod'],
      cargo: ['Cargo.toml'],
      composer: ['composer.json'],
      rubygems: ['Gemfile'],
    };

    const candidates = manifests[packageManager] ?? [];
    return candidates.find((f) => f in code) ?? null;
  }

  private getLockFile(code: Record<string, string>, packageManager: string): string | null {
    const lockFiles: Record<string, string[]> = {
      npm: ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'],
      pip: ['Pipfile.lock'],
      maven: [],
      gradle: [],
      gomodules: ['go.sum'],
      cargo: ['Cargo.lock'],
      composer: ['composer.lock'],
      rubygems: ['Gemfile.lock'],
    };

    const candidates = lockFiles[packageManager] ?? [];
    return candidates.find((f) => f in code) ?? null;
  }

  private getDisplayFile(code: Record<string, string>, packageManager: string): string {
    const manifest = this.getManifestFile(code, packageManager);
    return manifest ?? Object.keys(code)[0] ?? 'unknown';
  }

  private buildFixSuggestion(issue: SnykIssue): string | null {
    if (!issue.isUpgradable && !issue.isPatchable && (issue.fixedIn === null || issue.fixedIn.length === 0)) {
      return null;
    }

    const parts: string[] = [];

    if (issue.isUpgradable && issue.fixedIn !== null && issue.fixedIn.length > 0) {
      parts.push(
        `Upgrade \`${issue.packageName}\` to version ${issue.fixedIn[0]} or later (fixed in: ${issue.fixedIn.join(', ')}).`,
      );
    } else if (issue.isPatchable) {
      parts.push(`Apply the available Snyk patch for \`${issue.packageName}\`.`);
    } else if (issue.fixedIn !== null && issue.fixedIn.length > 0) {
      parts.push(`Pin \`${issue.packageName}\` to a fixed version: ${issue.fixedIn.join(', ')}.`);
    }

    if (issue.cwe.length > 0) {
      parts.push(`This vulnerability is classified as ${issue.cwe.join(', ')}.`);
    }

    return parts.length > 0 ? parts.join(' ') : null;
  }

  private severityAtLeast(severity: VulnerabilitySeverity, minimum: VulnerabilitySeverity): boolean {
    const order: Record<VulnerabilitySeverity, number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    };
    return (order[severity] ?? 0) >= (order[minimum] ?? 0);
  }
}
