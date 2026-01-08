import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Add Professional package between Standard and Enterprise
  const professional = await prisma.package.upsert({
    where: { slug: 'professional' },
    update: {},
    create: {
      name: 'Professional',
      slug: 'professional',
      priceMonthly: 599,
      priceYearly: 5990,
      maxFrameworks: 5,
      maxAiSystemsPerAudit: 15,
      maxEvidenceFiles: 200,
      includesRemediation: true,
      includesDedicatedAnalyst: false,
      features: [
        'Up to 5 frameworks',
        'Up to 15 AI systems per audit',
        'Advanced remediation guidance',
        'API access',
        'Priority phone support',
      ],
      isActive: true,
      sortOrder: 3, // Between Standard (2) and Enterprise (4)
    },
  });

  console.log('Created Professional package:', professional.id);

  // Update Enterprise sortOrder to 4
  await prisma.package.update({
    where: { slug: 'enterprise' },
    data: { sortOrder: 4 },
  });

  console.log('Updated Enterprise sortOrder to 4');
  console.log('Professional package seeded successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
