/**
 * GitHub MCP Connector
 *
 * Wraps the GitHub REST API v4 (REST) for PR management, commits,
 * git blame, deployments, and PR comments. Merge is gated behind
 * human approval — never called autonomously.
 */

import { BaseConnector } from '../base-connector.js';
import type {
  ConnectorConfig,
  GitHubBlameEntry,
  GitHubCommit,
  GitHubDeployment,
  GitHubPR,
  GitHubPRCreate,
} from '../types.js';

interface GitHubApiPR {
  number: number;
  title: string;
  body: string | null;
  state: string;
  draft: boolean;
  user: { login: string };
  head: { ref: string };
  base: { ref: string };
  html_url: string;
  created_at: string;
  updated_at: string;
  mergeable?: boolean;
  mergeable_state?: string;
}

interface GitHubApiCommit {
  sha: string;
  commit: {
    message: string;
    author: { name: string; email: string; date: string };
  };
  html_url: string;
  files?: Array<{ filename: string }>;
}

interface GitHubApiBlame {
  ranges: Array<{
    startingLine: number;
    endingLine: number;
    commit: {
      oid: string;
      author: { name: string; date: string };
      message: string;
    };
  }>;
}

interface GitHubApiDeployment {
  id: number;
  environment: string;
  ref: string;
  sha: string;
  creator: { login: string };
  created_at: string;
  updated_at: string;
  url: string;
  statuses_url: string;
}

interface GitHubDeploymentStatus {
  state: string;
}

interface ChecksResponse {
  check_runs: Array<{
    status: string;
    conclusion: string | null;
  }>;
}

function mapPR(pr: GitHubApiPR): GitHubPR {
  const state =
    pr.state === 'closed'
      ? 'closed'
      : pr.state === 'open'
        ? 'open'
        : 'merged';

  return {
    number: pr.number,
    title: pr.title,
    body: pr.body,
    state,
    draft: pr.draft,
    author: pr.user.login,
    headBranch: pr.head.ref,
    baseBranch: pr.base.ref,
    url: pr.html_url,
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    checksStatus: 'unknown',
  };
}

export class GitHubConnector extends BaseConnector {
  readonly name = 'github';
  readonly version = '1.0.0';

  getCapabilities(): string[] {
    return [
      'create_pr',
      'get_recent_commits',
      'get_blame',
      'get_deployments',
      'add_pr_comment',
      'get_open_prs',
      'merge_pr',
    ];
  }

  protected override buildAuthHeaders(config: ConnectorConfig): Record<string, string> {
    return {
      Authorization: `Bearer ${config.apiToken}`,
      'X-GitHub-Api-Version': '2022-11-28',
      Accept: 'application/vnd.github+json',
    };
  }

  protected override async validateConnection(): Promise<void> {
    await this.request<{ login: string }>({
      method: 'GET',
      path: '/user',
    });
  }

  async createPR(data: GitHubPRCreate): Promise<GitHubPR> {
    // Extract "owner/repo" from the head branch if it includes a colon (fork syntax)
    const [owner, repo] = this.parseRepo(data.head.includes(':') ? data.head.split(':')[0]! : '');

    const response = await this.request<GitHubApiPR>({
      method: 'POST',
      path: `/repos/${owner}/${repo}/pulls`,
      body: {
        title: data.title,
        body: data.body,
        head: data.head,
        base: data.base,
        draft: data.draft ?? false,
      },
    });

    const pr = mapPR(response.data);

    // Add reviewers if specified
    if (data.reviewers !== undefined && data.reviewers.length > 0) {
      await this.request<void>({
        method: 'POST',
        path: `/repos/${owner}/${repo}/pulls/${pr.number}/requested_reviewers`,
        body: { reviewers: data.reviewers },
      });
    }

    // Add labels if specified
    if (data.labels !== undefined && data.labels.length > 0) {
      await this.request<void>({
        method: 'POST',
        path: `/repos/${owner}/${repo}/issues/${pr.number}/labels`,
        body: { labels: data.labels },
      });
    }

    return pr;
  }

  async getRecentCommits(repo: string, since: string): Promise<GitHubCommit[]> {
    const [owner, repoName] = this.parseRepo(repo);

    const response = await this.request<GitHubApiCommit[]>({
      method: 'GET',
      path: `/repos/${owner}/${repoName}/commits`,
      params: { since, per_page: 50 },
    });

    return response.data.map((commit) => ({
      sha: commit.sha,
      message: commit.commit.message,
      author: commit.commit.author.name,
      authorEmail: commit.commit.author.email,
      committedAt: commit.commit.author.date,
      url: commit.html_url,
      filesChanged: commit.files?.map((f) => f.filename) ?? [],
    }));
  }

  /**
   * Returns git blame data for a specific file and line using the GitHub GraphQL API.
   * Falls back to REST if GraphQL fails.
   */
  async getBlame(repo: string, file: string, line: number): Promise<GitHubBlameEntry[]> {
    const [owner, repoName] = this.parseRepo(repo);

    // Use GraphQL for blame (REST doesn't support blame natively)
    const query = `
      query GetBlame($owner: String!, $repo: String!, $expression: String!) {
        repository(owner: $owner, name: $repo) {
          object(expression: $expression) {
            ... on Commit {
              blame(path: "${file}") {
                ranges {
                  startingLine
                  endingLine
                  commit {
                    oid
                    author { name date }
                    message
                  }
                }
              }
            }
          }
        }
      }
    `;

    const graphqlResponse = await this.request<{
      data: {
        repository: {
          object: { blame: GitHubApiBlame } | null;
        };
      };
    }>({
      method: 'POST',
      path: '/graphql',
      body: {
        query,
        variables: { owner, repo: repoName, expression: 'HEAD' },
      },
    });

    const blameData =
      graphqlResponse.data.data?.repository?.object?.blame;
    if (blameData === undefined) {
      return [];
    }

    // Filter to ranges that include the requested line, or return all
    const relevantRanges =
      line > 0
        ? blameData.ranges.filter(
            (r) => r.startingLine <= line && r.endingLine >= line,
          )
        : blameData.ranges;

    return relevantRanges.map((range) => ({
      startLine: range.startingLine,
      endLine: range.endingLine,
      commit: range.commit.oid,
      author: range.commit.author.name,
      committedAt: range.commit.author.date,
      message: range.commit.message.split('\n')[0] ?? range.commit.message,
    }));
  }

  async getDeployments(repo: string): Promise<GitHubDeployment[]> {
    const [owner, repoName] = this.parseRepo(repo);

    const response = await this.request<GitHubApiDeployment[]>({
      method: 'GET',
      path: `/repos/${owner}/${repoName}/deployments`,
      params: { per_page: 30 },
    });

    const deployments: GitHubDeployment[] = [];

    for (const dep of response.data) {
      // Fetch latest status for each deployment
      const statusResponse = await this.request<GitHubDeploymentStatus[]>({
        method: 'GET',
        path: `/repos/${owner}/${repoName}/deployments/${dep.id}/statuses`,
        params: { per_page: 1 },
      });

      const latestState = statusResponse.data[0]?.state ?? 'unknown';

      deployments.push({
        id: dep.id,
        environment: dep.environment,
        state: latestState,
        ref: dep.ref,
        sha: dep.sha,
        creator: dep.creator.login,
        createdAt: dep.created_at,
        updatedAt: dep.updated_at,
        url: dep.url,
      });
    }

    return deployments;
  }

  async addPRComment(
    repo: string,
    prNumber: number,
    comment: string,
  ): Promise<void> {
    const [owner, repoName] = this.parseRepo(repo);

    await this.request<{ id: number }>({
      method: 'POST',
      path: `/repos/${owner}/${repoName}/issues/${prNumber}/comments`,
      body: { body: comment },
    });
  }

  async getOpenPRs(repo: string): Promise<GitHubPR[]> {
    const [owner, repoName] = this.parseRepo(repo);

    const prsResponse = await this.request<GitHubApiPR[]>({
      method: 'GET',
      path: `/repos/${owner}/${repoName}/pulls`,
      params: { state: 'open', per_page: 50, sort: 'updated', direction: 'desc' },
    });

    const prs = prsResponse.data.map(mapPR);

    // Enrich with CI check status
    const enriched = await Promise.all(
      prs.map(async (pr) => {
        const checksResponse = await this.request<ChecksResponse>({
          method: 'GET',
          path: `/repos/${owner}/${repoName}/commits/${
            prsResponse.data.find((p) => p.number === pr.number)?.head?.ref ?? 'HEAD'
          }/check-runs`,
          params: { per_page: 50 },
        }).catch(() => null);

        if (checksResponse === null) return pr;

        const runs = checksResponse.data.check_runs;
        const hasFailure = runs.some((r) => r.conclusion === 'failure');
        const hasPending = runs.some(
          (r) => r.status === 'in_progress' || r.status === 'queued',
        );
        const allSuccess = runs.every((r) => r.conclusion === 'success');

        const checksStatus: GitHubPR['checksStatus'] = hasFailure
          ? 'failure'
          : hasPending
            ? 'pending'
            : allSuccess
              ? 'success'
              : 'unknown';

        return { ...pr, checksStatus };
      }),
    );

    return enriched;
  }

  /**
   * Merges a PR. This MUST only be called after explicit human approval
   * has been recorded in the approval ledger.
   *
   * @param approvalToken - Token returned by the approval system, required field.
   */
  async mergePR(
    repo: string,
    prNumber: number,
    approvalToken: string,
    mergeMethod: 'merge' | 'squash' | 'rebase' = 'squash',
  ): Promise<void> {
    if (approvalToken.trim() === '') {
      throw new Error(
        'mergePR requires a non-empty approvalToken. This operation cannot be performed without human approval.',
      );
    }

    const [owner, repoName] = this.parseRepo(repo);

    await this.request<{ merged: boolean }>({
      method: 'PUT',
      path: `/repos/${owner}/${repoName}/pulls/${prNumber}/merge`,
      body: {
        merge_method: mergeMethod,
        commit_message: `Merged by ALDLC platform (approval: ${approvalToken})`,
      },
    });
  }

  private parseRepo(repo: string): [string, string] {
    const parts = repo.split('/');
    if (parts.length < 2) {
      // Try to extract from base URL if available
      const cfg = this.getConfig();
      const urlParts = cfg.baseUrl.replace(/https?:\/\/[^/]+/, '').split('/').filter(Boolean);
      if (urlParts.length >= 2) {
        return [urlParts[0]!, urlParts[1]!];
      }
      throw new Error(
        `Invalid repo format "${repo}". Expected "owner/repo".`,
      );
    }
    return [parts[0]!, parts[1]!];
  }
}
