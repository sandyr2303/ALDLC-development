/**
 * Shared MCP connector types for the ALDLC enterprise platform.
 */

export interface ConnectorConfig {
  readonly baseUrl: string;
  readonly apiToken: string;
  readonly timeout?: number;
  readonly retryAttempts?: number;
  readonly rateLimitRpm?: number;
}

export interface MCPConnector {
  readonly name: string;
  readonly version: string;
  connect(config: ConnectorConfig): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
  getCapabilities(): string[];
}

export interface PaginatedResponse<T> {
  readonly items: T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly hasMore: boolean;
}

export interface ApiResponse<T> {
  readonly data: T;
  readonly status: number;
  readonly rateLimitRemaining?: number;
  readonly rateLimitReset?: number;
}

export interface ConnectorError {
  readonly code: string;
  readonly message: string;
  readonly statusCode?: number;
  readonly retryable: boolean;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  readonly method: HttpMethod;
  readonly path: string;
  readonly body?: unknown;
  readonly params?: Record<string, string | number | boolean | undefined>;
  readonly headers?: Record<string, string>;
}

export interface JiraIssueFilter {
  readonly status?: string[];
  readonly assignee?: string;
  readonly priority?: string[];
  readonly labels?: string[];
  readonly sprint?: string;
  readonly createdAfter?: string;
  readonly updatedAfter?: string;
  readonly limit?: number;
}

export interface JiraIssue {
  readonly id: string;
  readonly key: string;
  readonly summary: string;
  readonly description: string | null;
  readonly status: string;
  readonly priority: string;
  readonly assignee: string | null;
  readonly reporter: string;
  readonly labels: string[];
  readonly epicKey: string | null;
  readonly storyPoints: number | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly url: string;
}

export interface JiraEpic {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly summary: string;
  readonly status: string;
  readonly doneRatio: number;
  readonly issueCount: number;
  readonly url: string;
}

export interface JiraComment {
  readonly id: string;
  readonly author: string;
  readonly body: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface JiraIssueCreate {
  readonly projectKey: string;
  readonly summary: string;
  readonly description: string;
  readonly issueType: string;
  readonly priority?: string;
  readonly assignee?: string;
  readonly labels?: string[];
  readonly epicKey?: string;
  readonly storyPoints?: number;
}

export interface JiraIssueUpdate {
  readonly summary?: string;
  readonly description?: string;
  readonly status?: string;
  readonly priority?: string;
  readonly assignee?: string;
  readonly labels?: string[];
  readonly storyPoints?: number;
}

export interface JiraSpecData {
  readonly title: string;
  readonly content: string;
  readonly issueType: 'Story' | 'Task' | 'Epic';
  readonly acceptanceCriteria: string[];
  readonly technicalNotes?: string;
}

export interface SlackThread {
  readonly ts: string;
  readonly channelId: string;
  readonly user: string;
  readonly text: string;
  readonly replyCount: number;
  readonly replies: SlackMessage[];
  readonly permalink: string;
}

export interface SlackMessage {
  readonly ts: string;
  readonly user: string;
  readonly text: string;
  readonly attachments?: SlackAttachment[];
}

export interface SlackAttachment {
  readonly title: string | null;
  readonly text: string | null;
  readonly color: string | null;
}

export interface SlackSearchResult {
  readonly messages: SlackMessage[];
  readonly total: number;
  readonly query: string;
}

export interface ApprovalRequest {
  readonly agentTaskId: string;
  readonly summary: string;
  readonly details: string;
  readonly proposedActions: string[];
  readonly riskLevel: 'low' | 'medium' | 'high';
  readonly expiresAt: string;
}

export interface GitHubPRCreate {
  readonly title: string;
  readonly body: string;
  readonly head: string;
  readonly base: string;
  readonly draft?: boolean;
  readonly reviewers?: string[];
  readonly labels?: string[];
}

export interface GitHubPR {
  readonly number: number;
  readonly title: string;
  readonly body: string | null;
  readonly state: 'open' | 'closed' | 'merged';
  readonly draft: boolean;
  readonly author: string;
  readonly headBranch: string;
  readonly baseBranch: string;
  readonly url: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly checksStatus: 'pending' | 'success' | 'failure' | 'unknown';
}

export interface GitHubCommit {
  readonly sha: string;
  readonly message: string;
  readonly author: string;
  readonly authorEmail: string;
  readonly committedAt: string;
  readonly url: string;
  readonly filesChanged: string[];
}

export interface GitHubBlameEntry {
  readonly startLine: number;
  readonly endLine: number;
  readonly commit: string;
  readonly author: string;
  readonly committedAt: string;
  readonly message: string;
}

export interface GitHubDeployment {
  readonly id: number;
  readonly environment: string;
  readonly state: string;
  readonly ref: string;
  readonly sha: string;
  readonly creator: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly url: string;
}

export interface CloudWatchAlarmFilter {
  readonly stateValue?: 'OK' | 'ALARM' | 'INSUFFICIENT_DATA';
  readonly alarmNamePrefix?: string;
  readonly alarmTypes?: string[];
}

export interface CloudWatchAlarm {
  readonly alarmName: string;
  readonly alarmDescription: string | null;
  readonly stateValue: string;
  readonly stateReason: string;
  readonly metricName: string | null;
  readonly namespace: string | null;
  readonly dimensions: Record<string, string>;
  readonly updatedAt: string;
}

export interface CloudWatchMetricDatapoint {
  readonly timestamp: string;
  readonly value: number;
  readonly unit: string;
}

export interface CloudWatchLogEvent {
  readonly timestamp: string;
  readonly message: string;
  readonly logStreamName: string;
  readonly ingestionTime: string;
}

export interface XRayTrace {
  readonly id: string;
  readonly duration: number;
  readonly responseTime: number;
  readonly hasFaults: boolean;
  readonly hasErrors: boolean;
  readonly segments: XRaySegment[];
}

export interface XRaySegment {
  readonly id: string;
  readonly name: string;
  readonly startTime: number;
  readonly endTime: number;
  readonly fault: boolean;
  readonly error: boolean;
  readonly http?: {
    readonly request: { readonly url: string; readonly method: string };
    readonly response: { readonly status: number };
  };
}

export interface CloudWatchAnomaly {
  readonly anomalyDetectorArn: string;
  readonly metricName: string;
  readonly namespace: string;
  readonly detectedAt: string;
  readonly expectedValue: number;
  readonly actualValue: number;
  readonly deviation: number;
}

export interface DatadogIncidentFilter {
  readonly state?: 'active' | 'stable' | 'resolved' | 'completed';
  readonly severity?: string[];
  readonly since?: string;
}

export interface DatadogIncident {
  readonly id: string;
  readonly title: string;
  readonly state: string;
  readonly severity: string;
  readonly createdAt: string;
  readonly resolvedAt: string | null;
  readonly commander: string | null;
  readonly impactedServices: string[];
  readonly url: string;
}

export interface DatadogTrace {
  readonly traceId: string;
  readonly spanId: string;
  readonly service: string;
  readonly operationName: string;
  readonly resourceName: string;
  readonly duration: number;
  readonly error: boolean;
  readonly startTime: string;
  readonly meta: Record<string, string>;
}

export interface DatadogLogEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly service: string;
  readonly status: string;
  readonly message: string;
  readonly host: string;
  readonly tags: string[];
}

export interface DatadogMetric {
  readonly metric: string;
  readonly points: Array<[number, number]>;
  readonly unit: string | null;
  readonly displayName: string;
}

export interface SentryException {
  readonly id: string;
  readonly eventId: string;
  readonly title: string;
  readonly type: string;
  readonly value: string;
  readonly culprit: string;
  readonly platform: string;
  readonly level: 'fatal' | 'error' | 'warning' | 'info' | 'debug';
  readonly count: number;
  readonly firstSeen: string;
  readonly lastSeen: string;
  readonly isResolved: boolean;
  readonly url: string;
}

export interface SentryStackFrame {
  readonly filename: string;
  readonly lineno: number | null;
  readonly colno: number | null;
  readonly function: string | null;
  readonly context: Array<[number, string]>;
  readonly inApp: boolean;
}

export interface SentryStackTrace {
  readonly frames: SentryStackFrame[];
  readonly exception: {
    readonly type: string;
    readonly value: string;
    readonly mechanism: string | null;
  };
}

export interface SentryRelease {
  readonly version: string;
  readonly ref: string | null;
  readonly url: string | null;
  readonly dateCreated: string;
  readonly dateReleased: string | null;
  readonly newGroups: number;
  readonly projects: string[];
  readonly commitCount: number;
  readonly deployCount: number;
}
