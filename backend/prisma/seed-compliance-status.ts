import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Get the limitstest organization
  const org = await prisma.organization.findFirst({
    where: { name: 'Limits Test Org' },
  });

  if (!org) {
    console.error('Limits Test Org not found. Run limitstest user seed first.');
    process.exit(1);
  }

  console.log(`Found organization: ${org.name} (${org.id})`);

  // Get AI systems for this org
  const aiSystems = await prisma.aiSystem.findMany({
    where: { organizationId: org.id },
  });

  if (aiSystems.length === 0) {
    console.error('No AI systems found for this organization');
    process.exit(1);
  }

  console.log(`Found ${aiSystems.length} AI systems`);

  // Get frameworks
  const frameworks = await prisma.framework.findMany({
    where: { isActive: true },
  });

  if (frameworks.length === 0) {
    console.error('No frameworks found');
    process.exit(1);
  }

  console.log(`Found ${frameworks.length} frameworks`);

  // Create varied compliance statuses
  // ComplianceStatus enum: not_assessed, in_progress, compliant, non_compliant
  const statuses = ['compliant', 'non_compliant', 'in_progress', 'not_assessed'];

  for (let i = 0; i < aiSystems.length; i++) {
    const aiSystem = aiSystems[i];
    for (let j = 0; j < frameworks.length; j++) {
      const framework = frameworks[j];

      // Assign different statuses based on position to create a varied heatmap
      let status: string;
      if (i === 0 && j === 0) {
        status = 'compliant';
      } else if (i === 0 && j === 1) {
        status = 'in_progress';
      } else if (i === 0 && j === 2) {
        status = 'non_compliant';
      } else if (i === 1 && j === 0) {
        status = 'in_progress';
      } else if (i === 1 && j === 1) {
        status = 'compliant';
      } else if (i === 1 && j === 2) {
        status = 'not_assessed';
      } else {
        status = statuses[(i + j) % statuses.length];
      }

      // Upsert the compliance status
      await prisma.aiSystemFramework.upsert({
        where: {
          aiSystemId_frameworkId: {
            aiSystemId: aiSystem.id,
            frameworkId: framework.id,
          },
        },
        update: {
          complianceStatus: status as any,
          lastAssessedAt: status !== 'not_assessed' ? new Date() : null,
        },
        create: {
          aiSystemId: aiSystem.id,
          frameworkId: framework.id,
          complianceStatus: status as any,
          lastAssessedAt: status !== 'not_assessed' ? new Date() : null,
        },
      });

      console.log(`Set ${aiSystem.name} + ${framework.name} = ${status}`);
    }
  }

  console.log('Compliance statuses seeded successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
