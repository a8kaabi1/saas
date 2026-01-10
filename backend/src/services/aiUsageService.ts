import { AiFeatureType, AiCreditTransactionType, Prisma } from '@prisma/client';
import prisma from '../utils/prisma';
import { v4 as uuidv4 } from 'uuid';

// Notification service will be loaded lazily to avoid circular dependency
let notificationServiceLoaded = false;
let notificationService: { checkAndNotify: (orgId: string, userId: string, credits: number, prevBalance: number) => Promise<void> } | null = null;

const getNotificationService = () => {
  if (!notificationServiceLoaded) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const module = require('./aiNotificationService');
      notificationService = module.aiNotificationService;
      notificationServiceLoaded = true;
    } catch {
      console.warn('[AIUsage] Notification service not available');
    }
  }
  return notificationService;
};

// Model pricing per 1M tokens (in USD)
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'claude-sonnet-4-20250514': { input: 3.0, output: 15.0 },
  'claude-opus-4-20250514': { input: 15.0, output: 75.0 },
  'claude-haiku-3-5-20241022': { input: 0.80, output: 4.0 },
  // Aliases for convenience
  'claude-sonnet-4': { input: 3.0, output: 15.0 },
  'claude-opus-4': { input: 15.0, output: 75.0 },
  'claude-haiku-3.5': { input: 0.80, output: 4.0 },
};

// Credits per dollar spent (configurable)
const CREDITS_PER_DOLLAR = 100;

// Feature credit multipliers (some features may cost more)
const FEATURE_MULTIPLIERS: Record<AiFeatureType, number> = {
  scoring: 1.0,
  classification: 1.0,
  remediation: 1.5,
  prediction: 2.0,
  evidence_analysis: 1.2,
  report_generation: 1.5,
};

export interface TrackAIUsageParams {
  organizationId: string;
  userId: string;
  feature: AiFeatureType;
  model: string;
  tokensInput: number;
  tokensOutput: number;
  metadata?: Prisma.InputJsonValue;
}

export interface AIUsageResult {
  usageId: string;
  creditsUsed: number;
  costUsd: number;
  remainingCredits: number;
}

export interface UsageSummary {
  totalCreditsUsed: number;
  totalCostUsd: number;
  usageByFeature: Record<string, { credits: number; cost: number; count: number }>;
  usageByModel: Record<string, { credits: number; cost: number; count: number }>;
}

class AIUsageService {
  /**
   * Calculate the cost in USD for a given model and token usage
   */
  calculateCost(model: string, tokensInput: number, tokensOutput: number): number {
    const pricing = MODEL_PRICING[model] || MODEL_PRICING['claude-sonnet-4'];
    const inputCost = (tokensInput / 1_000_000) * pricing.input;
    const outputCost = (tokensOutput / 1_000_000) * pricing.output;
    return Number((inputCost + outputCost).toFixed(6));
  }

  /**
   * Convert USD cost to credits with feature multiplier
   */
  calculateCredits(costUsd: number, feature: AiFeatureType): number {
    const multiplier = FEATURE_MULTIPLIERS[feature] || 1.0;
    return Math.ceil(costUsd * CREDITS_PER_DOLLAR * multiplier);
  }

  /**
   * Track an AI usage event and deduct credits
   */
  async trackUsage(params: TrackAIUsageParams): Promise<AIUsageResult> {
    const { organizationId, userId, feature, model, tokensInput, tokensOutput, metadata } = params;

    const requestId = uuidv4();
    const costUsd = this.calculateCost(model, tokensInput, tokensOutput);
    const creditsUsed = this.calculateCredits(costUsd, feature);

    // Use a transaction to ensure atomic credit deduction
    const result = await prisma.$transaction(async (tx) => {
      // Get current balance
      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { aiCreditsBalance: true },
      });

      if (!org) {
        throw new Error('Organization not found');
      }

      const newBalance = org.aiCreditsBalance - creditsUsed;

      // Record the usage
      const usage = await tx.aiUsage.create({
        data: {
          organizationId,
          userId,
          feature,
          model,
          tokensInput,
          tokensOutput,
          creditsUsed,
          costUsd,
          requestId,
          metadata: metadata ?? {},
        },
      });

      // Update organization balance
      await tx.organization.update({
        where: { id: organizationId },
        data: { aiCreditsBalance: newBalance },
      });

      // Record the transaction
      await tx.aiCreditTransaction.create({
        data: {
          organizationId,
          type: AiCreditTransactionType.usage,
          credits: -creditsUsed,
          balanceAfter: newBalance,
          description: `AI ${feature} using ${model}`,
          relatedUsageId: usage.id,
        },
      });

      return {
        usageId: usage.id,
        creditsUsed,
        costUsd,
        remainingCredits: newBalance,
        previousBalance: org.aiCreditsBalance,
      };
    });

    // Check for notification thresholds (async, don't block)
    const notifService = getNotificationService();
    if (notifService) {
      notifService.checkAndNotify(
        organizationId,
        userId,
        creditsUsed,
        result.previousBalance
      ).catch((err: Error) => {
        console.error('[AIUsage] Failed to check notifications:', err);
      });
    }

    return result;
  }

  /**
   * Check if organization has sufficient credits for an estimated operation
   */
  async checkCreditsAvailable(
    organizationId: string,
    estimatedCredits: number
  ): Promise<{ available: boolean; currentBalance: number; shortfall: number }> {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { aiCreditsBalance: true },
    });

    if (!org) {
      throw new Error('Organization not found');
    }

    const available = org.aiCreditsBalance >= estimatedCredits;
    return {
      available,
      currentBalance: org.aiCreditsBalance,
      shortfall: available ? 0 : estimatedCredits - org.aiCreditsBalance,
    };
  }

  /**
   * Estimate credits for an operation based on expected token usage
   */
  estimateCredits(
    model: string,
    estimatedInputTokens: number,
    estimatedOutputTokens: number,
    feature: AiFeatureType
  ): number {
    const costUsd = this.calculateCost(model, estimatedInputTokens, estimatedOutputTokens);
    return this.calculateCredits(costUsd, feature);
  }

  /**
   * Get organization's current credit balance
   */
  async getBalance(organizationId: string): Promise<number> {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { aiCreditsBalance: true },
    });

    if (!org) {
      throw new Error('Organization not found');
    }

    return org.aiCreditsBalance;
  }

  /**
   * Add credits to an organization (for purchases, bonuses, etc.)
   */
  async addCredits(
    organizationId: string,
    credits: number,
    type: AiCreditTransactionType,
    description: string,
    stripePaymentId?: string
  ): Promise<{ newBalance: number; transactionId: string }> {
    const result = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { aiCreditsBalance: true },
      });

      if (!org) {
        throw new Error('Organization not found');
      }

      const newBalance = org.aiCreditsBalance + credits;

      await tx.organization.update({
        where: { id: organizationId },
        data: { aiCreditsBalance: newBalance },
      });

      const transaction = await tx.aiCreditTransaction.create({
        data: {
          organizationId,
          type,
          credits,
          balanceAfter: newBalance,
          description,
          stripePaymentId,
        },
      });

      return {
        newBalance,
        transactionId: transaction.id,
      };
    });

    return result;
  }

  /**
   * Reset credits to a specific amount (for monthly resets)
   */
  async resetCredits(
    organizationId: string,
    newCredits: number,
    description: string = 'Monthly credit reset'
  ): Promise<{ previousBalance: number; newBalance: number }> {
    const result = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { aiCreditsBalance: true },
      });

      if (!org) {
        throw new Error('Organization not found');
      }

      const previousBalance = org.aiCreditsBalance;
      const creditDiff = newCredits - previousBalance;

      await tx.organization.update({
        where: { id: organizationId },
        data: { aiCreditsBalance: newCredits },
      });

      await tx.aiCreditTransaction.create({
        data: {
          organizationId,
          type: AiCreditTransactionType.reset,
          credits: creditDiff,
          balanceAfter: newCredits,
          description,
        },
      });

      return {
        previousBalance,
        newBalance: newCredits,
      };
    });

    return result;
  }

  /**
   * Get usage summary for an organization within a date range
   */
  async getUsageSummary(
    organizationId: string,
    startDate: Date,
    endDate: Date
  ): Promise<UsageSummary> {
    const usage = await prisma.aiUsage.findMany({
      where: {
        organizationId,
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    const summary: UsageSummary = {
      totalCreditsUsed: 0,
      totalCostUsd: 0,
      usageByFeature: {},
      usageByModel: {},
    };

    for (const record of usage) {
      summary.totalCreditsUsed += record.creditsUsed;
      summary.totalCostUsd += Number(record.costUsd);

      // By feature
      if (!summary.usageByFeature[record.feature]) {
        summary.usageByFeature[record.feature] = { credits: 0, cost: 0, count: 0 };
      }
      summary.usageByFeature[record.feature].credits += record.creditsUsed;
      summary.usageByFeature[record.feature].cost += Number(record.costUsd);
      summary.usageByFeature[record.feature].count += 1;

      // By model
      if (!summary.usageByModel[record.model]) {
        summary.usageByModel[record.model] = { credits: 0, cost: 0, count: 0 };
      }
      summary.usageByModel[record.model].credits += record.creditsUsed;
      summary.usageByModel[record.model].cost += Number(record.costUsd);
      summary.usageByModel[record.model].count += 1;
    }

    summary.totalCostUsd = Number(summary.totalCostUsd.toFixed(2));

    return summary;
  }

  /**
   * Get recent usage records for an organization
   */
  async getRecentUsage(
    organizationId: string,
    limit: number = 50
  ): Promise<Array<{
    id: string;
    feature: AiFeatureType;
    model: string;
    tokensInput: number;
    tokensOutput: number;
    creditsUsed: number;
    costUsd: number;
    createdAt: Date;
  }>> {
    const usage = await prisma.aiUsage.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        feature: true,
        model: true,
        tokensInput: true,
        tokensOutput: true,
        creditsUsed: true,
        costUsd: true,
        createdAt: true,
      },
    });

    return usage.map((u) => ({
      ...u,
      costUsd: Number(u.costUsd),
    }));
  }

  /**
   * Get credit transaction history for an organization
   */
  async getTransactionHistory(
    organizationId: string,
    limit: number = 50
  ): Promise<Array<{
    id: string;
    type: AiCreditTransactionType;
    credits: number;
    balanceAfter: number;
    description: string | null;
    createdAt: Date;
  }>> {
    return prisma.aiCreditTransaction.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        type: true,
        credits: true,
        balanceAfter: true,
        description: true,
        createdAt: true,
      },
    });
  }

  /**
   * Get daily usage breakdown for trend charts
   */
  async getDailyUsage(
    organizationId: string,
    days: number = 14
  ): Promise<Array<{ date: string; credits: number; cost: number; count: number }>> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const usage = await prisma.aiUsage.findMany({
      where: {
        organizationId,
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: {
        creditsUsed: true,
        costUsd: true,
        createdAt: true,
      },
    });

    // Group by date
    const dailyMap = new Map<string, { credits: number; cost: number; count: number }>();

    // Initialize all days with zero values
    for (let i = 0; i <= days; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      dailyMap.set(dateStr, { credits: 0, cost: 0, count: 0 });
    }

    // Aggregate usage by day
    for (const record of usage) {
      const dateStr = record.createdAt.toISOString().split('T')[0];
      const existing = dailyMap.get(dateStr) || { credits: 0, cost: 0, count: 0 };
      existing.credits += record.creditsUsed;
      existing.cost += Number(record.costUsd);
      existing.count += 1;
      dailyMap.set(dateStr, existing);
    }

    // Convert to sorted array (oldest first for chart)
    return Array.from(dailyMap.entries())
      .map(([date, data]) => ({
        date,
        credits: data.credits,
        cost: Number(data.cost.toFixed(2)),
        count: data.count,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Get model pricing information
   */
  getModelPricing(): Record<string, { input: number; output: number }> {
    return { ...MODEL_PRICING };
  }

  /**
   * Get feature multipliers
   */
  getFeatureMultipliers(): Record<AiFeatureType, number> {
    return { ...FEATURE_MULTIPLIERS };
  }
}

export const aiUsageService = new AIUsageService();
export default aiUsageService;
