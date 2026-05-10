/**
 * ModelRouter
 *
 * Routes AI tasks to the correct model based on task type, context length,
 * and cost targets. Maintains a routing table with per-model allocation targets.
 *
 * Routing Table:
 * ┌─────────────────────────────────────────────────────┬─────────────────┬──────────┐
 * │ Task Type                                           │ Model           │ Target % │
 * ├─────────────────────────────────────────────────────┼─────────────────┼──────────┤
 * │ architecture, root_cause_analysis, security_reason  │ claude-opus-4-7 │    ~15%  │
 * │ code_generation, multi_step_reasoning               │ gpt-5.5         │    ~15%  │
 * │ long_context, large_file_ops                        │ gemini-3.1-pro  │    ~20%  │
 * │ test_generation, docs, formatting, bulk_ops         │ qwen-3.5 /      │    ~50%  │
 * │                                                     │ deepseek-v4     │          │
 * └─────────────────────────────────────────────────────┴─────────────────┴──────────┘
 */

import { v4 as uuidv4 } from 'uuid';
import { AnthropicProvider } from './providers/anthropic.js';
import { OpenAIProvider } from './providers/openai.js';
import { GoogleProvider } from './providers/google.js';
import { OpenWeightProvider } from './providers/open-weight.js';
import { CostTracker } from './cost-tracker.js';

export type TaskType =
  | 'architecture'
  | 'root_cause_analysis'
  | 'security_reasoning'
  | 'code_generation'
  | 'multi_step_reasoning'
  | 'long_context'
  | 'large_file_ops'
  | 'test_generation'
  | 'documentation'
  | 'formatting'
  | 'bulk_ops';

export type ModelName =
  | 'claude-opus-4-7'
  | 'gpt-5.5'
  | 'gemini-3.1-pro'
  | 'qwen-3.5'
  | 'deepseek-v4';

export type ProviderName = 'anthropic' | 'openai' | 'google' | 'open-weight';

export interface ProviderConfig {
  readonly timeout?: number;
}

export interface Message {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

export interface ModelRequest {
  readonly systemPrompt: string;
  readonly messages: Message[];
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly taskType: TaskType;
  readonly taskId?: string;
  readonly projectId?: string;
  readonly agentId?: string;
  readonly estimatedInputTokens?: number;
}

export interface ModelResponse {
  readonly text: string;
  readonly model: string;
  readonly provider: ProviderName;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheCreationTokens: number;
  readonly cacheReadTokens: number;
  readonly costUsd: number;
  readonly latencyMs: number;
  readonly stopReason: string;
}

export interface RouterResponse extends ModelResponse {
  readonly taskId: string;
  readonly taskType: TaskType;
  readonly routingReason: string;
}

export interface RouterConfig {
  readonly anthropicApiKey: string;
  readonly openaiApiKey: string;
  readonly googleApiKey: string;
  readonly openWeightApiKey: string;
  readonly openWeightBaseUrl: string;
  readonly anthropicMaxTokens?: number;
  readonly openaiMaxTokens?: number;
  readonly googleMaxTokens?: number;
  readonly openWeightMaxTokens?: number;
  readonly enablePromptCaching?: boolean;
  // Long-context threshold in tokens. Tasks above this go to Gemini.
  readonly longContextThreshold?: number;
  // Cost tracker config
  readonly costTracker?: CostTracker;
}

// Routing rules: task types to model/provider
interface RoutingRule {
  readonly model: ModelName;
  readonly provider: ProviderName;
  readonly reason: string;
}

const ROUTING_TABLE: Record<TaskType, RoutingRule> = {
  architecture: {
    model: 'claude-opus-4-7',
    provider: 'anthropic',
    reason: 'Architecture reasoning requires deep context understanding and nuanced judgment',
  },
  root_cause_analysis: {
    model: 'claude-opus-4-7',
    provider: 'anthropic',
    reason: 'RCA requires multi-hop reasoning across logs, traces, and code',
  },
  security_reasoning: {
    model: 'claude-opus-4-7',
    provider: 'anthropic',
    reason: 'Security analysis requires careful reasoning about threat models and CVEs',
  },
  code_generation: {
    model: 'gpt-5.5',
    provider: 'openai',
    reason: 'GPT-5.5 excels at code synthesis with high accuracy',
  },
  multi_step_reasoning: {
    model: 'gpt-5.5',
    provider: 'openai',
    reason: 'GPT-5.5 performs well on complex multi-step reasoning chains',
  },
  long_context: {
    model: 'gemini-3.1-pro',
    provider: 'google',
    reason: 'Gemini 3.1 Pro supports up to 1M token context — ideal for large codebases',
  },
  large_file_ops: {
    model: 'gemini-3.1-pro',
    provider: 'google',
    reason: 'Large file operations require maximum context window',
  },
  test_generation: {
    model: 'qwen-3.5',
    provider: 'open-weight',
    reason: 'Test generation is pattern-driven; open-weight models are cost-effective',
  },
  documentation: {
    model: 'qwen-3.5',
    provider: 'open-weight',
    reason: 'Documentation writing is straightforward; open-weight models reduce cost',
  },
  formatting: {
    model: 'qwen-3.5',
    provider: 'open-weight',
    reason: 'Code formatting is mechanical; use cheapest capable model',
  },
  bulk_ops: {
    model: 'deepseek-v4',
    provider: 'open-weight',
    reason: 'Bulk operations benefit from DeepSeek\'s efficient token processing',
  },
};

// Token threshold above which we automatically route to Gemini
const DEFAULT_LONG_CONTEXT_THRESHOLD = 50_000;

export class ModelRouter {
  private readonly anthropic: AnthropicProvider;
  private readonly openai: OpenAIProvider;
  private readonly google: GoogleProvider;
  private readonly openWeight: OpenWeightProvider;
  private readonly costTracker: CostTracker;
  private readonly config: RouterConfig;

  constructor(config: RouterConfig) {
    this.config = config;
    this.costTracker = config.costTracker ?? new CostTracker();

    this.anthropic = new AnthropicProvider({
      apiKey: config.anthropicApiKey,
      maxTokens: config.anthropicMaxTokens,
      enablePromptCaching: config.enablePromptCaching ?? true,
    });

    this.openai = new OpenAIProvider({
      apiKey: config.openaiApiKey,
      maxTokens: config.openaiMaxTokens,
    });

    this.google = new GoogleProvider({
      apiKey: config.googleApiKey,
      maxOutputTokens: config.googleMaxTokens,
    });

    this.openWeight = new OpenWeightProvider({
      apiKey: config.openWeightApiKey,
      baseUrl: config.openWeightBaseUrl,
      maxTokens: config.openWeightMaxTokens,
    });
  }

  /**
   * Route a task to the appropriate model and return the response.
   * Automatically overrides the route if the estimated context exceeds
   * the long-context threshold.
   */
  async route(request: ModelRequest): Promise<RouterResponse> {
    const taskId = request.taskId ?? uuidv4();
    const rule = this.selectRoute(request);
    const modelResponse = await this.callProvider(rule.provider, request, rule.model);

    await this.costTracker.record({
      taskId,
      taskType: request.taskType,
      projectId: request.projectId,
      agentId: request.agentId,
      model: modelResponse.model,
      provider: modelResponse.provider,
      inputTokens: modelResponse.inputTokens,
      outputTokens: modelResponse.outputTokens,
      cacheCreationTokens: modelResponse.cacheCreationTokens,
      cacheReadTokens: modelResponse.cacheReadTokens,
      costUsd: modelResponse.costUsd,
      latencyMs: modelResponse.latencyMs,
      timestamp: new Date().toISOString(),
    });

    return {
      ...modelResponse,
      taskId,
      taskType: request.taskType,
      routingReason: rule.reason,
    };
  }

  private selectRoute(request: ModelRequest): RoutingRule {
    const longContextThreshold =
      this.config.longContextThreshold ?? DEFAULT_LONG_CONTEXT_THRESHOLD;

    // Auto-route to Gemini if estimated input tokens exceed threshold
    if (
      request.estimatedInputTokens !== undefined &&
      request.estimatedInputTokens > longContextThreshold &&
      request.taskType !== 'architecture' &&
      request.taskType !== 'root_cause_analysis' &&
      request.taskType !== 'security_reasoning'
    ) {
      return {
        model: 'gemini-3.1-pro',
        provider: 'google',
        reason: `Context length ~${request.estimatedInputTokens.toLocaleString()} tokens exceeds threshold (${longContextThreshold.toLocaleString()}); routed to Gemini 3.1 Pro`,
      };
    }

    const rule = ROUTING_TABLE[request.taskType];
    return rule;
  }

  private async callProvider(
    provider: ProviderName,
    request: ModelRequest,
    model: ModelName,
  ): Promise<ModelResponse> {
    switch (provider) {
      case 'anthropic':
        return this.anthropic.complete(request);
      case 'openai':
        return this.openai.complete(request);
      case 'google':
        return this.google.complete(request);
      case 'open-weight': {
        const openWeightModel = model === 'deepseek-v4' ? 'deepseek-v4' : 'qwen-3.5';
        return this.openWeight.complete(request, openWeightModel);
      }
      default: {
        const exhaustive: never = provider;
        throw new Error(`Unknown provider: ${String(exhaustive)}`);
      }
    }
  }

  /**
   * Returns the routing decision without executing the request.
   * Useful for cost estimation before committing.
   */
  previewRoute(request: ModelRequest): {
    model: ModelName;
    provider: ProviderName;
    reason: string;
    estimatedCostUsd: number | null;
  } {
    const rule = this.selectRoute(request);
    const estimatedCostUsd =
      request.estimatedInputTokens !== undefined
        ? this.estimateCost(rule.model, request.estimatedInputTokens, 2048)
        : null;

    return {
      model: rule.model,
      provider: rule.provider,
      reason: rule.reason,
      estimatedCostUsd,
    };
  }

  private estimateCost(
    model: ModelName,
    inputTokens: number,
    outputTokens: number,
  ): number {
    // Rough pricing estimates for cost preview
    const pricing: Record<ModelName, { input: number; output: number }> = {
      'claude-opus-4-7': { input: 15.0, output: 75.0 },
      'gpt-5.5': { input: 5.0, output: 20.0 },
      'gemini-3.1-pro': { input: 3.5, output: 10.5 },
      'qwen-3.5': { input: 0.18, output: 0.18 },
      'deepseek-v4': { input: 0.27, output: 1.1 },
    };

    const p = pricing[model];
    return (
      (inputTokens / 1_000_000) * p.input +
      (outputTokens / 1_000_000) * p.output
    );
  }

  getCostTracker(): CostTracker {
    return this.costTracker;
  }
}
