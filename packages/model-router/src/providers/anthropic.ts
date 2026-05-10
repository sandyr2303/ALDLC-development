/**
 * Anthropic Claude Opus 4.7 provider
 *
 * Used for: architecture decisions, root cause analysis, security reasoning.
 * Target: ~15% of requests by volume, highest per-token cost.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { ModelResponse, ModelRequest, ProviderConfig } from '../router.js';

// Pricing as of 2025 (USD per 1M tokens)
const CLAUDE_OPUS_47_PRICING = {
  inputPerMToken: 15.0,
  outputPerMToken: 75.0,
  cacheWritePerMToken: 18.75,
  cacheReadPerMToken: 1.5,
} as const;

export interface AnthropicProviderConfig extends ProviderConfig {
  readonly apiKey: string;
  readonly maxTokens?: number;
  readonly enablePromptCaching?: boolean;
}

export class AnthropicProvider {
  private readonly client: Anthropic;
  private readonly config: AnthropicProviderConfig;

  constructor(config: AnthropicProviderConfig) {
    this.config = config;
    this.client = new Anthropic({ apiKey: config.apiKey });
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const startMs = Date.now();

    const systemContent: Anthropic.Messages.TextBlockParam[] = [
      {
        type: 'text',
        text: request.systemPrompt,
        ...(this.config.enablePromptCaching !== false && {
          cache_control: { type: 'ephemeral' },
        }),
      },
    ];

    const messages: Anthropic.Messages.MessageParam[] = request.messages.map(
      (msg) => ({
        role: msg.role,
        content: msg.content,
      }),
    );

    const response = await this.client.messages.create({
      model: 'claude-opus-4-7',
      max_tokens: request.maxTokens ?? this.config.maxTokens ?? 8192,
      system: systemContent,
      messages,
      ...(request.temperature !== undefined && {
        temperature: request.temperature,
      }),
    });

    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    const cacheCreation =
      'cache_creation_input_tokens' in response.usage
        ? (response.usage as { cache_creation_input_tokens: number })
            .cache_creation_input_tokens
        : 0;
    const cacheRead =
      'cache_read_input_tokens' in response.usage
        ? (response.usage as { cache_read_input_tokens: number })
            .cache_read_input_tokens
        : 0;

    const costUsd = this.calculateCost(inputTokens, outputTokens, cacheCreation, cacheRead);

    const textContent = response.content.find((c) => c.type === 'text');
    const outputText = textContent?.type === 'text' ? textContent.text : '';

    return {
      text: outputText,
      model: 'claude-opus-4-7',
      provider: 'anthropic',
      inputTokens,
      outputTokens,
      cacheCreationTokens: cacheCreation,
      cacheReadTokens: cacheRead,
      costUsd,
      latencyMs: Date.now() - startMs,
      stopReason: response.stop_reason ?? 'end_turn',
    };
  }

  private calculateCost(
    inputTokens: number,
    outputTokens: number,
    cacheCreation: number,
    cacheRead: number,
  ): number {
    const inputCost = (inputTokens / 1_000_000) * CLAUDE_OPUS_47_PRICING.inputPerMToken;
    const outputCost = (outputTokens / 1_000_000) * CLAUDE_OPUS_47_PRICING.outputPerMToken;
    const cacheWriteCost = (cacheCreation / 1_000_000) * CLAUDE_OPUS_47_PRICING.cacheWritePerMToken;
    const cacheReadCost = (cacheRead / 1_000_000) * CLAUDE_OPUS_47_PRICING.cacheReadPerMToken;
    return inputCost + outputCost + cacheWriteCost + cacheReadCost;
  }
}
