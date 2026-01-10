import prisma from '../utils/prisma';
import fetch from 'node-fetch';

// Usage thresholds for notifications (percentage of monthly allowance)
const USAGE_THRESHOLDS = [
  { percent: 50, type: 'ai_credits_50' as const, message: 'You have used 50% of your monthly AI credits' },
  { percent: 80, type: 'ai_credits_80' as const, message: 'You have used 80% of your monthly AI credits' },
  { percent: 100, type: 'ai_credits_100' as const, message: 'You have used all of your monthly AI credits' },
];

export interface CreditUsageInfo {
  organizationId: string;
  currentBalance: number;
  monthlyAllowance: number;
  usedCredits: number;
  usagePercent: number;
}

class AINotificationService {
  /**
   * Check and send notifications based on credit usage
   * Called after each AI usage to check if thresholds are crossed
   */
  async checkAndNotify(
    organizationId: string,
    _userId: string,
    _creditsUsed: number,
    previousBalance: number
  ): Promise<void> {
    try {
      // Get organization with subscription and package info
      const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: {
          id: true,
          name: true,
          aiCreditsBalance: true,
          subscription: {
            select: {
              package: {
                select: {
                  monthlyAiCredits: true,
                  slug: true,
                },
              },
            },
          },
        },
      });

      if (!org?.subscription?.package) {
        return;
      }

      const monthlyAllowance = org.subscription.package.monthlyAiCredits;

      // Skip for unlimited plans
      if (monthlyAllowance >= 999999 || org.subscription.package.slug === 'enterprise') {
        return;
      }

      const usedCredits = monthlyAllowance - org.aiCreditsBalance;
      const previousUsed = monthlyAllowance - previousBalance;

      // Check each threshold
      for (const threshold of USAGE_THRESHOLDS) {
        const thresholdCredits = Math.floor(monthlyAllowance * (threshold.percent / 100));

        // Check if this usage crossed the threshold
        if (previousUsed < thresholdCredits && usedCredits >= thresholdCredits) {
          await this.sendUsageNotification(
            organizationId,
            threshold,
            usedCredits,
            monthlyAllowance
          );
        }
      }
    } catch (error) {
      console.error('[AINotification] Error checking usage thresholds:', error);
    }
  }

  /**
   * Send usage notification via in-app and Slack
   */
  private async sendUsageNotification(
    organizationId: string,
    threshold: typeof USAGE_THRESHOLDS[0],
    usedCredits: number,
    monthlyAllowance: number
  ): Promise<void> {
    const remainingCredits = monthlyAllowance - usedCredits;

    // Create in-app notification for all org admins
    const admins = await prisma.user.findMany({
      where: {
        organizationId,
        role: 'org_admin',
      },
      select: { id: true },
    });

    const notificationPromises = admins.map((admin) =>
      prisma.notification.create({
        data: {
          userId: admin.id,
          organizationId,
          type: threshold.type,
          title: `AI Credits ${threshold.percent}% Used`,
          message: `${threshold.message}. ${remainingCredits} credits remaining.`,
          link: '/settings/billing/credits',
        },
      })
    );

    await Promise.all(notificationPromises);

    // Send Slack notification if configured
    await this.sendSlackNotification(
      organizationId,
      threshold.type,
      `AI Credits Alert: ${threshold.percent}% Used`,
      `Your organization has used ${threshold.percent}% of its monthly AI credits.\n` +
      `• Used: ${usedCredits.toLocaleString()} credits\n` +
      `• Remaining: ${remainingCredits.toLocaleString()} credits\n` +
      `• Monthly allowance: ${monthlyAllowance.toLocaleString()} credits`
    );

    console.log(`[AINotification] Sent ${threshold.percent}% usage alert for org ${organizationId}`);
  }

  /**
   * Send notification to Slack webhook if configured
   */
  async sendSlackNotification(
    organizationId: string,
    notificationType: string,
    title: string,
    message: string
  ): Promise<boolean> {
    try {
      const integration = await prisma.slackIntegration.findUnique({
        where: { organizationId },
      });

      if (!integration?.isActive || !integration.webhookUrl) {
        return false;
      }

      // Check if this notification type is enabled
      const triggers = integration.notificationTriggers as string[];
      if (triggers.length > 0 && !triggers.includes(notificationType) && !triggers.includes('ai_credits')) {
        return false;
      }

      // Send to Slack
      const response = await fetch(integration.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blocks: [
            {
              type: 'header',
              text: {
                type: 'plain_text',
                text: `⚡ ${title}`,
                emoji: true,
              },
            },
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: message,
              },
            },
            {
              type: 'actions',
              elements: [
                {
                  type: 'button',
                  text: {
                    type: 'plain_text',
                    text: 'Purchase Credits',
                    emoji: true,
                  },
                  url: `${process.env.FRONTEND_URL}/settings/billing/credits`,
                  style: 'primary',
                },
              ],
            },
          ],
        }),
      });

      return response.ok;
    } catch (error) {
      console.error('[AINotification] Slack notification failed:', error);
      return false;
    }
  }

  /**
   * Send notification when credits are depleted
   */
  async notifyCreditsExhausted(organizationId: string): Promise<void> {
    const admins = await prisma.user.findMany({
      where: {
        organizationId,
        role: 'org_admin',
      },
      select: { id: true },
    });

    await Promise.all(
      admins.map((admin) =>
        prisma.notification.create({
          data: {
            userId: admin.id,
            organizationId,
            type: 'ai_credits_exhausted',
            title: 'AI Credits Exhausted',
            message: 'Your AI credits have been exhausted. Purchase more credits or wait for your monthly reset to continue using AI features.',
            link: '/settings/billing/credits',
          },
        })
      )
    );

    await this.sendSlackNotification(
      organizationId,
      'ai_credits_exhausted',
      'AI Credits Exhausted',
      '⚠️ Your organization has run out of AI credits.\n\nPurchase additional credits or wait for your monthly reset to continue using AI features.'
    );
  }

  /**
   * Send notification when credits are purchased
   */
  async notifyCreditsPurchased(
    organizationId: string,
    credits: number,
    newBalance: number
  ): Promise<void> {
    const admins = await prisma.user.findMany({
      where: {
        organizationId,
        role: 'org_admin',
      },
      select: { id: true },
    });

    await Promise.all(
      admins.map((admin) =>
        prisma.notification.create({
          data: {
            userId: admin.id,
            organizationId,
            type: 'ai_credits_purchased',
            title: 'AI Credits Purchased',
            message: `${credits.toLocaleString()} AI credits have been added to your account. New balance: ${newBalance.toLocaleString()} credits.`,
            link: '/settings/billing/credits',
          },
        })
      )
    );
  }

  /**
   * Send notification when monthly credits are reset
   */
  async notifyCreditsReset(
    organizationId: string,
    newCredits: number,
    previousBalance: number
  ): Promise<void> {
    const admins = await prisma.user.findMany({
      where: {
        organizationId,
        role: 'org_admin',
      },
      select: { id: true },
    });

    await Promise.all(
      admins.map((admin) =>
        prisma.notification.create({
          data: {
            userId: admin.id,
            organizationId,
            type: 'ai_credits_reset',
            title: 'Monthly AI Credits Reset',
            message: `Your AI credits have been reset to ${newCredits.toLocaleString()} for the new billing period.`,
            link: '/settings/billing/credits',
          },
        })
      )
    );

    await this.sendSlackNotification(
      organizationId,
      'ai_credits_reset',
      'Monthly AI Credits Reset',
      `✅ Your monthly AI credits have been reset.\n\n• New balance: ${newCredits.toLocaleString()} credits\n• Previous balance: ${previousBalance.toLocaleString()} credits`
    );
  }

  /**
   * Get current usage info for an organization
   */
  async getUsageInfo(organizationId: string): Promise<CreditUsageInfo | null> {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        aiCreditsBalance: true,
        subscription: {
          select: {
            package: {
              select: {
                monthlyAiCredits: true,
              },
            },
          },
        },
      },
    });

    if (!org?.subscription?.package) {
      return null;
    }

    const monthlyAllowance = org.subscription.package.monthlyAiCredits;
    const usedCredits = monthlyAllowance - org.aiCreditsBalance;
    const usagePercent = monthlyAllowance > 0 ? Math.round((usedCredits / monthlyAllowance) * 100) : 0;

    return {
      organizationId: org.id,
      currentBalance: org.aiCreditsBalance,
      monthlyAllowance,
      usedCredits,
      usagePercent,
    };
  }
}

export const aiNotificationService = new AINotificationService();
export default aiNotificationService;
