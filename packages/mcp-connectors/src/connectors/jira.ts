/**
 * Jira MCP Connector
 *
 * Wraps the Jira REST API v3 for issue management, epic retrieval,
 * comment handling, and writing approved specs back as Jira issues.
 */

import { BaseConnector } from '../base-connector.js';
import type {
  ConnectorConfig,
  JiraComment,
  JiraEpic,
  JiraIssue,
  JiraIssueCreate,
  JiraIssueFilter,
  JiraIssueUpdate,
  JiraSpecData,
  PaginatedResponse,
} from '../types.js';

interface JiraApiIssue {
  id: string;
  key: string;
  self: string;
  fields: {
    summary: string;
    description: JiraAdfDocument | null;
    status: { name: string };
    priority: { name: string } | null;
    assignee: { displayName: string } | null;
    reporter: { displayName: string };
    labels: string[];
    customfield_10014: string | null; // Epic link
    story_points?: number | null;
    customfield_10028?: number | null; // Story points (classic)
    created: string;
    updated: string;
  };
}

interface JiraAdfDocument {
  type: 'doc';
  version: number;
  content: JiraAdfNode[];
}

interface JiraAdfNode {
  type: string;
  content?: JiraAdfNode[];
  text?: string;
}

interface JiraApiComment {
  id: string;
  author: { displayName: string };
  body: JiraAdfDocument | string;
  created: string;
  updated: string;
}

interface JiraSearchResponse {
  issues: JiraApiIssue[];
  total: number;
  startAt: number;
  maxResults: number;
}

interface JiraEpicResponse {
  id: string;
  key: string;
  self: string;
  name: string;
  summary: string;
  done: boolean;
  issuesCount?: number;
}

function extractTextFromAdf(doc: JiraAdfDocument | string | null): string {
  if (doc === null) return '';
  if (typeof doc === 'string') return doc;

  function extractNode(node: JiraAdfNode): string {
    if (node.type === 'text' && node.text !== undefined) return node.text;
    if (node.content === undefined || node.content.length === 0) return '';
    return node.content.map(extractNode).join('');
  }

  return doc.content.map(extractNode).join('\n');
}

function buildAdfDocument(markdown: string): JiraAdfDocument {
  const paragraphs = markdown.split('\n\n').filter((p) => p.trim().length > 0);
  return {
    type: 'doc',
    version: 1,
    content: paragraphs.map((paragraph) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: paragraph.trim() }],
    })),
  };
}

function mapApiIssue(issue: JiraApiIssue, baseUrl: string): JiraIssue {
  const storyPoints =
    issue.fields.story_points ??
    issue.fields.customfield_10028 ??
    null;

  return {
    id: issue.id,
    key: issue.key,
    summary: issue.fields.summary,
    description: extractTextFromAdf(issue.fields.description) || null,
    status: issue.fields.status.name,
    priority: issue.fields.priority?.name ?? 'None',
    assignee: issue.fields.assignee?.displayName ?? null,
    reporter: issue.fields.reporter.displayName,
    labels: issue.fields.labels,
    epicKey: issue.fields.customfield_10014,
    storyPoints: typeof storyPoints === 'number' ? storyPoints : null,
    createdAt: issue.fields.created,
    updatedAt: issue.fields.updated,
    url: `${baseUrl}/browse/${issue.key}`,
  };
}

export class JiraConnector extends BaseConnector {
  readonly name = 'jira';
  readonly version = '1.0.0';

  getCapabilities(): string[] {
    return [
      'get_issues',
      'get_epics',
      'get_comments',
      'create_issue',
      'update_issue',
      'write_spec',
    ];
  }

  protected override buildAuthHeaders(config: ConnectorConfig): Record<string, string> {
    // Jira Cloud uses Basic auth with email:api_token base64 encoded
    // The apiToken field should be "email:token" or just the token (PAT for Server)
    if (config.apiToken.includes(':')) {
      const encoded = Buffer.from(config.apiToken).toString('base64');
      return { Authorization: `Basic ${encoded}` };
    }
    return { Authorization: `Bearer ${config.apiToken}` };
  }

  protected override async validateConnection(): Promise<void> {
    await this.request<{ self: string }>({
      method: 'GET',
      path: '/rest/api/3/myself',
    });
  }

  async getIssues(
    projectKey: string,
    filters: JiraIssueFilter = {},
  ): Promise<PaginatedResponse<JiraIssue>> {
    const jqlParts: string[] = [`project = "${projectKey}"`];

    if (filters.status !== undefined && filters.status.length > 0) {
      const statuses = filters.status.map((s) => `"${s}"`).join(', ');
      jqlParts.push(`status in (${statuses})`);
    }
    if (filters.assignee !== undefined) {
      jqlParts.push(`assignee = "${filters.assignee}"`);
    }
    if (filters.priority !== undefined && filters.priority.length > 0) {
      const priorities = filters.priority.map((p) => `"${p}"`).join(', ');
      jqlParts.push(`priority in (${priorities})`);
    }
    if (filters.labels !== undefined && filters.labels.length > 0) {
      const labels = filters.labels.map((l) => `"${l}"`).join(', ');
      jqlParts.push(`labels in (${labels})`);
    }
    if (filters.sprint !== undefined) {
      jqlParts.push(`sprint = "${filters.sprint}"`);
    }
    if (filters.createdAfter !== undefined) {
      jqlParts.push(`created >= "${filters.createdAfter}"`);
    }
    if (filters.updatedAfter !== undefined) {
      jqlParts.push(`updated >= "${filters.updatedAfter}"`);
    }

    const jql = jqlParts.join(' AND ');
    const maxResults = filters.limit ?? 50;

    const response = await this.request<JiraSearchResponse>({
      method: 'GET',
      path: '/rest/api/3/search',
      params: {
        jql,
        maxResults,
        fields:
          'summary,description,status,priority,assignee,reporter,labels,customfield_10014,customfield_10028,created,updated',
      },
    });

    const cfg = this.getConfig();
    const items = response.data.issues.map((issue) => mapApiIssue(issue, cfg.baseUrl));

    return {
      items,
      total: response.data.total,
      page: Math.floor(response.data.startAt / maxResults) + 1,
      pageSize: maxResults,
      hasMore: response.data.startAt + response.data.issues.length < response.data.total,
    };
  }

  async getEpics(projectKey: string): Promise<JiraEpic[]> {
    const response = await this.request<JiraSearchResponse>({
      method: 'GET',
      path: '/rest/api/3/search',
      params: {
        jql: `project = "${projectKey}" AND issuetype = Epic ORDER BY created DESC`,
        maxResults: 100,
        fields: 'summary,status,created,updated',
      },
    });

    const cfg = this.getConfig();

    return response.data.issues.map((issue) => {
      const epicData = issue as JiraApiIssue & { fields: { name?: string } };
      return {
        id: issue.id,
        key: issue.key,
        name: epicData.fields.name ?? issue.fields.summary,
        summary: issue.fields.summary,
        status: issue.fields.status.name,
        doneRatio: 0, // Would require sub-issue aggregation
        issueCount: 0,
        url: `${cfg.baseUrl}/browse/${issue.key}`,
      } satisfies JiraEpic;
    });
  }

  async getComments(issueId: string): Promise<JiraComment[]> {
    const response = await this.request<{
      comments: JiraApiComment[];
      total: number;
    }>({
      method: 'GET',
      path: `/rest/api/3/issue/${issueId}/comment`,
      params: { orderBy: 'created', maxResults: 100 },
    });

    return response.data.comments.map((comment) => ({
      id: comment.id,
      author: comment.author.displayName,
      body: extractTextFromAdf(comment.body),
      createdAt: comment.created,
      updatedAt: comment.updated,
    }));
  }

  async createIssue(data: JiraIssueCreate): Promise<JiraIssue> {
    const body: Record<string, unknown> = {
      fields: {
        project: { key: data.projectKey },
        summary: data.summary,
        description: buildAdfDocument(data.description),
        issuetype: { name: data.issueType },
        ...(data.priority !== undefined && { priority: { name: data.priority } }),
        ...(data.assignee !== undefined && {
          assignee: { accountId: data.assignee },
        }),
        ...(data.labels !== undefined && { labels: data.labels }),
        ...(data.epicKey !== undefined && { customfield_10014: data.epicKey }),
        ...(data.storyPoints !== undefined && {
          customfield_10028: data.storyPoints,
        }),
      },
    };

    const createResponse = await this.request<{ id: string; key: string }>({
      method: 'POST',
      path: '/rest/api/3/issue',
      body,
    });

    const issueResponse = await this.request<JiraApiIssue>({
      method: 'GET',
      path: `/rest/api/3/issue/${createResponse.data.key}`,
      params: {
        fields:
          'summary,description,status,priority,assignee,reporter,labels,customfield_10014,customfield_10028,created,updated',
      },
    });

    return mapApiIssue(issueResponse.data, this.getConfig().baseUrl);
  }

  async updateIssue(issueId: string, data: JiraIssueUpdate): Promise<JiraIssue> {
    const fields: Record<string, unknown> = {};

    if (data.summary !== undefined) fields['summary'] = data.summary;
    if (data.description !== undefined)
      fields['description'] = buildAdfDocument(data.description);
    if (data.priority !== undefined) fields['priority'] = { name: data.priority };
    if (data.assignee !== undefined)
      fields['assignee'] = { accountId: data.assignee };
    if (data.labels !== undefined) fields['labels'] = data.labels;
    if (data.storyPoints !== undefined)
      fields['customfield_10028'] = data.storyPoints;

    await this.request<void>({
      method: 'PUT',
      path: `/rest/api/3/issue/${issueId}`,
      body: { fields },
    });

    // Handle status transition separately
    if (data.status !== undefined) {
      const transitionsResponse = await this.request<{
        transitions: Array<{ id: string; name: string }>;
      }>({
        method: 'GET',
        path: `/rest/api/3/issue/${issueId}/transitions`,
      });

      const transition = transitionsResponse.data.transitions.find(
        (t) => t.name.toLowerCase() === data.status!.toLowerCase(),
      );

      if (transition !== undefined) {
        await this.request<void>({
          method: 'POST',
          path: `/rest/api/3/issue/${issueId}/transitions`,
          body: { transition: { id: transition.id } },
        });
      }
    }

    const issueResponse = await this.request<JiraApiIssue>({
      method: 'GET',
      path: `/rest/api/3/issue/${issueId}`,
      params: {
        fields:
          'summary,description,status,priority,assignee,reporter,labels,customfield_10014,customfield_10028,created,updated',
      },
    });

    return mapApiIssue(issueResponse.data, this.getConfig().baseUrl);
  }

  /**
   * Writes an approved spec back to Jira as a new issue (Story/Task/Epic).
   * Used by the Planning Loop after human approval.
   */
  async writeSpec(projectKey: string, specData: JiraSpecData): Promise<JiraIssue> {
    const descriptionParts = [
      specData.content,
      '',
      '## Acceptance Criteria',
      ...specData.acceptanceCriteria.map((ac, i) => `${i + 1}. ${ac}`),
    ];

    if (specData.technicalNotes !== undefined) {
      descriptionParts.push('', '## Technical Notes', specData.technicalNotes);
    }

    descriptionParts.push(
      '',
      '---',
      '_This specification was generated and approved via the ALDLC AI platform._',
    );

    return this.createIssue({
      projectKey,
      summary: specData.title,
      description: descriptionParts.join('\n'),
      issueType: specData.issueType,
      labels: ['aldlc-generated', 'spec-approved'],
    });
  }
}
