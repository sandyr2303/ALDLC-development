/**
 * Notion MCP Connector
 *
 * Wraps the Notion API v1 for reading and writing PRDs, wikis,
 * meeting notes, and database pages.
 */

import { BaseConnector } from '../base-connector.js';
import type { ConnectorConfig } from '../types.js';

export interface NotionPage {
  readonly id: string;
  readonly title: string;
  readonly content: string;
  readonly url: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly parentId: string | null;
  readonly properties: Record<string, NotionPropertyValue>;
}

export interface NotionDatabase {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly properties: Record<string, { type: string; name: string }>;
}

export type NotionPropertyValue =
  | { type: 'title'; text: string }
  | { type: 'rich_text'; text: string }
  | { type: 'number'; number: number | null }
  | { type: 'select'; option: string | null }
  | { type: 'multi_select'; options: string[] }
  | { type: 'date'; start: string | null; end: string | null }
  | { type: 'checkbox'; checked: boolean }
  | { type: 'url'; url: string | null }
  | { type: 'email'; email: string | null }
  | { type: 'status'; status: string | null }
  | { type: 'unknown' };

export interface NotionSearchFilter {
  readonly query?: string;
  readonly filterType?: 'page' | 'database';
  readonly sort?: 'last_edited_time' | 'created_time';
  readonly limit?: number;
}

export interface NotionCreatePage {
  readonly parentId: string;
  readonly parentType: 'page' | 'database';
  readonly title: string;
  readonly content: string;
  readonly properties?: Record<string, unknown>;
}

export interface NotionUpdatePage {
  readonly title?: string;
  readonly content?: string;
  readonly properties?: Record<string, unknown>;
}

// Notion API response shapes
interface NotionRichText {
  type: string;
  plain_text?: string;
  text?: { content: string };
}

interface NotionApiProperty {
  type: string;
  title?: NotionRichText[];
  rich_text?: NotionRichText[];
  number?: number | null;
  select?: { name: string } | null;
  multi_select?: Array<{ name: string }>;
  date?: { start: string | null; end: string | null } | null;
  checkbox?: boolean;
  url?: string | null;
  email?: string | null;
  status?: { name: string } | null;
}

interface NotionApiPage {
  id: string;
  url: string;
  created_time: string;
  last_edited_time: string;
  parent:
    | { type: 'page_id'; page_id: string }
    | { type: 'database_id'; database_id: string }
    | { type: 'workspace'; workspace: boolean };
  properties: Record<string, NotionApiProperty>;
}

interface NotionBlock {
  type: string;
  paragraph?: { rich_text: NotionRichText[] };
  heading_1?: { rich_text: NotionRichText[] };
  heading_2?: { rich_text: NotionRichText[] };
  heading_3?: { rich_text: NotionRichText[] };
  bulleted_list_item?: { rich_text: NotionRichText[] };
  numbered_list_item?: { rich_text: NotionRichText[] };
  code?: { rich_text: NotionRichText[]; language?: string };
  quote?: { rich_text: NotionRichText[] };
  divider?: Record<string, never>;
}

interface NotionBlocksResponse {
  results: NotionBlock[];
  has_more: boolean;
  next_cursor: string | null;
}

interface NotionSearchResponse {
  results: NotionApiPage[];
  has_more: boolean;
  next_cursor: string | null;
}

function extractRichText(texts: NotionRichText[] | undefined): string {
  if (texts === undefined || texts.length === 0) return '';
  return texts.map((t) => t.plain_text ?? t.text?.content ?? '').join('');
}

function extractPageTitle(page: NotionApiPage): string {
  for (const prop of Object.values(page.properties)) {
    if (prop.type === 'title' && prop.title !== undefined) {
      return extractRichText(prop.title);
    }
  }
  return 'Untitled';
}

function extractPageParentId(page: NotionApiPage): string | null {
  if (page.parent.type === 'page_id') return page.parent.page_id;
  if (page.parent.type === 'database_id') return page.parent.database_id;
  return null;
}

function mapProperty(prop: NotionApiProperty): NotionPropertyValue {
  switch (prop.type) {
    case 'title':
      return { type: 'title', text: extractRichText(prop.title) };
    case 'rich_text':
      return { type: 'rich_text', text: extractRichText(prop.rich_text) };
    case 'number':
      return { type: 'number', number: prop.number ?? null };
    case 'select':
      return { type: 'select', option: prop.select?.name ?? null };
    case 'multi_select':
      return {
        type: 'multi_select',
        options: (prop.multi_select ?? []).map((o) => o.name),
      };
    case 'date':
      return {
        type: 'date',
        start: prop.date?.start ?? null,
        end: prop.date?.end ?? null,
      };
    case 'checkbox':
      return { type: 'checkbox', checked: prop.checkbox ?? false };
    case 'url':
      return { type: 'url', url: prop.url ?? null };
    case 'email':
      return { type: 'email', email: prop.email ?? null };
    case 'status':
      return { type: 'status', status: prop.status?.name ?? null };
    default:
      return { type: 'unknown' };
  }
}

function blocksToMarkdown(blocks: NotionBlock[]): string {
  const lines: string[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case 'heading_1':
        lines.push(`# ${extractRichText(block.heading_1?.rich_text)}`);
        break;
      case 'heading_2':
        lines.push(`## ${extractRichText(block.heading_2?.rich_text)}`);
        break;
      case 'heading_3':
        lines.push(`### ${extractRichText(block.heading_3?.rich_text)}`);
        break;
      case 'paragraph':
        lines.push(extractRichText(block.paragraph?.rich_text));
        break;
      case 'bulleted_list_item':
        lines.push(`- ${extractRichText(block.bulleted_list_item?.rich_text)}`);
        break;
      case 'numbered_list_item':
        lines.push(`1. ${extractRichText(block.numbered_list_item?.rich_text)}`);
        break;
      case 'code':
        lines.push(
          `\`\`\`${block.code?.language ?? ''}\n${extractRichText(block.code?.rich_text)}\n\`\`\``,
        );
        break;
      case 'quote':
        lines.push(`> ${extractRichText(block.quote?.rich_text)}`);
        break;
      case 'divider':
        lines.push('---');
        break;
      default:
        break;
    }
  }

  return lines.join('\n');
}

function markdownToBlocks(markdown: string): NotionBlock[] {
  const blocks: NotionBlock[] = [];
  const lines = markdown.split('\n');

  for (const line of lines) {
    if (line.startsWith('# ')) {
      blocks.push({
        type: 'heading_1',
        heading_1: { rich_text: [{ type: 'text', text: { content: line.slice(2) } }] },
      });
    } else if (line.startsWith('## ')) {
      blocks.push({
        type: 'heading_2',
        heading_2: { rich_text: [{ type: 'text', text: { content: line.slice(3) } }] },
      });
    } else if (line.startsWith('### ')) {
      blocks.push({
        type: 'heading_3',
        heading_3: { rich_text: [{ type: 'text', text: { content: line.slice(4) } }] },
      });
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      blocks.push({
        type: 'bulleted_list_item',
        bulleted_list_item: {
          rich_text: [{ type: 'text', text: { content: line.slice(2) } }],
        },
      });
    } else if (/^\d+\.\s/.test(line)) {
      blocks.push({
        type: 'numbered_list_item',
        numbered_list_item: {
          rich_text: [{ type: 'text', text: { content: line.replace(/^\d+\.\s/, '') } }],
        },
      });
    } else if (line === '---') {
      blocks.push({ type: 'divider', divider: {} });
    } else if (line.trim().length > 0) {
      blocks.push({
        type: 'paragraph',
        paragraph: { rich_text: [{ type: 'text', text: { content: line } }] },
      });
    }
  }

  return blocks;
}

export class NotionConnector extends BaseConnector {
  readonly name = 'notion';
  readonly version = '1.0.0';

  getCapabilities(): string[] {
    return [
      'get_page',
      'search_pages',
      'create_page',
      'update_page',
      'get_database',
      'query_database',
    ];
  }

  protected override buildAuthHeaders(config: ConnectorConfig): Record<string, string> {
    return {
      Authorization: `Bearer ${config.apiToken}`,
      'Notion-Version': '2022-06-28',
    };
  }

  protected override async validateConnection(): Promise<void> {
    await this.request<{ object: string }>({
      method: 'GET',
      path: '/v1/users/me',
    });
  }

  async getPage(pageId: string): Promise<NotionPage> {
    const pageResponse = await this.request<NotionApiPage>({
      method: 'GET',
      path: `/v1/pages/${pageId}`,
    });

    const content = await this.fetchAllBlocks(pageId);
    const page = pageResponse.data;

    const properties: Record<string, NotionPropertyValue> = {};
    for (const [key, prop] of Object.entries(page.properties)) {
      properties[key] = mapProperty(prop);
    }

    return {
      id: page.id,
      title: extractPageTitle(page),
      content,
      url: page.url,
      createdAt: page.created_time,
      updatedAt: page.last_edited_time,
      parentId: extractPageParentId(page),
      properties,
    };
  }

  private async fetchAllBlocks(pageId: string): Promise<string> {
    const allBlocks: NotionBlock[] = [];
    let cursor: string | null = null;

    do {
      const response = await this.request<NotionBlocksResponse>({
        method: 'GET',
        path: `/v1/blocks/${pageId}/children`,
        params: { page_size: 100, ...(cursor !== null ? { start_cursor: cursor } : {}) },
      });

      allBlocks.push(...response.data.results);
      cursor = response.data.has_more ? response.data.next_cursor : null;
    } while (cursor !== null);

    return blocksToMarkdown(allBlocks);
  }

  async searchPages(filter: NotionSearchFilter = {}): Promise<NotionPage[]> {
    const body: Record<string, unknown> = {
      page_size: filter.limit ?? 20,
      sort: {
        direction: 'descending',
        timestamp: filter.sort ?? 'last_edited_time',
      },
    };

    if (filter.query !== undefined && filter.query.trim().length > 0) {
      body['query'] = filter.query;
    }

    if (filter.filterType !== undefined) {
      body['filter'] = { property: 'object', value: filter.filterType };
    }

    const response = await this.request<NotionSearchResponse>({
      method: 'POST',
      path: '/v1/search',
      body,
    });

    const pages = await Promise.all(
      response.data.results
        .filter((r) => r !== null)
        .map(async (result) => {
          const content = await this.fetchAllBlocks(result.id).catch(() => '');
          const properties: Record<string, NotionPropertyValue> = {};
          for (const [key, prop] of Object.entries(result.properties)) {
            properties[key] = mapProperty(prop);
          }
          return {
            id: result.id,
            title: extractPageTitle(result),
            content,
            url: result.url,
            createdAt: result.created_time,
            updatedAt: result.last_edited_time,
            parentId: extractPageParentId(result),
            properties,
          } satisfies NotionPage;
        }),
    );

    return pages;
  }

  async createPage(data: NotionCreatePage): Promise<NotionPage> {
    const parent =
      data.parentType === 'database'
        ? { database_id: data.parentId }
        : { page_id: data.parentId };

    const children = markdownToBlocks(data.content);

    const response = await this.request<NotionApiPage>({
      method: 'POST',
      path: '/v1/pages',
      body: {
        parent,
        properties: {
          title: {
            title: [{ text: { content: data.title } }],
          },
          ...(data.properties ?? {}),
        },
        children,
      },
    });

    return this.getPage(response.data.id);
  }

  async updatePage(pageId: string, data: NotionUpdatePage): Promise<NotionPage> {
    if (data.title !== undefined || data.properties !== undefined) {
      await this.request<NotionApiPage>({
        method: 'PATCH',
        path: `/v1/pages/${pageId}`,
        body: {
          properties: {
            ...(data.title !== undefined
              ? { title: { title: [{ text: { content: data.title } }] } }
              : {}),
            ...(data.properties ?? {}),
          },
        },
      });
    }

    if (data.content !== undefined) {
      // Clear existing blocks then append new ones
      const existingBlocks = await this.request<NotionBlocksResponse>({
        method: 'GET',
        path: `/v1/blocks/${pageId}/children`,
        params: { page_size: 100 },
      });

      await Promise.all(
        existingBlocks.data.results.map((block) => {
          const blockWithId = block as NotionBlock & { id?: string };
          if (blockWithId.id === undefined) return Promise.resolve();
          return this.request<void>({
            method: 'DELETE',
            path: `/v1/blocks/${blockWithId.id}`,
          }).catch(() => {/* Ignore individual block delete failures */});
        }),
      );

      const newBlocks = markdownToBlocks(data.content);
      await this.request<void>({
        method: 'PATCH',
        path: `/v1/blocks/${pageId}/children`,
        body: { children: newBlocks },
      });
    }

    return this.getPage(pageId);
  }

  async getPRD(pageId: string): Promise<NotionPage> {
    return this.getPage(pageId);
  }

  async getMeetingNotes(databaseId: string, since: string): Promise<NotionPage[]> {
    const response = await this.request<{ results: NotionApiPage[] }>({
      method: 'POST',
      path: `/v1/databases/${databaseId}/query`,
      body: {
        filter: {
          property: 'Date',
          date: { on_or_after: since },
        },
        sorts: [{ property: 'Date', direction: 'descending' }],
        page_size: 50,
      },
    });

    return Promise.all(
      response.data.results.map(async (page) => {
        const content = await this.fetchAllBlocks(page.id).catch(() => '');
        const properties: Record<string, NotionPropertyValue> = {};
        for (const [key, prop] of Object.entries(page.properties)) {
          properties[key] = mapProperty(prop);
        }
        return {
          id: page.id,
          title: extractPageTitle(page),
          content,
          url: page.url,
          createdAt: page.created_time,
          updatedAt: page.last_edited_time,
          parentId: extractPageParentId(page),
          properties,
        } satisfies NotionPage;
      }),
    );
  }
}
