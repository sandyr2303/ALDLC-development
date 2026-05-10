/**
 * Open-weight model provider — Qwen 3.5 / DeepSeek V4
 *
 * Used for: test generation, documentation, formatting, bulk operations.
 * Target: ~50% of requests. Lowest cost tier; drives gross margin to 60-70%.
 *
 * These models are served via an OpenAI-compatible API endpoint
 * (e.g., Together AI, Fireworks AI, or self-hosted vLLM).
 */

import type { ModelRequest, ModelResponse, ProviderConfig } from '../router.js';

// Cost estimates for open-weight models via API (USD per 1M tokens)
const OPEN_WEIGHT_PRICING: Record<string, { inputPerMToken: number; outputPerMToken: number }> = {
  'qwen-3.5': { inputPerMToken: 0.18, outputPerMToken: 0.18 },
  'deepseek-v4': { inputPerMToken: 0.27, outputPerMToken: 1.1 },
  'qwen-3.5-instruct': { inputPerMToken: 0.18, outputPerMToken: 0.18 },
  'deepseek-coder-v4': { inputPerMToken: 0.27, outputPerMToken: 1.1 },
};

export type OpenWeightModel = 'qwen-3.5' | 'deepseek-v4';

export interface OpenWeightProviderConfig extends ProviderConfig {
  readonly apiKey: string;
  readonly baseUrl: string; // OpenAI-compatible endpoint URL
  readonly preferredModel?: OpenWeightModel;
  readonly maxTokens?: number;
}

interface OpenAICompatibleResponse {
  choices: Array<{
    message: { content: string | null };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
  };
  model: string;
}

export class OpenWeightProvider {
  private readonly config: OpenWeightProviderConfig;

  constructor(config: OpenWeightProviderConfig) {
    this.config = config;
  }

  async complete(request: ModelRequest, preferModel?: OpenWeightModel): Promise<ModelResponse> {
    const startMs = Date.now();
    const modelId = preferModel ?? this.config.preferredModel ?? 'qwen-3.5';

    const messages = [
      { role: 'system', content: request.systemPrompt },
      ...request.messages.map((m) => ({ role: m.role, content: m.content })),
    ];

    const body = JSON.stringify({
      model: modelId,
      messages,
      max_tokens: request.maxTokens ?? this.config.maxTokens ?? 4096,
      temperature: request.temperature ?? 0.1,
      stream: false,
    });

    const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(
        `Open-weight provider error ${response.status}: ${errorBody}`,
      );
    }

    const data = await response.json() as OpenAICompatibleResponse;

    const choice = data.choices[0];
    const outputText = choice?.message.content ?? '';
    const inputTokens = data.usage.prompt_tokens;
    const outputTokens = data.usage.completion_tokens;
    const usedModel = data.model ?? modelId;

    const pricing = OPEN_WEIGHT_PRICING[usedModel] ?? OPEN_WEIGHT_PRICING['qwen-3.5']!;
    const costUsd =
      (inputTokens / 1_000_000) * pricing.inputPerMToken +
      (outputTokens / 1_000_000) * pricing.outputPerMToken;

    return {
      text: outputText,
      model: usedModel,
      provider: 'open-weight',
      inputTokens,
      outputTokens,
      cacheCreationTokens: 0,
      cacheReadTokens: 0,
      costUsd,
      latencyMs: Date.now() - startMs,
      stopReason: choice?.finish_reason ?? 'stop',
    };
  }

  /**
   * Selects the optimal open-weight model for the task.
   * DeepSeek V4 is preferred for code-heavy tasks; Qwen 3.5 for prose.
   */
  selectModel(taskType: string): OpenWeightModel {
    const codeHeavyTasks = ['test_generation', 'code_formatting', 'bulk_ops'];
    return codeHeavyTasks.includes(taskType) ? 'deepseek-v4' : 'qwen-3.5';
  }
}
