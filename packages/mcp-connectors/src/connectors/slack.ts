/**
 * Slack MCP Connector
 *
 * Wraps the Slack Web API for thread retrieval, message search,
 * sending messages, and posting structured approval requests (Loop 3).
 */

import { BaseConnector } from '../base-connector.js';
import type {
  ApprovalRequest,
  ConnectorConfig,
  SlackMessage,
  SlackSearchResult,
  SlackThread,
} from '../types.js';

interface SlackApiResponse<T> {
  ok: boolean;
  error?: string;
  response_metadata?: { next_cursor?: string };
  messages?: T;
  message?: T;
}

interface SlackConversationHistoryMessage {
  ts: string;
  user?: string;
  bot_id?: string;
  text: string;
  reply_count?: number;
  thread_ts?: string;
  attachments?: Array<{
    title?: string;
    text?: string;
    color?: string;
  }>;
  permalink?: string;
}

interface SlackConversationRepliesResponse {
  ok: boolean;
  messages: SlackConversationHistoryMessage[];
  has_more: boolean;
}

interface SlackSearchMessagesResponse {
  ok: boolean;
  messages: {
    matches: Array<{
      ts: string;
      user?: string;
      text: string;
      channel: { id: string };
      attachments?: Array<{ title?: string; text?: string; color?: string }>;
    }>;
    total: number;
    pagination: { total_count: number };
  };
}

interface SlackPostMessageResponse {
  ok: boolean;
  ts?: string;
  channel?: string;
  error?: string;
}

interface SlackConversationHistoryResponse {
  ok: boolean;
  messages: SlackConversationHistoryMessage[];
  has_more: boolean;
  response_metadata?: { next_cursor?: string };
}

interface SlackChatPermalinkResponse {
  ok: boolean;
  permalink?: string;
}

function mapMessage(msg: SlackConversationHistoryMessage): SlackMessage {
  return {
    ts: msg.ts,
    user: msg.user ?? msg.bot_id ?? 'unknown',
    text: msg.text,
    attachments:
      msg.attachments?.map((a) => ({
        title: a.title ?? null,
        text: a.text ?? null,
        color: a.color ?? null,
      })) ?? undefined,
  };
}

export class SlackConnector extends BaseConnector {
  readonly name = 'slack';
  readonly version = '1.0.0';

  getCapabilities(): string[] {
    return [
      'get_threads',
      'search_messages',
      'send_message',
      'send_approval_request',
    ];
  }

  protected override buildAuthHeaders(config: ConnectorConfig): Record<string, string> {
    return { Authorization: `Bearer ${config.apiToken}` };
  }

  protected override async validateConnection(): Promise<void> {
    const response = await this.request<{ ok: boolean; user_id?: string }>({
      method: 'GET',
      path: '/api/auth.test',
    });
    if (!response.data.ok) {
      throw new Error('Slack auth.test failed — invalid token');
    }
  }

  /**
   * Retrieves threads from a channel since a given timestamp.
   * @param channelId - Slack channel ID (e.g. "C01234ABCD")
   * @param since     - ISO-8601 timestamp; only threads with activity after this are returned
   */
  async getThreads(channelId: string, since: string): Promise<SlackThread[]> {
    const sinceTs = (new Date(since).getTime() / 1000).toFixed(6);

    const historyResponse = await this.request<SlackConversationHistoryResponse>({
      method: 'GET',
      path: '/api/conversations.history',
      params: {
        channel: channelId,
        oldest: sinceTs,
        limit: 100,
      },
    });

    if (!historyResponse.data.ok) {
      throw new Error(`Slack conversations.history failed for channel ${channelId}`);
    }

    const threadedMessages = historyResponse.data.messages.filter(
      (m) => (m.reply_count ?? 0) > 0,
    );

    const threads: SlackThread[] = [];

    for (const msg of threadedMessages) {
      const repliesResponse = await this.request<SlackConversationRepliesResponse>({
        method: 'GET',
        path: '/api/conversations.replies',
        params: { channel: channelId, ts: msg.ts, limit: 50 },
      });

      const permalinkResponse = await this.request<SlackChatPermalinkResponse>({
        method: 'GET',
        path: '/api/chat.getPermalink',
        params: { channel: channelId, message_ts: msg.ts },
      });

      const replies = repliesResponse.data.ok
        ? repliesResponse.data.messages.slice(1).map(mapMessage)
        : [];

      threads.push({
        ts: msg.ts,
        channelId,
        user: msg.user ?? msg.bot_id ?? 'unknown',
        text: msg.text,
        replyCount: msg.reply_count ?? replies.length,
        replies,
        permalink: permalinkResponse.data.permalink ?? '',
      });
    }

    return threads;
  }

  /**
   * Searches Slack messages across all accessible channels.
   */
  async searchMessages(query: string): Promise<SlackSearchResult> {
    const response = await this.request<SlackSearchMessagesResponse>({
      method: 'GET',
      path: '/api/search.messages',
      params: { query, count: 50, sort: 'timestamp', sort_dir: 'desc' },
    });

    if (!response.data.ok) {
      throw new Error(`Slack search.messages failed for query: "${query}"`);
    }

    const messages: SlackMessage[] = response.data.messages.matches.map((match) => ({
      ts: match.ts,
      user: match.user ?? 'unknown',
      text: match.text,
      attachments:
        match.attachments?.map((a) => ({
          title: a.title ?? null,
          text: a.text ?? null,
          color: a.color ?? null,
        })) ?? undefined,
    }));

    return {
      messages,
      total: response.data.messages.pagination.total_count,
      query,
    };
  }

  /**
   * Sends a plain text (or markdown) message to a channel or DM.
   */
  async sendMessage(channelId: string, message: string): Promise<string> {
    const response = await this.request<SlackPostMessageResponse>({
      method: 'POST',
      path: '/api/chat.postMessage',
      body: {
        channel: channelId,
        text: message,
        mrkdwn: true,
      },
    });

    if (!response.data.ok || response.data.ts === undefined) {
      throw new Error(
        `Slack chat.postMessage failed: ${response.data.error ?? 'unknown error'}`,
      );
    }

    return response.data.ts;
  }

  /**
   * Sends a structured approval request for Loop 3 human-in-the-loop review.
   * Posts a Block Kit message with Approve / Reject actions.
   *
   * @param channelId   - Channel to post into (DM or ops channel)
   * @param agentTaskId - Unique ID of the agent task awaiting approval
   * @param summary     - Short description shown to the reviewer
   */
  async sendApprovalRequest(
    channelId: string,
    agentTaskId: string,
    summary: string,
    request?: ApprovalRequest,
  ): Promise<string> {
    const riskColor =
      request?.riskLevel === 'high'
        ? '#e74c3c'
        : request?.riskLevel === 'medium'
          ? '#f39c12'
          : '#27ae60';

    const blocks: unknown[] = [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: 'Human Approval Required',
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Task ID:* \`${agentTaskId}\`\n*Summary:* ${summary}`,
        },
      },
    ];

    if (request !== undefined) {
      blocks.push({
        type: 'section',
        fields: [
          {
            type: 'mrkdwn',
            text: `*Risk Level:* ${request.riskLevel.toUpperCase()}`,
          },
          {
            type: 'mrkdwn',
            text: `*Expires:* ${new Date(request.expiresAt).toLocaleString()}`,
          },
        ],
      });

      if (request.proposedActions.length > 0) {
        const actionList = request.proposedActions
          .map((a, i) => `${i + 1}. ${a}`)
          .join('\n');
        blocks.push({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Proposed Actions:*\n${actionList}`,
          },
        });
      }

      if (request.details.length > 0) {
        blocks.push({
          type: 'section',
          text: { type: 'mrkdwn', text: `*Details:*\n${request.details}` },
        });
      }
    }

    blocks.push(
      { type: 'divider' },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Approve', emoji: true },
            style: 'primary',
            value: `approve:${agentTaskId}`,
            action_id: 'approval_approve',
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Reject', emoji: true },
            style: 'danger',
            value: `reject:${agentTaskId}`,
            action_id: 'approval_reject',
          },
        ],
      },
    );

    const response = await this.request<SlackPostMessageResponse>({
      method: 'POST',
      path: '/api/chat.postMessage',
      body: {
        channel: channelId,
        text: `Approval required for task \`${agentTaskId}\`: ${summary}`,
        attachments: [
          {
            color: riskColor,
            blocks,
          },
        ],
      },
    });

    if (!response.data.ok || response.data.ts === undefined) {
      throw new Error(
        `Slack approval request failed: ${response.data.error ?? 'unknown error'}`,
      );
    }

    return response.data.ts;
  }
}
