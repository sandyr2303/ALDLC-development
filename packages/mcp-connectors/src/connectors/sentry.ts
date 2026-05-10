/**
 * Sentry MCP Connector
 *
 * Wraps the Sentry API v0 for exception groups, stack traces, and releases.
 */

import { BaseConnector } from '../base-connector.js';
import type {
  ConnectorConfig,
  SentryException,
  SentryRelease,
  SentryStackTrace,
  SentryStackFrame,
} from '../types.js';

// Sentry API shapes
interface SentryApiIssue {
  id: string;
  title: string;
  type: string;
  value?: string;
  culprit: string;
  platform: string;
  level: string;
  count: string;
  firstSeen: string;
  lastSeen: string;
  isResolved: boolean;
  permalink: string;
  shortId: string;
  metadata?: {
    type?: string;
    value?: string;
  };
}

interface SentryApiEvent {
  id: string;
  eventID: string;
  entries: Array<{
    type: string;
    data: SentryExceptionEntry | SentryThreadsEntry | Record<string, unknown>;
  }>;
}

interface SentryExceptionEntry {
  values: Array<{
    type: string;
    value: string;
    mechanism?: { type?: string } | null;
    stacktrace?: {
      frames?: Array<{
        filename?: string;
        lineNo?: number;
        colNo?: number;
        function?: string;
        context?: Array<[number, string]>;
        inApp?: boolean;
      }>;
    };
  }>;
}

interface SentryThreadsEntry {
  values: Array<{
    id?: number;
    current?: boolean;
    stacktrace?: {
      frames?: Array<{
        filename?: string;
        lineNo?: number;
        colNo?: number;
        function?: string;
        context?: Array<[number, string]>;
        inApp?: boolean;
      }>;
    };
  }>;
}

interface SentryApiRelease {
  version: string;
  ref: string | null;
  url: string | null;
  dateCreated: string;
  dateReleased: string | null;
  newGroups: number;
  projects: Array<{ name: string }>;
  commitCount: number;
  deployCount: number;
}

function isExceptionEntry(
  data: Record<string, unknown>,
): data is SentryExceptionEntry {
  return 'values' in data && Array.isArray((data as SentryExceptionEntry).values);
}

export class SentryConnector extends BaseConnector {
  readonly name = 'sentry';
  readonly version = '1.0.0';

  private organizationSlug = '';

  getCapabilities(): string[] {
    return ['get_exceptions', 'get_stack_trace', 'get_releases'];
  }

  override async connect(config: ConnectorConfig): Promise<void> {
    // baseUrl format: "https://sentry.io/api/0" or "https://sentry.example.com/api/0"
    // Organization slug is embedded in the token as "orgSlug:authToken"
    if (config.apiToken.includes(':')) {
      const [slug, ...rest] = config.apiToken.split(':');
      this.organizationSlug = slug ?? '';
      // Reconstruct config with just the auth token
      const adjustedConfig = {
        ...config,
        apiToken: rest.join(':'),
      };
      await super.connect(adjustedConfig);
    } else {
      await super.connect(config);
    }
  }

  protected override buildAuthHeaders(config: ConnectorConfig): Record<string, string> {
    return { Authorization: `Bearer ${config.apiToken}` };
  }

  protected override async validateConnection(): Promise<void> {
    await this.request<{ id: string }>({
      method: 'GET',
      path: `/0/organizations/${this.organizationSlug}/`,
    });
  }

  async getExceptions(
    projectId: string,
    since: string,
    resolved = false,
    limit = 100,
  ): Promise<SentryException[]> {
    const response = await this.request<SentryApiIssue[]>({
      method: 'GET',
      path: `/0/projects/${this.organizationSlug}/${projectId}/issues/`,
      params: {
        query: `is:${resolved ? 'resolved' : 'unresolved'} firstSeen:>${since}`,
        limit,
        sort: 'date',
      },
    });

    const level = (raw: string): SentryException['level'] => {
      const valid: SentryException['level'][] = [
        'fatal',
        'error',
        'warning',
        'info',
        'debug',
      ];
      const found = valid.find((v) => v === raw.toLowerCase());
      return found ?? 'error';
    };

    return response.data.map((issue) => ({
      id: issue.id,
      eventId: issue.shortId,
      title: issue.title,
      type: issue.metadata?.type ?? issue.type,
      value: issue.metadata?.value ?? issue.value ?? issue.title,
      culprit: issue.culprit,
      platform: issue.platform,
      level: level(issue.level),
      count: parseInt(issue.count, 10),
      firstSeen: issue.firstSeen,
      lastSeen: issue.lastSeen,
      isResolved: issue.isResolved,
      url: issue.permalink,
    }));
  }

  async getStackTrace(eventId: string, issueId: string): Promise<SentryStackTrace> {
    const response = await this.request<SentryApiEvent>({
      method: 'GET',
      path: `/0/organizations/${this.organizationSlug}/events/${eventId}/`,
      params: { referrer: 'aldlc-platform' },
    });

    const event = response.data;
    let exceptionEntry: SentryExceptionEntry | null = null;

    for (const entry of event.entries) {
      if (entry.type === 'exception' && isExceptionEntry(entry.data as Record<string, unknown>)) {
        exceptionEntry = entry.data as SentryExceptionEntry;
        break;
      }
    }

    if (exceptionEntry === null || exceptionEntry.values.length === 0) {
      return {
        frames: [],
        exception: {
          type: 'UnknownException',
          value: 'No exception data found',
          mechanism: null,
        },
      };
    }

    const primaryException = exceptionEntry.values[exceptionEntry.values.length - 1]!;
    const rawFrames = primaryException.stacktrace?.frames ?? [];

    const frames: SentryStackFrame[] = rawFrames
      .slice()
      .reverse()
      .map((frame) => ({
        filename: frame.filename ?? '<unknown>',
        lineno: frame.lineNo ?? null,
        colno: frame.colNo ?? null,
        function: frame.function ?? null,
        context: frame.context ?? [],
        inApp: frame.inApp ?? false,
      }));

    return {
      frames,
      exception: {
        type: primaryException.type,
        value: primaryException.value,
        mechanism: primaryException.mechanism?.type ?? null,
      },
    };
  }

  /**
   * Retrieves recent releases for a project.
   * @param projectId - Sentry project slug (e.g. "my-backend-api")
   * @param limit     - Maximum number of releases to return (default 25)
   */
  async getReleases(projectId: string, limit = 25): Promise<SentryRelease[]> {
    const response = await this.request<SentryApiRelease[]>({
      method: 'GET',
      path: `/0/projects/${this.organizationSlug}/${projectId}/releases/`,
      params: { per_page: limit },
    });

    return response.data.map((release) => ({
      version: release.version,
      ref: release.ref,
      url: release.url,
      dateCreated: release.dateCreated,
      dateReleased: release.dateReleased,
      newGroups: release.newGroups,
      projects: release.projects.map((p) => p.name),
      commitCount: release.commitCount,
      deployCount: release.deployCount,
    }));
  }

  /**
   * Resolve an issue by ID (marks it resolved in Sentry).
   */
  async resolveIssue(issueId: string): Promise<void> {
    await this.request<void>({
      method: 'PUT',
      path: `/0/organizations/${this.organizationSlug}/issues/${issueId}/`,
      body: { status: 'resolved' },
    });
  }
}
