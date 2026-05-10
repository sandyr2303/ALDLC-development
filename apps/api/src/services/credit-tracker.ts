import { eq, sql } from 'drizzle-orm';
import type { Database } from '../plugins/database.js';
import { organizations, agentTasks } from '../db/schema.js';
import { InternalError } from '../types/errors.js';
import type { CostBreakdownItem, CostSummary } from '../types/api.js';

/**
 * Per-model USD cost per 1000 tokens (input + output blended estimate).
 * Update these when model pricing changes.
 */
const MODEL_COST_PER_1K_TOKENS: Record<string, number> = {
  'claude-opus-4-7': 0.015,
  'claude-sonnet-4-6': 0.003,
  'claude-haiku-3-5': 0.00025,
  'gpt-5-5': 0.010,
  'gemini-3-1-pro': 0.007,
  'qwen-3-5': 0.0005,
  'deepseek-v4': 0.0005,
};

const DEFAULT_COST_PER_1K = 0.002;

export function calculateCostUsd(modelUsed: string, tokensUsed: number): number {
  const rate = MODEL_COST_PER_1K_TOKENS[modelUsed] ?? DEFAULT_COST_PER_1K;
  return (tokensUsed / 1000) * rate;
}

/**
 * Manages per-organization credit consumption and cost reporting.
 */
export class CreditTracker {
  constructor(private readonly db: Database) {}

  /**
   * Deducts credits from the organization's balance.
   * One credit = $0.001 USD. Rounds up to nearest credit.
   */
  async deductCredits(orgId: string, costUsd: number): Promise<number> {
    const creditsToDeduct = Math.max(1, Math.ceil(costUsd * 1000));

    const [result] = await this.db
      .update(organizations)
      .set({
        creditsRemaining: sql`GREATEST(0, ${organizations.creditsRemaining} - ${creditsToDeduct})`,
        updatedAt: new Date(),
      })
      .where(eq(organizations.id, orgId))
      .returning({ creditsRemaining: organizations.creditsRemaining });

    if (result === undefined) {
      throw new InternalError(`Organization '${orgId}' not found when deducting credits`);
    }

    return result.creditsRemaining;
  }

  async getCreditsRemaining(orgId: string): Promise<number> {
    const [org] = await this.db
      .select({ creditsRemaining: organizations.creditsRemaining })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);

    if (org === undefined) {
      throw new InternalError(`Organization '${orgId}' not found`);
    }

    return org.creditsRemaining;
  }

  /**
   * Records cost on an agent task row after completion.
   */
  async recordTaskCost(
    taskId: string,
    modelUsed: string,
    tokensUsed: number,
  ): Promise<number> {
    const costUsd = calculateCostUsd(modelUsed, tokensUsed);

    await this.db
      .update(agentTasks)
      .set({
        modelUsed,
        tokensUsed,
        costUsd: String(costUsd),
        completedAt: new Date(),
      })
      .where(eq(agentTasks.id, taskId));

    return costUsd;
  }

  async getCostSummary(orgId: string, periodStart: Date, periodEnd: Date): Promise<CostSummary> {
    // Fetch tasks for the organization in the period via joined query
    const tasks = await this.db
      .select({
        modelUsed: agentTasks.modelUsed,
        tokensUsed: agentTasks.tokensUsed,
        costUsd: agentTasks.costUsd,
      })
      .from(agentTasks)
      .innerJoin(
        organizations,
        eq(organizations.id, orgId),
      )
      .where(
        sql`${agentTasks.completedAt} >= ${periodStart} AND ${agentTasks.completedAt} <= ${periodEnd}`,
      );

    const breakdown: Map<string, CostBreakdownItem> = new Map();

    let totalCostUsd = 0;
    let totalTokensUsed = 0;

    for (const task of tasks) {
      const model = task.modelUsed ?? 'unknown';
      const tokens = task.tokensUsed ?? 0;
      const cost = task.costUsd !== null ? parseFloat(String(task.costUsd)) : 0;

      totalCostUsd += cost;
      totalTokensUsed += tokens;

      const existing = breakdown.get(model);
      if (existing !== undefined) {
        existing.tokensUsed += tokens;
        existing.costUsd += cost;
        existing.taskCount += 1;
      } else {
        breakdown.set(model, {
          modelUsed: model,
          tokensUsed: tokens,
          costUsd: cost,
          taskCount: 1,
        });
      }
    }

    return {
      orgId,
      period: `${periodStart.toISOString()}/${periodEnd.toISOString()}`,
      totalCostUsd,
      totalTokensUsed,
      taskCount: tasks.length,
      breakdown: Array.from(breakdown.values()),
    };
  }
}
