import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Create test frameworks
  const frameworks = [
    {
      name: 'EU AI Act',
      slug: 'eu-ai-act',
      version: '1.0',
      description: 'European Union Artificial Intelligence Act',
      isActive: true,
    },
    {
      name: 'ISO 42001',
      slug: 'iso-42001',
      version: '2023',
      description: 'AI Management System Standard',
      isActive: true,
    },
    {
      name: 'NIST AI RMF',
      slug: 'nist-ai-rmf',
      version: '1.0',
      description: 'NIST AI Risk Management Framework',
      isActive: true,
    },
  ];

  for (const fw of frameworks) {
    await prisma.framework.upsert({
      where: { slug: fw.slug },
      update: {},
      create: fw,
    });
    console.log(`Created/updated framework: ${fw.name}`);
  }

  console.log('Frameworks seeded successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
