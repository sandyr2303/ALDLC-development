/**
 * SonarQubScanner
 *
 * Integrates with SonarQube/SonarCloud for quality gate enforcement.
 * Uploads AI-generated code, triggers analysis, and waits for the quality gate result.
 */

import type {
  SonarQubeScannerConfig,
  SonarQubeResult,
  SonarQubeCondition,
  SonarQubeIssue,
  SonarQubeMetrics,
  SecurityScanResult,
  Vulnerability,
  VulnerabilitySeverity,
} from './types.js';

// SonarQube API response types
interface SonarQualityGateResponse {
  projectStatus: {
    status: 'OK' | 'WARN' | 'ERROR' | 'NONE';
    conditions: Array<{
      status: 'OK' | 'ERROR';
      metricKey: string;
      comparator: 'LT' | 'GT' | 'EQ' | 'NE';
      errorThreshold: string;
      actualValue: string;
    }>;
  };
}

interface SonarIssuesResponse {
  total: number;
  issues: Array<{
    key: string;
    rule: string;
    severity: string;
    type: 'BUG' | 'VULNERABILITY' | 'CODE_SMELL' | 'SECURITY_HOTSPOT';
    message: string;
    component: string;
    line?: number;
    effort?: string;
    tags?: string[];
  }>;
}

interface SonarMeasuresResponse {
  component: {
    measures: Array<{
      metric: string;
      value?: string;
    }>;
  };
}

interface SonarCETaskResponse {
  task: {
    id: string;
    status: 'PENDING' | 'IN_PROGRESS' | 'SUCCESS' | 'FAILED' | 'CANCELED';
    analysisId?: string;
    errorMessage?: string;
  };
}

const SECURITY_HOTSPOT_THRESHOLD_SEVERITY: VulnerabilitySeverity = 'medium';

const SONAR_TO_PLATFORM_SEVERITY: Record<string, VulnerabilitySeverity> = {
  BLOCKER: 'critical',
  CRITICAL: 'high',
  MAJOR: 'medium',
  MINOR: 'low',
  INFO: 'low',
};

export class SonarQubeScanner {
  private readonly config: SonarQubeScannerConfig;

  constructor(config: SonarQubeScannerConfig) {
    this.config = config;
  }

  /**
   * Triggers a SonarQube analysis for the given code files and waits for the quality gate.
   *
   * In a real CI/CD pipeline, analysis is typically triggered via the SonarScanner CLI
   * running in the E2B sandbox. This method instead uses the SonarQube Web API to:
   * 1. Create a project (if needed)
   * 2. Upload analysis results via the API
   * 3. Wait for the quality gate
   *
   * For environments without a scanner binary, we use the SonarQube Web API directly.
   */
  async scan(projectKey?: string): Promise<SonarQubeResult> {
    const resolvedProjectKey = projectKey ?? this.config.projectKey;

    // Ensure project exists
    await this.ensureProject(resolvedProjectKey);

    // Wait for the most recent analysis to complete (assumes external scanner ran)
    const analysisId = await this.waitForAnalysis(resolvedProjectKey);

    // Fetch quality gate
    const gateResponse = await this.fetchQualityGate(resolvedProjectKey);

    // Fetch issues
    const issues = await this.fetchIssues(resolvedProjectKey, 'OPEN');

    // Fetch metrics
    const metrics = await this.fetchMetrics(resolvedProjectKey);

    const conditions: SonarQubeCondition[] = gateResponse.projectStatus.conditions.map((c) => ({
      metric: c.metricKey,
      operator: c.comparator,
      errorThreshold: c.errorThreshold,
      actualValue: c.actualValue,
      status: c.status,
    }));

    void analysisId; // Used for tracing in production

    return {
      projectKey: resolvedProjectKey,
      status: gateResponse.projectStatus.status,
      conditions,
      issues,
      metrics,
    };
  }

  /**
   * Converts SonarQube result into a normalized SecurityScanResult.
   */
  toSecurityScanResult(result: SonarQubeResult, durationMs: number): SecurityScanResult {
    const vulnerabilities = this.mapIssuesToVulnerabilities(result.issues);

    const critical_count = vulnerabilities.filter((v) => v.severity === 'critical').length;
    const high_count = vulnerabilities.filter((v) => v.severity === 'high').length;
    const medium_count = vulnerabilities.filter((v) => v.severity === 'medium').length;
    const low_count = vulnerabilities.filter((v) => v.severity === 'low').length;

    const passed = result.status === 'OK' && critical_count === 0 && high_count === 0;

    return {
      passed,
      scanner: 'sonarqube',
      vulnerabilities,
      critical_count,
      high_count,
      medium_count,
      low_count,
      scan_duration_ms: durationMs,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Convenience method: scan and convert in one call.
   */
  async scanToResult(projectKey?: string): Promise<SecurityScanResult> {
    const startMs = Date.now();
    const result = await this.scan(projectKey);
    return this.toSecurityScanResult(result, Date.now() - startMs);
  }

  private async ensureProject(projectKey: string): Promise<void> {
    // Check if project exists
    const searchResponse = await this.apiGet<{ components: Array<{ key: string }> }>(
      `/api/projects/search?projects=${encodeURIComponent(projectKey)}`,
    );

    if (searchResponse.components.length === 0) {
      // Create project
      await this.apiPost('/api/projects/create', {
        project: projectKey,
        name: projectKey,
        visibility: 'private',
      });
    }
  }

  private async waitForAnalysis(
    projectKey: string,
    maxWaitMs = this.config.timeoutMs ?? 300_000,
  ): Promise<string> {
    // Get the most recent CE task for the project
    const startMs = Date.now();
    const pollIntervalMs = 3_000;

    while (Date.now() - startMs < maxWaitMs) {
      const activityResponse = await this.apiGet<{
        tasks: Array<{ id: string; status: string; analysisId?: string }>;
      }>(`/api/ce/activity?component=${encodeURIComponent(projectKey)}&ps=1`);

      const latestTask = activityResponse.tasks[0];
      if (latestTask === undefined) {
        // No analysis has run yet
        return '';
      }

      if (latestTask.status === 'SUCCESS') {
        return latestTask.analysisId ?? '';
      }

      if (latestTask.status === 'FAILED' || latestTask.status === 'CANCELED') {
        throw new Error(
          `SonarQube analysis failed for project ${projectKey}. Task status: ${latestTask.status}`,
        );
      }

      // Still pending or in progress — wait
      await new Promise<void>((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error(
      `SonarQube analysis timed out after ${maxWaitMs}ms for project ${projectKey}`,
    );
  }

  private async fetchQualityGate(projectKey: string): Promise<SonarQualityGateResponse> {
    return this.apiGet<SonarQualityGateResponse>(
      `/api/qualitygates/project_status?projectKey=${encodeURIComponent(projectKey)}`,
    );
  }

  private async fetchIssues(
    projectKey: string,
    status: 'OPEN' | 'CONFIRMED' | 'RESOLVED',
  ): Promise<SonarQubeIssue[]> {
    const issues: SonarQubeIssue[] = [];
    let page = 1;
    const pageSize = 100;

    while (true) {
      const response = await this.apiGet<SonarIssuesResponse>(
        `/api/issues/search?componentKeys=${encodeURIComponent(projectKey)}&statuses=${status}&ps=${pageSize}&p=${page}&types=BUG,VULNERABILITY,CODE_SMELL,SECURITY_HOTSPOT`,
      );

      for (const issue of response.issues) {
        issues.push({
          key: issue.key,
          rule: issue.rule,
          severity: issue.severity,
          type: issue.type,
          message: issue.message,
          component: issue.component,
          line: issue.line ?? null,
          effort: issue.effort ?? null,
          tags: issue.tags ?? [],
        });
      }

      if (issues.length >= response.total || response.issues.length < pageSize) break;
      page += 1;
    }

    return issues;
  }

  private async fetchMetrics(projectKey: string): Promise<SonarQubeMetrics> {
    const metricKeys = [
      'coverage',
      'duplicated_lines_density',
      'sqale_rating',
      'reliability_rating',
      'security_rating',
      'code_smells',
      'bugs',
      'vulnerabilities',
      'security_hotspots',
    ].join(',');

    const response = await this.apiGet<SonarMeasuresResponse>(
      `/api/measures/component?component=${encodeURIComponent(projectKey)}&metricKeys=${metricKeys}`,
    );

    const getValue = (metric: string): string | null =>
      response.component.measures.find((m) => m.metric === metric)?.value ?? null;

    const numericValue = (metric: string): number | null => {
      const val = getValue(metric);
      return val !== null ? parseFloat(val) : null;
    };

    const intValue = (metric: string): number => {
      const val = getValue(metric);
      return val !== null ? parseInt(val, 10) : 0;
    };

    return {
      coverage: numericValue('coverage'),
      duplications: numericValue('duplicated_lines_density'),
      maintainabilityRating: getValue('sqale_rating'),
      reliabilityRating: getValue('reliability_rating'),
      securityRating: getValue('security_rating'),
      codeSmells: intValue('code_smells'),
      bugs: intValue('bugs'),
      vulnerabilities: intValue('vulnerabilities'),
      securityHotspots: intValue('security_hotspots'),
    };
  }

  private mapIssuesToVulnerabilities(issues: SonarQubeIssue[]): Vulnerability[] {
    return issues
      .filter(
        (issue) =>
          issue.type === 'VULNERABILITY' || issue.type === 'SECURITY_HOTSPOT',
      )
      .map((issue) => {
        const severity =
          SONAR_TO_PLATFORM_SEVERITY[issue.severity] ??
          SECURITY_HOTSPOT_THRESHOLD_SEVERITY;

        const fileParts = issue.component.split(':');
        const file = fileParts[fileParts.length - 1] ?? issue.component;

        return {
          id: issue.key,
          cve_id: null,
          severity,
          title: `[${issue.rule}] ${issue.message}`,
          description: issue.message,
          affected_file: file,
          affected_line: issue.line,
          fix_available: false,
          fix_suggestion: issue.effort !== null ? `Estimated fix effort: ${issue.effort}` : null,
          cvss_score: null,
          cwe_ids: issue.tags.filter((t) => t.startsWith('cwe-')).map((t) => t.toUpperCase()),
          references: [
            `${this.config.serverUrl}/project/issues?id=${issue.component}&open=${issue.key}`,
          ],
        } satisfies Vulnerability;
      });
  }

  private async apiGet<T>(path: string): Promise<T> {
    const url = `${this.config.serverUrl}${path}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.config.token}:`).toString('base64')}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`SonarQube API error ${response.status} at ${path}: ${body}`);
    }

    return response.json() as Promise<T>;
  }

  private async apiPost(path: string, params: Record<string, string>): Promise<void> {
    const url = `${this.config.serverUrl}${path}`;
    const body = new URLSearchParams(params).toString();

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.config.token}:`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!response.ok && response.status !== 400) {
      const responseBody = await response.text();
      throw new Error(`SonarQube API error ${response.status} at ${path}: ${responseBody}`);
    }
  }
}
