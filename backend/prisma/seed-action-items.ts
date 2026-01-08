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

  // Get a user from the organization for assignment
  const user = await prisma.user.findFirst({
    where: { organizationId: org.id },
  });

  // Get risks for this organization
  const risks = await prisma.risk.findMany({
    where: { organizationId: org.id },
    take: 4,
  });

  if (risks.length === 0) {
    console.error('No risks found. Run seed-test-risks.ts first.');
    process.exit(1);
  }

  console.log(`Found ${risks.length} risks`);

  // Create action items with various statuses and due dates
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const twoDaysAgo = new Date(now);
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextWeek = new Date(now);
  nextWeek.setDate(nextWeek.getDate() + 7);

  const actionItems = [
    {
      riskId: risks[0].id,
      title: 'Implement bias testing framework',
      description: 'Set up automated testing for bias detection in model outputs',
      status: 'open',
      dueDate: twoDaysAgo, // Overdue
      assigneeId: user?.id,
    },
    {
      riskId: risks[0].id,
      title: 'Document fairness metrics',
      description: 'Create documentation for fairness metrics used in evaluation',
      status: 'in_progress',
      dueDate: yesterday, // Overdue
      assigneeId: user?.id,
    },
    {
      riskId: risks[1]?.id || risks[0].id,
      title: 'Review data access controls',
      description: 'Audit current data access permissions',
      status: 'open',
      dueDate: tomorrow, // Due tomorrow
      assigneeId: null,
    },
    {
      riskId: risks[1]?.id || risks[0].id,
      title: 'Implement encryption at rest',
      description: 'Add encryption for sensitive training data',
      status: 'in_progress',
      dueDate: nextWeek, // Due next week
      assigneeId: user?.id,
    },
    {
      riskId: risks[2]?.id || risks[0].id,
      title: 'Update model version documentation',
      description: null,
      status: 'open',
      dueDate: null, // No due date
      assigneeId: null,
    },
  ];

  for (const item of actionItems) {
    if (!item.riskId) continue;

    const existing = await prisma.riskActionItem.findFirst({
      where: {
        riskId: item.riskId,
        title: item.title,
      },
    });

    if (existing) {
      console.log(`Action item already exists: ${item.title}`);
      continue;
    }

    await prisma.riskActionItem.create({
      data: {
        riskId: item.riskId,
        title: item.title,
        description: item.description,
        status: item.status as any,
        dueDate: item.dueDate,
        assigneeId: item.assigneeId,
      },
    });
    console.log(`Created action item: ${item.title} (Due: ${item.dueDate?.toLocaleDateString() || 'No date'})`);
  }

  console.log('Action items seeded successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
