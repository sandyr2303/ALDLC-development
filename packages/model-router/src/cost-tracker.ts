/**
 * CostTracker
 *
 * Records per-task token costs. Supports in-memory aggregation with optional
 * flush to a persistent backend (e.g., DynamoDB, Postgres).
 *
 * Gross margin target: 60–70% after model API costs.
 * Typical customer billing: 4–5x the raw model cost.
 */

import type { ProviderName, TaskType } from './router.js';

export interface TaskCostRecord {
  readonly taskId: string;
  readonly taskType: TaskType;
  readonly projectId: string | undefined;
  readonly agentId: string | undefined;
  readonly model: string;
  readonly provider: ProviderName;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheCreationTokens: number;
  readonly cacheReadTokens: number;
  readonly costUsd: number;
  readonly latencyMs: number;
  readonly timestamp: string;
}

export interface CostSummary {
  readonly totalTasks: number;
  readonly totalInputTokens: number;
  readonly totalOutputTokens: number;
  readonly totalCacheCreationTokens: number;
  readonly totalCacheReadTokens: number;
  readonly totalCostUsd: number;
  readonly averageCostPerTaskUsd: number;
  readonly averageLatencyMs: number;
  readonly costByModel: Record<string, number>;
  readonly costByTaskType: Record<string, number>;
  readonly costByProject: Record<string, number>;
  readonly cacheSavingsUsd: number;
  readonly period: { from: string; to: string };
}

export interface CostThreshold {
  readonly projectId?: string;
  readonly agentId?: string;
  readonly maxCostUsd: number;
  readonly windowHours: number;
}

export interface CostTrackerConfig {
  readonly maxRecordsInMemory?: number;
  readonly thresholds?: CostThreshold[];
  readonly onThresholdExceeded?: (threshold: CostThreshold, currentCost: number) => Promise<void>;
}

// Cached-token savings multipliers per provider (vs non-cached cost)
const CACHE_SAVINGS_MULTIPLIER: Record<ProviderName, number> = {
  anthropic: 0.9, // Cache read is 10% of full price → saves 90%
  openai: 0.5, // Cache read is 50% of full price → saves 50%
  google: 1.0, // Assuming similar discount
  'open-weight': 0.0, // No caching support
};

export class CostTracker {
  private records: TaskCostRecord[] = [];
  private readonly config: CostTrackerConfig;

  constructor(config: CostTrackerConfig = {}) {
    this.config = config;
  }

  async record(record: TaskCostRecord): Promise<void> {
    this.records.push(record);

    // Trim oldest records if over memory limit
    const maxRecords = this.config.maxRecordsInMemory ?? 10_000;
    if (this.records.length > maxRecords) {
      this.records = this.records.slice(this.records.length - maxRecords);
    }

    // Check thresholds
    if (this.config.thresholds !== undefined && this.config.onThresholdExceeded !== undefined) {
      await this.checkThresholds(record);
    }
  }

  /**
   * Returns a cost summary for a given time period.
   * @param from - ISO-8601 start date (inclusive)
   * @param to   - ISO-8601 end date (inclusive, defaults to now)
   */
  getSummary(from: string, to?: string): CostSummary {
    const fromMs = new Date(from).getTime();
    const toMs = to !== undefined ? new Date(to).getTime() : Date.now();

    const filtered = this.records.filter((r) => {
      const ts = new Date(r.timestamp).getTime();
      return ts >= fromMs && ts <= toMs;
    });

    if (filtered.length === 0) {
      return {
        totalTasks: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalCacheCreationTokens: 0,
        totalCacheReadTokens: 0,
        totalCostUsd: 0,
        averageCostPerTaskUsd: 0,
        averageLatencyMs: 0,
        costByModel: {},
        costByTaskType: {},
        costByProject: {},
        cacheSavingsUsd: 0,
        period: { from, to: to ?? new Date().toISOString() },
      };
    }

    const costByModel: Record<string, number> = {};
    const costByTaskType: Record<string, number> = {};
    const costByProject: Record<string, number> = {};

    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCacheCreationTokens = 0;
    let totalCacheReadTokens = 0;
    let totalCostUsd = 0;
    let totalLatencyMs = 0;
    let totalCacheSavingsUsd = 0;

    for (const record of filtered) {
      totalInputTokens += record.inputTokens;
      totalOutputTokens += record.outputTokens;
      totalCacheCreationTokens += record.cacheCreationTokens;
      totalCacheReadTokens += record.cacheReadTokens;
      totalCostUsd += record.costUsd;
      totalLatencyMs += record.latencyMs;

      costByModel[record.model] = (costByModel[record.model] ?? 0) + record.costUsd;
      costByTaskType[record.taskType] =
        (costByTaskType[record.taskType] ?? 0) + record.costUsd;

      if (record.projectId !== undefined) {
        costByProject[record.projectId] =
          (costByProject[record.projectId] ?? 0) + record.costUsd;
      }

      // Estimate cache savings
      const savingsMultiplier = CACHE_SAVINGS_MULTIPLIER[record.provider] ?? 0;
      const inputCostPerToken = record.inputTokens > 0 ? record.costUsd / (record.inputTokens + record.outputTokens) : 0;
      totalCacheSavingsUsd +=
        record.cacheReadTokens * inputCostPerToken * savingsMultiplier;
    }

    return {
      totalTasks: filtered.length,
      totalInputTokens,
      totalOutputTokens,
      totalCacheCreationTokens,
      totalCacheReadTokens,
      totalCostUsd,
      averageCostPerTaskUsd: totalCostUsd / filtered.length,
      averageLatencyMs: totalLatencyMs / filtered.length,
      costByModel,
      costByTaskType,
      costByProject,
      cacheSavingsUsd: totalCacheSavingsUsd,
      period: { from, to: to ?? new Date().toISOString() },
    };
  }

  /**
   * Returns the current cost for a project within the last N hours.
   */
  getCurrentWindowCost(projectId: string, windowHours: number): number {
    const windowStart = Date.now() - windowHours * 3600_000;
    return this.records
      .filter(
        (r) =>
          r.projectId === projectId &&
          new Date(r.timestamp).getTime() >= windowStart,
      )
      .reduce((sum, r) => sum + r.costUsd, 0);
  }

  /**
   * Calculates the estimated gross margin given the billing rate multiplier.
   * billingMultiplier: how many times more we charge customers vs. model cost.
   * Default: 4.0x (results in ~75% margin if model cost is 25% of revenue).
   */
  calculateGrossMargin(
    from: string,
    to?: string,
    billingMultiplier = 4.0,
  ): {
    revenue: number;
    modelCost: number;
    grossMargin: number;
    grossMarginPercent: number;
  } {
    const summary = this.getSummary(from, to);
    const revenue = summary.totalCostUsd * billingMultiplier;
    const grossMargin = revenue - summary.totalCostUsd;
    const grossMarginPercent = revenue > 0 ? (grossMargin / revenue) * 100 : 0;

    return {
      revenue,
      modelCost: summary.totalCostUsd,
      grossMargin,
      grossMarginPercent,
    };
  }

  /**
   * Returns the top N most expensive tasks.
   */
  getTopExpensiveTasks(limit = 10): TaskCostRecord[] {
    return [...this.records]
      .sort((a, b) => b.costUsd - a.costUsd)
      .slice(0, limit);
  }

  /**
   * Returns model distribution stats (how much % of tasks went to each model).
   */
  getModelDistribution(): Record<string, { taskCount: number; percentage: number; totalCostUsd: number }> {
    const modelCounts: Record<string, { taskCount: number; totalCostUsd: number }> = {};
    const total = this.records.length;

    for (const record of this.records) {
      const existing = modelCounts[record.model] ?? { taskCount: 0, totalCostUsd: 0 };
      modelCounts[record.model] = {
        taskCount: existing.taskCount + 1,
        totalCostUsd: existing.totalCostUsd + record.costUsd,
      };
    }

    const result: Record<string, { taskCount: number; percentage: number; totalCostUsd: number }> = {};
    for (const [model, stats] of Object.entries(modelCounts)) {
      result[model] = {
        taskCount: stats.taskCount,
        percentage: total > 0 ? (stats.taskCount / total) * 100 : 0,
        totalCostUsd: stats.totalCostUsd,
      };
    }

    return result;
  }

  /**
   * Exports all records for external persistence (call this before clearing).
   */
  exportRecords(from?: string, to?: string): TaskCostRecord[] {
    if (from === undefined) return [...this.records];

    const fromMs = new Date(from).getTime();
    const toMs = to !== undefined ? new Date(to).getTime() : Date.now();

    return this.records.filter((r) => {
      const ts = new Date(r.timestamp).getTime();
      return ts >= fromMs && ts <= toMs;
    });
  }

  /**
   * Import records from external persistence (e.g., on service restart).
   */
  importRecords(records: TaskCostRecord[]): void {
    this.records.push(...records);
    this.records.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
    );
  }

  private async checkThresholds(latestRecord: TaskCostRecord): Promise<void> {
    if (this.config.thresholds === undefined || this.config.onThresholdExceeded === undefined) {
      return;
    }

    for (const threshold of this.config.thresholds) {
      if (
        threshold.projectId !== undefined &&
        latestRecord.projectId !== threshold.projectId
      ) {
        continue;
      }
      if (
        threshold.agentId !== undefined &&
        latestRecord.agentId !== threshold.agentId
      ) {
        continue;
      }

      const currentCost =
        threshold.projectId !== undefined
          ? this.getCurrentWindowCost(threshold.projectId, threshold.windowHours)
          : 0;

      if (currentCost >= threshold.maxCostUsd) {
        await this.config.onThresholdExceeded(threshold, currentCost);
      }
    }
  }
}
