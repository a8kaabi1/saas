import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middleware/auth';
import Stripe from 'stripe';

const router = Router();
const prisma = new PrismaClient();

// Initialize Stripe with test key fallback for development
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_demo', {
  apiVersion: '2023-10-16',
});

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

    // Calculate days remaining in trial and check if expired
    let daysRemaining = null;
    let isExpired = false;

    if (subscription.status === 'trial' && subscription.trialEndsAt) {
      const now = new Date();
      const trialEnd = new Date(subscription.trialEndsAt);
      const diffTime = trialEnd.getTime() - now.getTime();
      daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (daysRemaining <= 0) {
        isExpired = true;
        daysRemaining = 0;
      }
    }

    // Also mark as expired if subscription status is cancelled or expired
    if (subscription.status === 'cancelled' || subscription.status === 'expired') {
      isExpired = true;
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
        isExpired,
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

// Create checkout session for subscription upgrade
router.post('/checkout', authenticate, async (req: any, res) => {
  try {
    const { packageId, billingCycle = 'monthly' } = req.body;

    if (!packageId) {
      return res.status(400).json({ message: 'Package ID is required' });
    }

    // Get the target package
    const targetPackage = await prisma.package.findUnique({
      where: { id: packageId },
    });

    if (!targetPackage) {
      return res.status(404).json({ message: 'Package not found' });
    }

    // Get organization and user details
    const organization = await prisma.organization.findUnique({
      where: { id: req.user.organizationId },
    });

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!organization || !user) {
      return res.status(404).json({ message: 'Organization or user not found' });
    }

    // Calculate price based on billing cycle
    const price = billingCycle === 'yearly'
      ? targetPackage.priceYearly
      : targetPackage.priceMonthly;

    // In development without real Stripe keys, return mock checkout URL
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    const isInvalidKey = !stripeKey || stripeKey === 'sk_test_demo' || stripeKey.includes('your_stripe');
    if (isInvalidKey) {
      return res.json({
        checkoutUrl: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/billing/checkout-success?session_id=mock_session_${Date.now()}`,
        sessionId: `mock_session_${Date.now()}`,
        mode: 'mock',
        package: {
          name: targetPackage.name,
          price: price,
          billingCycle,
        },
      });
    }

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'subscription',
      customer_email: user.email,
      client_reference_id: organization.id,
      metadata: {
        organizationId: organization.id,
        packageId: targetPackage.id,
        billingCycle,
      },
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${targetPackage.name} Plan`,
              description: `AuditAI ${targetPackage.name} subscription`,
            },
            unit_amount: Math.round(price * 100), // Stripe expects cents
            recurring: {
              interval: billingCycle === 'yearly' ? 'year' : 'month',
            },
          },
          quantity: 1,
        },
      ],
      success_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/settings/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/settings/billing?checkout=cancelled`,
    });

    res.json({
      checkoutUrl: session.url,
      sessionId: session.id,
      mode: 'live',
      package: {
        name: targetPackage.name,
        price: price,
        billingCycle,
      },
    });
  } catch (error) {
    console.error('Create checkout session error:', error);
    res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

// Get available packages for upgrade
router.get('/packages', authenticate, async (req: any, res) => {
  try {
    const packages = await prisma.package.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    res.json({ packages });
  } catch (error) {
    console.error('Get packages error:', error);
    res.status(500).json({ error: 'Failed to get packages' });
  }
});

export default router;
