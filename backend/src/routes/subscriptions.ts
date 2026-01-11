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
        scheduledPackage: true,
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
          sortOrder: subscription.package.sortOrder,
        },
        scheduledPackage: subscription.scheduledPackage ? {
          id: subscription.scheduledPackage.id,
          name: subscription.scheduledPackage.name,
          slug: subscription.scheduledPackage.slug,
          priceMonthly: subscription.scheduledPackage.priceMonthly,
          effectiveDate: subscription.currentPeriodEnd,
        } : null,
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

    // In development without real Stripe keys, update subscription directly and redirect
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    const isInvalidKey = !stripeKey || stripeKey === 'sk_test_demo' || stripeKey.includes('your_stripe');
    if (isInvalidKey) {
      // Update the subscription directly for mock mode
      const now = new Date();
      const periodEnd = new Date(now);
      periodEnd.setMonth(periodEnd.getMonth() + (billingCycle === 'yearly' ? 12 : 1));

      await prisma.subscription.upsert({
        where: { organizationId: req.user.organizationId },
        create: {
          organizationId: req.user.organizationId,
          packageId: targetPackage.id,
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
        update: {
          packageId: targetPackage.id,
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          trialEndsAt: null, // Clear trial when upgrading
        },
      });

      // Create a mock invoice
      await prisma.invoice.create({
        data: {
          subscriptionId: (await prisma.subscription.findUnique({ where: { organizationId: req.user.organizationId } }))!.id,
          stripeInvoiceId: `mock_inv_${Date.now()}`,
          invoiceNumber: `INV-${Date.now()}`,
          status: 'paid',
          amount: Math.round(price * 100), // Store in cents
          currency: 'usd',
          description: `${targetPackage.name} Plan - ${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} Subscription`,
          periodStart: now,
          periodEnd: periodEnd,
          paidAt: now,
        },
      });

      return res.json({
        checkoutUrl: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/settings/billing?checkout=success&session_id=mock_session_${Date.now()}`,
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

// Schedule a downgrade to a lower tier (takes effect at period end)
router.post('/downgrade', authenticate, async (req: any, res) => {
  try {
    const { packageId } = req.body;

    if (!packageId) {
      return res.status(400).json({ message: 'Package ID is required' });
    }

    // Get current subscription
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user.organizationId },
      include: { package: true },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'No subscription found' });
    }

    // Get the target package
    const targetPackage = await prisma.package.findUnique({
      where: { id: packageId },
    });

    if (!targetPackage) {
      return res.status(404).json({ message: 'Package not found' });
    }

    // Verify this is actually a downgrade (lower price)
    const currentPrice = Number(subscription.package.priceMonthly);
    const targetPrice = Number(targetPackage.priceMonthly);

    if (targetPrice >= currentPrice) {
      return res.status(400).json({
        message: 'This is not a downgrade. Use the upgrade endpoint instead.',
      });
    }

    // Calculate proration (remaining days value)
    const now = new Date();
    const periodEnd = new Date(subscription.currentPeriodEnd);
    const periodStart = new Date(subscription.currentPeriodStart);
    const totalDays = Math.ceil((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24));
    const remainingDays = Math.max(0, Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    const prorationCredit = Math.round(((currentPrice - targetPrice) / totalDays) * remainingDays * 100) / 100;

    // Schedule the downgrade for period end
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        scheduledPackageId: targetPackage.id,
      },
    });

    res.json({
      success: true,
      downgrade: {
        currentPackage: subscription.package.name,
        newPackage: targetPackage.name,
        effectiveDate: subscription.currentPeriodEnd,
        remainingDays,
        prorationCredit,
        message: `Your plan will change to ${targetPackage.name} on ${periodEnd.toLocaleDateString()}`,
      },
    });
  } catch (error) {
    console.error('Schedule downgrade error:', error);
    res.status(500).json({ error: 'Failed to schedule downgrade' });
  }
});

// Cancel scheduled downgrade
router.delete('/downgrade', authenticate, async (req: any, res) => {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user.organizationId },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'No subscription found' });
    }

    if (!subscription.scheduledPackageId) {
      return res.status(400).json({ message: 'No scheduled downgrade to cancel' });
    }

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        scheduledPackageId: null,
      },
    });

    res.json({
      success: true,
      message: 'Scheduled downgrade has been cancelled',
    });
  } catch (error) {
    console.error('Cancel downgrade error:', error);
    res.status(500).json({ error: 'Failed to cancel downgrade' });
  }
});

// Cancel subscription (set to cancel at period end)
router.post('/cancel', authenticate, async (req: any, res) => {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user.organizationId },
      include: { package: true },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'No subscription found' });
    }

    if (subscription.cancelAtPeriodEnd) {
      return res.status(400).json({ message: 'Subscription is already scheduled for cancellation' });
    }

    // Set cancelAtPeriodEnd flag
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        cancelAtPeriodEnd: true,
      },
    });

    res.json({
      success: true,
      cancellation: {
        effectiveDate: subscription.currentPeriodEnd,
        dataRetentionDays: 30,
        message: `Your subscription will be cancelled on ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}. Your data will be retained for 30 days after cancellation.`,
      },
    });
  } catch (error) {
    console.error('Cancel subscription error:', error);
    res.status(500).json({ error: 'Failed to cancel subscription' });
  }
});

// Reactivate cancelled subscription
router.post('/reactivate', authenticate, async (req: any, res) => {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user.organizationId },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'No subscription found' });
    }

    if (!subscription.cancelAtPeriodEnd) {
      return res.status(400).json({ message: 'Subscription is not scheduled for cancellation' });
    }

    // Clear cancelAtPeriodEnd flag
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        cancelAtPeriodEnd: false,
      },
    });

    res.json({
      success: true,
      message: 'Your subscription has been reactivated',
    });
  } catch (error) {
    console.error('Reactivate subscription error:', error);
    res.status(500).json({ error: 'Failed to reactivate subscription' });
  }
});

// Get invoice history for the organization
router.get('/invoices', authenticate, async (req: any, res) => {
  try {
    // Get the subscription for this organization
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user.organizationId },
    });

    if (!subscription) {
      return res.json({ invoices: [] });
    }

    const invoices = await prisma.invoice.findMany({
      where: { subscriptionId: subscription.id },
      orderBy: { createdAt: 'desc' },
      include: {
        subscription: {
          include: {
            package: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    res.json({
      invoices: invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        status: inv.status,
        amount: inv.amount,
        currency: inv.currency,
        description: inv.description,
        periodStart: inv.periodStart,
        periodEnd: inv.periodEnd,
        pdfUrl: inv.pdfUrl,
        hostedInvoiceUrl: inv.hostedInvoiceUrl,
        paidAt: inv.paidAt,
        createdAt: inv.createdAt,
        packageName: inv.subscription.package.name,
      })),
    });
  } catch (error) {
    console.error('Get invoices error:', error);
    res.status(500).json({ error: 'Failed to get invoices' });
  }
});

// Download invoice PDF (generates a simple PDF for non-Stripe invoices)
router.get('/invoices/:id/download', authenticate, async (req: any, res) => {
  try {
    const { id } = req.params;

    // Get the subscription for this organization
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user.organizationId },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'No subscription found' });
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        id,
        subscriptionId: subscription.id,
      },
      include: {
        subscription: {
          include: {
            package: true,
            organization: true,
          },
        },
      },
    });

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    // If Stripe URL exists, redirect to it
    if (invoice.pdfUrl) {
      return res.redirect(invoice.pdfUrl);
    }

    // Generate a simple HTML invoice that can be printed as PDF
    const organization = invoice.subscription.organization;
    const pkg = invoice.subscription.package;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <title>Invoice ${invoice.invoiceNumber}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 40px; max-width: 800px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; margin-bottom: 40px; }
    .logo { font-size: 24px; font-weight: bold; color: #2563eb; }
    .invoice-title { font-size: 32px; color: #333; }
    .invoice-meta { text-align: right; color: #666; }
    .addresses { display: flex; justify-content: space-between; margin-bottom: 40px; }
    .address { width: 45%; }
    .address h3 { margin-bottom: 8px; color: #333; }
    .address p { margin: 4px 0; color: #666; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 40px; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #eee; }
    th { background: #f8f9fa; font-weight: 600; }
    .total-row { font-weight: bold; font-size: 18px; }
    .status { display: inline-block; padding: 4px 12px; border-radius: 4px; font-size: 12px; text-transform: uppercase; }
    .status.paid { background: #d1fae5; color: #065f46; }
    .status.open { background: #fef3c7; color: #92400e; }
    .footer { text-align: center; color: #999; font-size: 12px; margin-top: 40px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo">AuditAI</div>
      <div class="invoice-title">INVOICE</div>
    </div>
    <div class="invoice-meta">
      <p><strong>Invoice Number:</strong> ${invoice.invoiceNumber}</p>
      <p><strong>Date:</strong> ${new Date(invoice.createdAt).toLocaleDateString()}</p>
      <p><strong>Status:</strong> <span class="status ${invoice.status}">${invoice.status.toUpperCase()}</span></p>
    </div>
  </div>

  <div class="addresses">
    <div class="address">
      <h3>From:</h3>
      <p><strong>AuditAI Inc.</strong></p>
      <p>AI Compliance Solutions</p>
      <p>contact@auditai.com</p>
    </div>
    <div class="address">
      <h3>Bill To:</h3>
      <p><strong>${organization.name}</strong></p>
      <p>${organization.country || ''}</p>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th>Period</th>
        <th>Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${pkg.name} Plan - ${invoice.description || 'Monthly Subscription'}</td>
        <td>${new Date(invoice.periodStart).toLocaleDateString()} - ${new Date(invoice.periodEnd).toLocaleDateString()}</td>
        <td>$${(Number(invoice.amount) / 100).toFixed(2)} ${invoice.currency.toUpperCase()}</td>
      </tr>
      <tr class="total-row">
        <td colspan="2">Total</td>
        <td>$${(Number(invoice.amount) / 100).toFixed(2)} ${invoice.currency.toUpperCase()}</td>
      </tr>
    </tbody>
  </table>

  ${invoice.paidAt ? `<p><strong>Paid on:</strong> ${new Date(invoice.paidAt).toLocaleDateString()}</p>` : ''}

  <div class="footer">
    <p>Thank you for your business!</p>
    <p>Generated by AuditAI - AI-Powered Compliance Audit Platform</p>
  </div>
</body>
</html>
    `;

    res.setHeader('Content-Type', 'text/html');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${invoice.invoiceNumber}.html"`);
    res.send(html);
  } catch (error) {
    console.error('Download invoice error:', error);
    res.status(500).json({ error: 'Failed to download invoice' });
  }
});

// Create Stripe customer portal session for managing payment methods
router.post('/portal', authenticate, async (req: any, res) => {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user.organizationId },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'No subscription found' });
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    const isInvalidKey = !stripeKey || stripeKey === 'sk_test_demo' || stripeKey.includes('your_stripe');

    // In development mode without real Stripe keys, return mock portal URL
    if (isInvalidKey) {
      return res.json({
        portalUrl: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/settings/billing?portal=mock`,
        mode: 'mock',
        message: 'Payment method management is not available in demo mode. In production, this would redirect to Stripe Customer Portal.',
      });
    }

    // Production: create real Stripe customer portal session
    if (!subscription.stripeCustomerId) {
      return res.status(400).json({ message: 'No Stripe customer associated with this subscription' });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: subscription.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/settings/billing`,
    });

    res.json({
      portalUrl: session.url,
      mode: 'live',
    });
  } catch (error) {
    console.error('Create portal session error:', error);
    res.status(500).json({ error: 'Failed to create portal session' });
  }
});

// Stripe webhook endpoint - handle subscription events
// Note: This should be registered WITHOUT body-parser JSON middleware for raw body access
// In index.ts: app.use('/api/subscriptions/webhook', express.raw({ type: 'application/json' }));
router.post('/webhook', async (req: any, res) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  // In development mode without webhook secret, accept all events
  if (!webhookSecret || webhookSecret === 'whsec_test') {
    console.log('Stripe webhook: Running in development mode without signature verification');

    try {
      let event;
      // Handle both raw body and parsed JSON
      if (typeof req.body === 'string') {
        event = JSON.parse(req.body);
      } else if (Buffer.isBuffer(req.body)) {
        event = JSON.parse(req.body.toString());
      } else {
        event = req.body;
      }

      await handleStripeEvent(event);
      return res.json({ received: true });
    } catch (error) {
      console.error('Webhook error:', error);
      return res.status(400).json({ error: 'Webhook processing failed' });
    }
  }

  // Production: verify webhook signature
  const signature = req.headers['stripe-signature'];

  if (!signature) {
    return res.status(400).json({ error: 'Missing stripe-signature header' });
  }

  try {
    const event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      webhookSecret
    );

    await handleStripeEvent(event);
    res.json({ received: true });
  } catch (error: any) {
    console.error('Webhook signature verification failed:', error.message);
    res.status(400).json({ error: 'Webhook signature verification failed' });
  }
});

// Handle Stripe events
async function handleStripeEvent(event: any) {
  console.log(`Stripe webhook: Received event ${event.type}`);

  switch (event.type) {
    case 'customer.subscription.updated': {
      const subscription = event.data.object;
      await handleSubscriptionUpdated(subscription);
      break;
    }
    case 'customer.subscription.deleted': {
      const subscription = event.data.object;
      await handleSubscriptionDeleted(subscription);
      break;
    }
    case 'invoice.paid': {
      const invoice = event.data.object;
      await handleInvoicePaid(invoice);
      break;
    }
    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      await handleInvoicePaymentFailed(invoice);
      break;
    }
    case 'checkout.session.completed': {
      const session = event.data.object;
      await handleCheckoutCompleted(session);
      break;
    }
    default:
      console.log(`Stripe webhook: Unhandled event type ${event.type}`);
  }
}

async function handleSubscriptionUpdated(stripeSubscription: any) {
  const { id, status, cancel_at_period_end, current_period_start, current_period_end, metadata } = stripeSubscription;

  // Find subscription by stripe subscription ID
  const subscription = await prisma.subscription.findFirst({
    where: { stripeSubscriptionId: id },
  });

  if (!subscription) {
    console.log(`Stripe webhook: No subscription found for Stripe ID ${id}`);
    return;
  }

  // Map Stripe status to our status
  const statusMap: Record<string, string> = {
    active: 'active',
    past_due: 'past_due',
    canceled: 'canceled',
    unpaid: 'past_due',
    trialing: 'trial',
  };

  const mappedStatus = statusMap[status] || 'active';

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: {
      status: mappedStatus as any,
      cancelAtPeriodEnd: cancel_at_period_end || false,
      currentPeriodStart: new Date(current_period_start * 1000),
      currentPeriodEnd: new Date(current_period_end * 1000),
    },
  });

  console.log(`Stripe webhook: Updated subscription ${subscription.id} to status ${mappedStatus}`);
}

async function handleSubscriptionDeleted(stripeSubscription: any) {
  const { id } = stripeSubscription;

  const subscription = await prisma.subscription.findFirst({
    where: { stripeSubscriptionId: id },
  });

  if (!subscription) {
    console.log(`Stripe webhook: No subscription found for Stripe ID ${id}`);
    return;
  }

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: {
      status: 'canceled',
      cancelAtPeriodEnd: false,
    },
  });

  console.log(`Stripe webhook: Cancelled subscription ${subscription.id}`);
}

async function handleInvoicePaid(stripeInvoice: any) {
  const { id, subscription, amount_paid, currency, invoice_pdf, hosted_invoice_url, number, period_start, period_end } = stripeInvoice;

  // Find subscription by stripe subscription ID
  const dbSubscription = await prisma.subscription.findFirst({
    where: { stripeSubscriptionId: subscription },
  });

  if (!dbSubscription) {
    console.log(`Stripe webhook: No subscription found for invoice`);
    return;
  }

  // Create or update invoice
  await prisma.invoice.upsert({
    where: { stripeInvoiceId: id },
    create: {
      subscriptionId: dbSubscription.id,
      stripeInvoiceId: id,
      invoiceNumber: number || `INV-${Date.now()}`,
      status: 'paid',
      amount: amount_paid,
      currency: currency || 'usd',
      periodStart: new Date(period_start * 1000),
      periodEnd: new Date(period_end * 1000),
      pdfUrl: invoice_pdf,
      hostedInvoiceUrl: hosted_invoice_url,
      paidAt: new Date(),
    },
    update: {
      status: 'paid',
      pdfUrl: invoice_pdf,
      hostedInvoiceUrl: hosted_invoice_url,
      paidAt: new Date(),
    },
  });

  // Update subscription status to active if it was past_due
  if (dbSubscription.status === 'past_due') {
    await prisma.subscription.update({
      where: { id: dbSubscription.id },
      data: { status: 'active' },
    });
  }

  console.log(`Stripe webhook: Recorded paid invoice ${number}`);
}

async function handleInvoicePaymentFailed(stripeInvoice: any) {
  const { subscription } = stripeInvoice;

  const dbSubscription = await prisma.subscription.findFirst({
    where: { stripeSubscriptionId: subscription },
  });

  if (!dbSubscription) {
    return;
  }

  // Mark subscription as past_due
  await prisma.subscription.update({
    where: { id: dbSubscription.id },
    data: { status: 'past_due' },
  });

  console.log(`Stripe webhook: Marked subscription ${dbSubscription.id} as past_due due to payment failure`);
}

async function handleCheckoutCompleted(session: any) {
  const { client_reference_id, subscription: stripeSubscriptionId, metadata } = session;

  if (!client_reference_id || !stripeSubscriptionId) {
    console.log('Stripe webhook: Missing data in checkout session');
    return;
  }

  const organizationId = client_reference_id;
  const packageId = metadata?.packageId;

  if (!packageId) {
    console.log('Stripe webhook: Missing packageId in session metadata');
    return;
  }

  // Update subscription with Stripe IDs
  await prisma.subscription.upsert({
    where: { organizationId },
    create: {
      organizationId,
      packageId,
      stripeSubscriptionId,
      status: 'active',
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days default
    },
    update: {
      packageId,
      stripeSubscriptionId,
      status: 'active',
      trialEndsAt: null,
    },
  });

  console.log(`Stripe webhook: Updated subscription for org ${organizationId} after checkout`);
}

export default router;
