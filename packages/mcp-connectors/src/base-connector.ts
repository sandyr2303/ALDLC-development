/**
 * Abstract base MCP connector class.
 * All connectors extend this to get HTTP client, retry logic, rate limiting,
 * and a consistent lifecycle (connect / disconnect / health-check).
 */

import type {
  ConnectorConfig,
  MCPConnector,
  RequestOptions,
  ApiResponse,
} from './types.js';

export interface RateLimiter {
  throttle(): Promise<void>;
}

class TokenBucketRateLimiter implements RateLimiter {
  private tokens: number;
  private readonly maxTokens: number;
  private readonly refillRateMs: number;
  private lastRefill: number;

  constructor(rpm: number) {
    this.maxTokens = rpm;
    this.tokens = rpm;
    this.refillRateMs = 60_000 / rpm;
    this.lastRefill = Date.now();
  }

  async throttle(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastRefill;
    const newTokens = Math.floor(elapsed / this.refillRateMs);
    if (newTokens > 0) {
      this.tokens = Math.min(this.maxTokens, this.tokens + newTokens);
      this.lastRefill = now;
    }

    if (this.tokens > 0) {
      this.tokens -= 1;
      return;
    }

    // Wait until next token is available
    const waitMs = this.refillRateMs - (Date.now() - this.lastRefill);
    await new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, waitMs)));
    return this.throttle();
  }
}

export class ConnectorRequestError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly retryable: boolean,
    public readonly responseBody: string,
  ) {
    super(message);
    this.name = 'ConnectorRequestError';
  }
}

export abstract class BaseConnector implements MCPConnector {
  abstract readonly name: string;
  abstract readonly version: string;

  protected config: ConnectorConfig | null = null;
  protected connected = false;
  private rateLimiter: RateLimiter | null = null;

  abstract getCapabilities(): string[];

  async connect(config: ConnectorConfig): Promise<void> {
    this.config = config;
    this.rateLimiter = new TokenBucketRateLimiter(config.rateLimitRpm ?? 300);
    await this.validateConnection();
    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.config = null;
    this.rateLimiter = null;
  }

  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Subclasses may override this to call a health-check endpoint on connect.
   */
  protected async validateConnection(): Promise<void> {
    // Default: no-op — subclasses override when a specific endpoint validates auth.
  }

  protected getConfig(): ConnectorConfig {
    if (this.config === null) {
      throw new Error(`${this.name}: connector not connected. Call connect() first.`);
    }
    return this.config;
  }

  protected async request<T>(options: RequestOptions): Promise<ApiResponse<T>> {
    if (this.rateLimiter !== null) {
      await this.rateLimiter.throttle();
    }

    const cfg = this.getConfig();
    const maxAttempts = cfg.retryAttempts ?? 3;
    const timeoutMs = cfg.timeout ?? 30_000;

    let lastError: ConnectorRequestError | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const url = this.buildUrl(cfg.baseUrl, options.path, options.params);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...this.buildAuthHeaders(cfg),
          ...(options.headers ?? {}),
        };

        const response = await fetch(url, {
          method: options.method,
          headers,
          body:
            options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: controller.signal,
        });

        clearTimeout(timer);

        const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');
        const rateLimitReset = response.headers.get('X-RateLimit-Reset');

        if (!response.ok) {
          const body = await response.text();
          const retryable =
            response.status === 429 ||
            response.status === 503 ||
            response.status === 502 ||
            response.status === 504;

          lastError = new ConnectorRequestError(
            `${this.name} API error ${response.status}: ${body}`,
            response.status,
            retryable,
            body,
          );

          if (!retryable) {
            throw lastError;
          }

          // Exponential backoff for retryable errors
          const backoffMs = Math.min(1000 * 2 ** (attempt - 1), 16_000);
          const retryAfter = response.headers.get('Retry-After');
          const waitMs = retryAfter !== null ? parseInt(retryAfter, 10) * 1000 : backoffMs;
          await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
          continue;
        }

        const data = (await response.json()) as T;

        return {
          data,
          status: response.status,
          rateLimitRemaining:
            rateLimitRemaining !== null ? parseInt(rateLimitRemaining, 10) : undefined,
          rateLimitReset:
            rateLimitReset !== null ? parseInt(rateLimitReset, 10) : undefined,
        };
      } catch (err) {
        if (err instanceof ConnectorRequestError) throw err;
        if (attempt === maxAttempts) {
          throw new Error(
            `${this.name}: request failed after ${maxAttempts} attempts: ${String(err)}`,
          );
        }
        const backoffMs = Math.min(500 * 2 ** (attempt - 1), 8_000);
        await new Promise<void>((resolve) => setTimeout(resolve, backoffMs));
      }
    }

    throw lastError ?? new Error(`${this.name}: exhausted retry attempts`);
  }

  /**
   * Build authentication headers. Subclasses override for non-Bearer auth.
   */
  protected buildAuthHeaders(config: ConnectorConfig): Record<string, string> {
    return { Authorization: `Bearer ${config.apiToken}` };
  }

  private buildUrl(
    baseUrl: string,
    path: string,
    params?: Record<string, string | number | boolean | undefined>,
  ): string {
    const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    const fullPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${base}${fullPath}`);

    if (params !== undefined) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    return url.toString();
  }
}
