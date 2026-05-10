/**
 * @aldlc/model-router
 *
 * Routes AI tasks to the optimal model with cost tracking.
 */

export { ModelRouter } from './router.js';
export { CostTracker } from './cost-tracker.js';
export { AnthropicProvider } from './providers/anthropic.js';
export { OpenAIProvider } from './providers/openai.js';
export { GoogleProvider } from './providers/google.js';
export { OpenWeightProvider } from './providers/open-weight.js';

export type {
  TaskType,
  ModelName,
  ProviderName,
  ProviderConfig,
  Message,
  ModelRequest,
  ModelResponse,
  RouterResponse,
  RouterConfig,
} from './router.js';

export type {
  TaskCostRecord,
  CostSummary,
  CostThreshold,
  CostTrackerConfig,
} from './cost-tracker.js';

export type {
  AnthropicProviderConfig,
} from './providers/anthropic.js';

export type {
  OpenAIProviderConfig,
} from './providers/openai.js';

export type {
  GoogleProviderConfig,
} from './providers/google.js';

export type {
  OpenWeightProviderConfig,
  OpenWeightModel,
} from './providers/open-weight.js';
