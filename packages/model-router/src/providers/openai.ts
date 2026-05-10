/**
 * OpenAI GPT-5.5 provider
 *
 * Used for: code generation, multi-step reasoning.
 * Target: ~15% of requests.
 */

import OpenAI from 'openai';
import type { ModelRequest, ModelResponse, ProviderConfig } from '../router.js';

// Pricing as of 2025 (USD per 1M tokens)
const GPT_55_PRICING = {
  inputPerMToken: 5.0,
  outputPerMToken: 20.0,
  cachedInputPerMToken: 2.5,
} as const;

export interface OpenAIProviderConfig extends ProviderConfig {
  readonly apiKey: string;
  readonly organizationId?: string;
  readonly maxTokens?: number;
}

export class OpenAIProvider {
  private readonly client: OpenAI;
  private readonly config: OpenAIProviderConfig;

  constructor(config: OpenAIProviderConfig) {
    this.config = config;
    this.client = new OpenAI({
      apiKey: config.apiKey,
      organization: config.organizationId,
    });
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const startMs = Date.now();

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: request.systemPrompt },
      ...request.messages.map((msg) => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      })),
    ];

    const response = await this.client.chat.completions.create({
      model: 'gpt-5.5',
      messages,
      max_tokens: request.maxTokens ?? this.config.maxTokens ?? 8192,
      temperature: request.temperature ?? 0.2,
    });

    const usage = response.usage ?? { prompt_tokens: 0, completion_tokens: 0 };
    const inputTokens = usage.prompt_tokens;
    const outputTokens = usage.completion_tokens;
    const cachedTokens =
      'prompt_tokens_details' in usage &&
      typeof usage['prompt_tokens_details'] === 'object' &&
      usage['prompt_tokens_details'] !== null
        ? ((usage['prompt_tokens_details'] as { cached_tokens?: number }).cached_tokens ?? 0)
        : 0;

    const costUsd = this.calculateCost(inputTokens, outputTokens, cachedTokens);

    const choice = response.choices[0];
    const outputText = choice?.message.content ?? '';
    const stopReason = choice?.finish_reason ?? 'stop';

    return {
      text: outputText,
      model: 'gpt-5.5',
      provider: 'openai',
      inputTokens,
      outputTokens,
      cacheCreationTokens: 0,
      cacheReadTokens: cachedTokens,
      costUsd,
      latencyMs: Date.now() - startMs,
      stopReason,
    };
  }

  private calculateCost(
    inputTokens: number,
    outputTokens: number,
    cachedInputTokens: number,
  ): number {
    const billableInput = inputTokens - cachedInputTokens;
    const inputCost = (billableInput / 1_000_000) * GPT_55_PRICING.inputPerMToken;
    const cachedCost = (cachedInputTokens / 1_000_000) * GPT_55_PRICING.cachedInputPerMToken;
    const outputCost = (outputTokens / 1_000_000) * GPT_55_PRICING.outputPerMToken;
    return inputCost + cachedCost + outputCost;
  }
}
