/**
 * @aldlc/mcp-connectors
 *
 * MCP server wrappers for all third-party integrations.
 * Each connector extends BaseConnector and implements the MCPConnector interface.
 */

export { BaseConnector, ConnectorRequestError } from './base-connector.js';
export type { RateLimiter } from './base-connector.js';

export { JiraConnector } from './connectors/jira.js';
export { SlackConnector } from './connectors/slack.js';
export { GitHubConnector } from './connectors/github.js';
export { NotionConnector } from './connectors/notion.js';
export { CloudWatchConnector } from './connectors/cloudwatch.js';
export { DatadogConnector } from './connectors/datadog.js';
export { SentryConnector } from './connectors/sentry.js';

export type {
  MCPConnector,
  ConnectorConfig,
  PaginatedResponse,
  ApiResponse,
  ConnectorError,
  HttpMethod,
  RequestOptions,

  // Jira
  JiraIssue,
  JiraEpic,
  JiraComment,
  JiraIssueCreate,
  JiraIssueUpdate,
  JiraIssueFilter,
  JiraSpecData,

  // Slack
  SlackThread,
  SlackMessage,
  SlackAttachment,
  SlackSearchResult,
  ApprovalRequest,

  // GitHub
  GitHubPR,
  GitHubPRCreate,
  GitHubCommit,
  GitHubBlameEntry,
  GitHubDeployment,

  // CloudWatch
  CloudWatchAlarm,
  CloudWatchAlarmFilter,
  CloudWatchMetricDatapoint,
  CloudWatchLogEvent,
  CloudWatchAnomaly,
  XRayTrace,
  XRaySegment,

  // Datadog
  DatadogIncident,
  DatadogIncidentFilter,
  DatadogTrace,
  DatadogLogEntry,
  DatadogMetric,

  // Sentry
  SentryException,
  SentryStackTrace,
  SentryStackFrame,
  SentryRelease,
} from './types.js';

// Notion types are exported from the connector file directly
export type {
  NotionPage,
  NotionDatabase,
  NotionPropertyValue,
  NotionSearchFilter,
  NotionCreatePage,
  NotionUpdatePage,
} from './connectors/notion.js';
