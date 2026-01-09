import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Get the "Limits Test Org" subscription
  const subscription = await prisma.subscription.findFirst({
    where: {
      organization: {
        name: 'Limits Test Org',
      },
    },
    include: { organization: true, package: true },
  });

  if (!subscription) {
    console.log('No subscription found for Limits Test Org');
    return;
  }

  // Generate invoice number
  const invoiceNumber = `INV-${Date.now()}`;

  // Create test invoice
  const invoice = await prisma.invoice.create({
    data: {
      subscriptionId: subscription.id,
      invoiceNumber,
      status: 'paid',
      amount: Math.round(Number(subscription.package.priceMonthly) * 100), // Convert to cents
      currency: 'usd',
      description: 'Monthly Subscription',
      periodStart: new Date('2026-01-01'),
      periodEnd: new Date('2026-01-31'),
      paidAt: new Date(),
    },
  });

  console.log(`Created invoice: ${invoice.invoiceNumber} for ${subscription.organization.name}`);
  console.log(`Invoice ID: ${invoice.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
