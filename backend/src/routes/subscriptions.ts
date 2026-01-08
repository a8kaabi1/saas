import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// Get current subscription for the organization
router.get('/current', authenticate, async (req: any, res) => {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user.organizationId },
      include: {
        package: true,
      },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'No subscription found' });
    }

    // Calculate days remaining in trial
    let daysRemaining = null;
    if (subscription.status === 'trial' && subscription.trialEndsAt) {
      const now = new Date();
      const trialEnd = new Date(subscription.trialEndsAt);
      const diffTime = trialEnd.getTime() - now.getTime();
      daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    }

    res.json({
      subscription: {
        id: subscription.id,
        status: subscription.status,
        trialEndsAt: subscription.trialEndsAt,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        daysRemaining,
        package: {
          id: subscription.package.id,
          name: subscription.package.name,
          slug: subscription.package.slug,
          priceMonthly: subscription.package.priceMonthly,
          priceYearly: subscription.package.priceYearly,
          maxFrameworks: subscription.package.maxFrameworks,
          maxAiSystemsPerAudit: subscription.package.maxAiSystemsPerAudit,
          maxEvidenceFiles: subscription.package.maxEvidenceFiles,
          includesRemediation: subscription.package.includesRemediation,
          includesDedicatedAnalyst: subscription.package.includesDedicatedAnalyst,
        },
      },
    });
  } catch (error) {
    console.error('Get subscription error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
