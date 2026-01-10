import { Router, Request, Response } from 'express';
import Stripe from 'stripe';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';
import { aiUsageService } from '../services/aiUsageService';
import { AiCreditTransactionType } from '@prisma/client';

const router = Router();

// Initialize Stripe
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_demo', {
  apiVersion: '2023-10-16',
});

// Credit pack options
const CREDIT_PACKS = [
  { id: 'pack_500', credits: 500, priceUsd: 5, name: 'Starter Pack' },
  { id: 'pack_2000', credits: 2000, priceUsd: 18, name: 'Standard Pack', popular: true },
  { id: 'pack_5000', credits: 5000, priceUsd: 40, name: 'Professional Pack' },
  { id: 'pack_15000', credits: 15000, priceUsd: 100, name: 'Enterprise Pack' },
];

// GET /api/ai-credits/balance - Get current credit balance
router.get('/balance', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const organization = await prisma.organization.findUnique({
      where: { id: req.user.organizationId },
      select: {
        aiCreditsBalance: true,
        subscription: {
          select: {
            package: {
              select: {
                name: true,
                slug: true,
                monthlyAiCredits: true,
                aiFeatures: true,
              },
            },
          },
        },
      },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    const packageInfo = organization.subscription?.package;
    const isUnlimited = packageInfo?.slug === 'enterprise' || packageInfo?.slug === 'enterprise-annual';

    res.json({
      balance: organization.aiCreditsBalance,
      isUnlimited,
      package: {
        name: packageInfo?.name || 'Essential',
        monthlyCredits: packageInfo?.monthlyAiCredits || 0,
        enabledFeatures: packageInfo?.aiFeatures || [],
      },
    });
  } catch (error) {
    console.error('Get AI credits balance error:', error);
    res.status(500).json({ message: 'Failed to get credit balance' });
  }
});

// GET /api/ai-credits/usage - Get usage summary
router.get('/usage', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { period = '30d' } = req.query;

    // Calculate date range
    const endDate = new Date();
    const startDate = new Date();

    switch (period) {
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(startDate.getDate() - 90);
        break;
      case 'all':
        startDate.setFullYear(2020);
        break;
      default:
        startDate.setDate(startDate.getDate() - 30);
    }

    const summary = await aiUsageService.getUsageSummary(
      req.user.organizationId,
      startDate,
      endDate
    );

    res.json({
      period,
      startDate,
      endDate,
      ...summary,
    });
  } catch (error) {
    console.error('Get AI usage error:', error);
    res.status(500).json({ message: 'Failed to get usage data' });
  }
});

// GET /api/ai-credits/usage/daily - Get daily usage breakdown for trend chart
router.get('/usage/daily', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const days = Math.min(parseInt(req.query.days as string) || 14, 90);
    const dailyUsage = await aiUsageService.getDailyUsage(req.user.organizationId, days);

    res.json({ dailyUsage });
  } catch (error) {
    console.error('Get daily usage error:', error);
    res.status(500).json({ message: 'Failed to get daily usage' });
  }
});

// GET /api/ai-credits/usage/recent - Get recent usage records
router.get('/usage/recent', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const usage = await aiUsageService.getRecentUsage(req.user.organizationId, limit);

    res.json({ usage });
  } catch (error) {
    console.error('Get recent usage error:', error);
    res.status(500).json({ message: 'Failed to get recent usage' });
  }
});

// GET /api/ai-credits/transactions - Get transaction history
router.get('/transactions', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const transactions = await aiUsageService.getTransactionHistory(
      req.user.organizationId,
      limit
    );

    res.json({ transactions });
  } catch (error) {
    console.error('Get transactions error:', error);
    res.status(500).json({ message: 'Failed to get transactions' });
  }
});

// GET /api/ai-credits/packs - Get available credit packs
router.get('/packs', authenticate, async (_req: Request, res: Response) => {
  res.json({ packs: CREDIT_PACKS });
});

// GET /api/ai-credits/pricing - Get model pricing info
router.get('/pricing', authenticate, async (_req: Request, res: Response) => {
  const pricing = aiUsageService.getModelPricing();
  const multipliers = aiUsageService.getFeatureMultipliers();

  res.json({
    creditsPerDollar: 100,
    modelPricing: pricing,
    featureMultipliers: multipliers,
  });
});

// POST /api/ai-credits/purchase - Create checkout session for credit purchase
router.post(
  '/purchase',
  authenticate,
  authorize('org_admin'),
  async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      const { packId } = req.body;

      if (!packId) {
        return res.status(400).json({ message: 'Pack ID is required' });
      }

      const pack = CREDIT_PACKS.find((p) => p.id === packId);
      if (!pack) {
        return res.status(404).json({ message: 'Credit pack not found' });
      }

      // Get organization details
      const organization = await prisma.organization.findUnique({
        where: { id: req.user.organizationId },
        include: {
          subscription: true,
        },
      });

      if (!organization) {
        return res.status(404).json({ message: 'Organization not found' });
      }

      // Check if Stripe is configured
      const stripeKey = process.env.STRIPE_SECRET_KEY;
      const isInvalidKey = !stripeKey || stripeKey === 'sk_test_demo' || stripeKey.includes('your_stripe');

      if (isInvalidKey) {
        // Mock mode: Add credits directly
        const result = await aiUsageService.addCredits(
          req.user.organizationId,
          pack.credits,
          AiCreditTransactionType.purchase,
          `Purchased ${pack.name} (${pack.credits} credits)`,
          `mock_${Date.now()}`
        );

        return res.json({
          success: true,
          mockMode: true,
          creditsAdded: pack.credits,
          newBalance: result.newBalance,
          transactionId: result.transactionId,
        });
      }

      // Create Stripe checkout session
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: `${pack.name} - ${pack.credits} AI Credits`,
                description: `${pack.credits} AI credits for AuditAI`,
              },
              unit_amount: pack.priceUsd * 100, // Stripe uses cents
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `${process.env.FRONTEND_URL}/settings/billing?credits_success=true&pack=${packId}`,
        cancel_url: `${process.env.FRONTEND_URL}/settings/billing?credits_cancelled=true`,
        customer_email: req.user.email,
        metadata: {
          organizationId: req.user.organizationId,
          packId,
          credits: pack.credits.toString(),
          type: 'ai_credits_purchase',
        },
      });

      res.json({
        sessionId: session.id,
        url: session.url,
      });
    } catch (error) {
      console.error('Create credit purchase session error:', error);
      res.status(500).json({ message: 'Failed to create purchase session' });
    }
  }
);

// POST /api/ai-credits/webhook - Stripe webhook for credit purchases
router.post('/webhook', async (req: Request, res: Response) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_CREDITS_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.warn('Stripe credits webhook secret not configured');
    return res.status(400).json({ message: 'Webhook not configured' });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig as string,
      webhookSecret
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return res.status(400).json({ message: 'Webhook signature verification failed' });
  }

  // Handle the event
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;

    // Only process AI credit purchases
    if (session.metadata?.type !== 'ai_credits_purchase') {
      return res.json({ received: true });
    }

    const organizationId = session.metadata?.organizationId;
    const credits = parseInt(session.metadata?.credits || '0');
    const packId = session.metadata?.packId;

    if (!organizationId || !credits) {
      console.error('Invalid webhook metadata:', session.metadata);
      return res.status(400).json({ message: 'Invalid metadata' });
    }

    try {
      const pack = CREDIT_PACKS.find((p) => p.id === packId);
      await aiUsageService.addCredits(
        organizationId,
        credits,
        AiCreditTransactionType.purchase,
        `Purchased ${pack?.name || 'Credit Pack'} (${credits} credits)`,
        session.payment_intent as string
      );

      console.log(`Added ${credits} credits to organization ${organizationId}`);
    } catch (error) {
      console.error('Failed to add credits after payment:', error);
      return res.status(500).json({ message: 'Failed to process payment' });
    }
  }

  res.json({ received: true });
});

// POST /api/ai-credits/grant - Admin endpoint to grant bonus credits
router.post(
  '/grant',
  authenticate,
  authorize('org_admin'),
  async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      const { credits, reason } = req.body;

      if (!credits || typeof credits !== 'number' || credits <= 0) {
        return res.status(400).json({ message: 'Valid credits amount is required' });
      }

      if (credits > 10000) {
        return res.status(400).json({ message: 'Maximum grant is 10,000 credits' });
      }

      const result = await aiUsageService.addCredits(
        req.user.organizationId,
        credits,
        AiCreditTransactionType.bonus,
        reason || 'Bonus credits granted'
      );

      res.json({
        success: true,
        creditsAdded: credits,
        newBalance: result.newBalance,
        transactionId: result.transactionId,
      });
    } catch (error) {
      console.error('Grant credits error:', error);
      res.status(500).json({ message: 'Failed to grant credits' });
    }
  }
);

// GET /api/ai-credits/estimate - Estimate credits for an operation
router.get('/estimate', authenticate, async (req: Request, res: Response) => {
  try {
    const { feature, inputTokens, outputTokens, model } = req.query;

    if (!feature) {
      return res.status(400).json({ message: 'Feature is required' });
    }

    const estimatedCredits = aiUsageService.estimateCredits(
      (model as string) || 'claude-sonnet-4',
      parseInt(inputTokens as string) || 2000,
      parseInt(outputTokens as string) || 500,
      feature as any
    );

    res.json({
      feature,
      model: model || 'claude-sonnet-4',
      estimatedInputTokens: parseInt(inputTokens as string) || 2000,
      estimatedOutputTokens: parseInt(outputTokens as string) || 500,
      estimatedCredits,
    });
  } catch (error) {
    console.error('Estimate credits error:', error);
    res.status(500).json({ message: 'Failed to estimate credits' });
  }
});

export default router;
