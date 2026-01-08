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

export default router;
