import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// AI features available per package tier
const AI_FEATURES = {
  basic: ['scoring', 'classification'],
  standard: ['scoring', 'classification', 'evidence_analysis'],
  professional: ['scoring', 'classification', 'evidence_analysis', 'remediation'],
  enterprise: ['scoring', 'classification', 'evidence_analysis', 'remediation', 'prediction', 'report_generation'],
};

async function main() {
  console.log('Updating packages with AI credit limits...\n');

  // Essential: 500 credits/month, basic AI features
  const essential = await prisma.package.update({
    where: { slug: 'essential' },
    data: {
      monthlyAiCredits: 500,
      aiFeatures: AI_FEATURES.basic,
    },
  });
  console.log(`✓ Essential: ${essential.monthlyAiCredits} credits/mo, features: ${(essential.aiFeatures as string[]).join(', ')}`);

  // Standard: 2,000 credits/month
  const standard = await prisma.package.update({
    where: { slug: 'standard' },
    data: {
      monthlyAiCredits: 2000,
      aiFeatures: AI_FEATURES.standard,
    },
  });
  console.log(`✓ Standard: ${standard.monthlyAiCredits} credits/mo, features: ${(standard.aiFeatures as string[]).join(', ')}`);

  // Professional: 5,000 credits/month (if exists)
  try {
    const professional = await prisma.package.update({
      where: { slug: 'professional' },
      data: {
        monthlyAiCredits: 5000,
        aiFeatures: AI_FEATURES.professional,
      },
    });
    console.log(`✓ Professional: ${professional.monthlyAiCredits} credits/mo, features: ${(professional.aiFeatures as string[]).join(', ')}`);
  } catch {
    console.log('  Professional package not found, skipping...');
  }

  // Comprehensive: 10,000 credits/month
  try {
    const comprehensive = await prisma.package.update({
      where: { slug: 'comprehensive' },
      data: {
        monthlyAiCredits: 10000,
        aiFeatures: AI_FEATURES.professional,
      },
    });
    console.log(`✓ Comprehensive: ${comprehensive.monthlyAiCredits} credits/mo, features: ${(comprehensive.aiFeatures as string[]).join(', ')}`);
  } catch {
    console.log('  Comprehensive package not found, skipping...');
  }

  // Enterprise: Unlimited (represented by -1 or very high number)
  // Using 999999 to represent unlimited - middleware checks for enterprise slug
  const enterprise = await prisma.package.update({
    where: { slug: 'enterprise' },
    data: {
      monthlyAiCredits: 999999, // Effectively unlimited
      aiFeatures: AI_FEATURES.enterprise,
    },
  });
  console.log(`✓ Enterprise: UNLIMITED credits/mo, features: ${(enterprise.aiFeatures as string[]).join(', ')}`);

  console.log('\n✅ Package AI credits updated successfully!');
  console.log('\nSummary:');
  console.log('─────────────────────────────────────────────');
  console.log('| Package       | Credits/Mo | AI Features   |');
  console.log('─────────────────────────────────────────────');
  console.log('| Essential     |        500 | Basic         |');
  console.log('| Standard      |      2,000 | Standard      |');
  console.log('| Professional  |      5,000 | Professional  |');
  console.log('| Comprehensive |     10,000 | Professional  |');
  console.log('| Enterprise    |  Unlimited | All Features  |');
  console.log('─────────────────────────────────────────────');
}

main()
  .catch((e) => {
    console.error('Error updating packages:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
