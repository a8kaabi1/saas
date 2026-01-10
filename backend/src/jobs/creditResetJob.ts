import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import prisma from '../utils/prisma';
import { aiUsageService } from '../services/aiUsageService';
import { AiCreditTransactionType } from '@prisma/client';

// Redis connection for BullMQ
const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

// Queue name
const QUEUE_NAME = 'credit-reset';

// Create the queue
export const creditResetQueue = new Queue(QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: 100,
    removeOnFail: 50,
  },
});

export interface CreditResetJobData {
  organizationId: string;
  subscriptionId: string;
  newCredits: number;
  reason?: string;
}

/**
 * Process a single organization's credit reset
 */
async function processReset(job: Job<CreditResetJobData>): Promise<{ success: boolean; previousBalance: number; newBalance: number }> {
  const { organizationId, newCredits, reason } = job.data;

  console.log(`[CreditReset] Processing reset for org ${organizationId}: ${newCredits} credits`);

  try {
    // Get current balance for logging
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { aiCreditsBalance: true, name: true },
    });

    if (!org) {
      throw new Error(`Organization ${organizationId} not found`);
    }

    const previousBalance = org.aiCreditsBalance;

    // Reset credits using the service
    const result = await aiUsageService.resetCredits(
      organizationId,
      newCredits,
      reason || 'Monthly subscription credit reset'
    );

    console.log(`[CreditReset] Org ${org.name}: ${previousBalance} -> ${result.newBalance} credits`);

    return {
      success: true,
      previousBalance,
      newBalance: result.newBalance,
    };
  } catch (error) {
    console.error(`[CreditReset] Error processing org ${organizationId}:`, error);
    throw error;
  }
}

// Create the worker
export const creditResetWorker = new Worker<CreditResetJobData>(
  QUEUE_NAME,
  processReset,
  {
    connection,
    concurrency: 5,
  }
);

// Worker event handlers
creditResetWorker.on('completed', (job) => {
  console.log(`[CreditReset] Job ${job.id} completed for org ${job.data.organizationId}`);
});

creditResetWorker.on('failed', (job, err) => {
  console.error(`[CreditReset] Job ${job?.id} failed:`, err.message);
});

/**
 * Schedule a credit reset for a specific organization
 */
export async function scheduleCreditReset(
  organizationId: string,
  subscriptionId: string,
  newCredits: number,
  delay?: number
): Promise<string> {
  const job = await creditResetQueue.add(
    'reset-credits',
    {
      organizationId,
      subscriptionId,
      newCredits,
      reason: 'Monthly subscription credit reset',
    },
    {
      delay: delay || 0,
      jobId: `reset-${organizationId}-${Date.now()}`,
    }
  );

  return job.id || '';
}

/**
 * Process all organizations due for credit reset
 * This should be called by a cron job daily
 */
export async function processMonthlyResets(): Promise<{ processed: number; errors: number }> {
  console.log('[CreditReset] Starting monthly reset check...');

  const now = new Date();
  let processed = 0;
  let errors = 0;

  try {
    // Find all active subscriptions where current period has ended
    const subscriptions = await prisma.subscription.findMany({
      where: {
        status: { in: ['active', 'trial'] },
        currentPeriodEnd: { lte: now },
      },
      include: {
        organization: {
          select: { id: true, name: true },
        },
        package: {
          select: { monthlyAiCredits: true, slug: true },
        },
      },
    });

    console.log(`[CreditReset] Found ${subscriptions.length} subscriptions due for reset`);

    for (const sub of subscriptions) {
      try {
        // Get the monthly credit allowance from the package
        const monthlyCredits = sub.package.monthlyAiCredits;

        // Skip if no credits configured (shouldn't happen)
        if (!monthlyCredits || monthlyCredits === 0) {
          console.log(`[CreditReset] Skipping org ${sub.organization.name} - no credits configured`);
          continue;
        }

        // Queue the reset job
        await scheduleCreditReset(
          sub.organizationId,
          sub.id,
          monthlyCredits
        );

        // Update subscription period
        const newPeriodStart = new Date(sub.currentPeriodEnd);
        const newPeriodEnd = new Date(newPeriodStart);
        newPeriodEnd.setMonth(newPeriodEnd.getMonth() + 1);

        await prisma.subscription.update({
          where: { id: sub.id },
          data: {
            currentPeriodStart: newPeriodStart,
            currentPeriodEnd: newPeriodEnd,
          },
        });

        processed++;
      } catch (error) {
        console.error(`[CreditReset] Error scheduling reset for ${sub.organizationId}:`, error);
        errors++;
      }
    }

    console.log(`[CreditReset] Completed: ${processed} processed, ${errors} errors`);
    return { processed, errors };
  } catch (error) {
    console.error('[CreditReset] Fatal error in monthly reset:', error);
    throw error;
  }
}

/**
 * Grant subscription credits when a new subscription is created or upgraded
 */
export async function grantSubscriptionCredits(
  organizationId: string,
  packageSlug: string
): Promise<void> {
  const pkg = await prisma.package.findUnique({
    where: { slug: packageSlug },
    select: { monthlyAiCredits: true, name: true },
  });

  if (!pkg || !pkg.monthlyAiCredits) {
    console.log(`[CreditReset] No credits to grant for package ${packageSlug}`);
    return;
  }

  await aiUsageService.addCredits(
    organizationId,
    pkg.monthlyAiCredits,
    AiCreditTransactionType.subscription_grant,
    `${pkg.name} subscription - ${pkg.monthlyAiCredits} monthly credits`
  );

  console.log(`[CreditReset] Granted ${pkg.monthlyAiCredits} credits to org ${organizationId} for ${pkg.name}`);
}

// Graceful shutdown
export async function shutdown(): Promise<void> {
  await creditResetWorker.close();
  await creditResetQueue.close();
  await connection.quit();
}
