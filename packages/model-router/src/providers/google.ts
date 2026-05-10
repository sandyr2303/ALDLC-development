/**
 * Google Gemini 3.1 Pro provider
 *
 * Used for: long-context tasks, large file operations (>50k tokens).
 * Target: ~20% of requests. Gemini's 1M-token context window is the key differentiator.
 */

import { GoogleGenerativeAI, type GenerativeModel } from '@google/generative-ai';
import type { ModelRequest, ModelResponse, ProviderConfig } from '../router.js';

// Pricing as of 2025 (USD per 1M tokens)
// Gemini 3.1 Pro pricing (estimated based on Gemini 1.5 Pro trajectory)
const GEMINI_31_PRO_PRICING = {
  inputPerMToken: 3.5,
  outputPerMToken: 10.5,
  // Under 128k context gets a discount
  shortInputPerMToken: 1.25,
  shortOutputPerMToken: 5.0,
  shortContextThreshold: 128_000,
} as const;

export interface GoogleProviderConfig extends ProviderConfig {
  readonly apiKey: string;
  readonly maxOutputTokens?: number;
}

export class GoogleProvider {
  private readonly genAI: GoogleGenerativeAI;
  private readonly model: GenerativeModel;
  private readonly config: GoogleProviderConfig;

  constructor(config: GoogleProviderConfig) {
    this.config = config;
    this.genAI = new GoogleGenerativeAI(config.apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-3.1-pro' });
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const startMs = Date.now();

    const fullPrompt = [
      request.systemPrompt,
      '',
      ...request.messages.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`),
    ].join('\n');

    const generationConfig = {
      maxOutputTokens: request.maxTokens ?? this.config.maxOutputTokens ?? 8192,
      temperature: request.temperature ?? 0.2,
    };

    const result = await this.model.generateContent({
      contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
      generationConfig,
    });

    const response = await result.response;
    const text = response.text();

    const usageMetadata = response.usageMetadata;
    const inputTokens = usageMetadata?.promptTokenCount ?? 0;
    const outputTokens = usageMetadata?.candidatesTokenCount ?? 0;
    const cachedTokens = usageMetadata?.cachedContentTokenCount ?? 0;

    const costUsd = this.calculateCost(inputTokens, outputTokens, cachedTokens);

    const finishReason = response.candidates?.[0]?.finishReason ?? 'STOP';

    return {
      text,
      model: 'gemini-3.1-pro',
      provider: 'google',
      inputTokens,
      outputTokens,
      cacheCreationTokens: 0,
      cacheReadTokens: cachedTokens,
      costUsd,
      latencyMs: Date.now() - startMs,
      stopReason: String(finishReason),
    };
  }

  private calculateCost(
    inputTokens: number,
    outputTokens: number,
    cachedTokens: number,
  ): number {
    const isShortContext = inputTokens <= GEMINI_31_PRO_PRICING.shortContextThreshold;

    const inputRate = isShortContext
      ? GEMINI_31_PRO_PRICING.shortInputPerMToken
      : GEMINI_31_PRO_PRICING.inputPerMToken;
    const outputRate = isShortContext
      ? GEMINI_31_PRO_PRICING.shortOutputPerMToken
      : GEMINI_31_PRO_PRICING.outputPerMToken;

    const billableInput = Math.max(0, inputTokens - cachedTokens);
    const inputCost = (billableInput / 1_000_000) * inputRate;
    const outputCost = (outputTokens / 1_000_000) * outputRate;

    return inputCost + outputCost;
  }
}
