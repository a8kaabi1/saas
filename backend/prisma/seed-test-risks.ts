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

  // Create test risks with different severity levels
  // riskScore = likelihood_value * impact_value (low=1, medium=2, high=3)
  // Critical: 9 (high * high)
  // High: 6 (high * medium or medium * high)
  // Medium: 4 (medium * medium) or 3 (low * high / high * low)
  // Low: 1-2 (low * low / low * medium / medium * low)

  // RiskCategory enum values: data_privacy, bias_fairness, security, legal, operational, reputational
  const risks = [
    {
      title: 'Critical: AI bias in hiring decisions',
      description: 'Machine learning model shows discriminatory patterns',
      category: 'bias_fairness',
      likelihood: 'high',
      impact: 'high',
      riskScore: 9,
      status: 'open',
    },
    {
      title: 'Critical: Data breach vulnerability',
      description: 'Personal data exposure risk in AI training pipeline',
      category: 'security',
      likelihood: 'high',
      impact: 'high',
      riskScore: 9,
      status: 'open',
    },
    {
      title: 'High: Model accuracy degradation',
      description: 'Production model drift detected',
      category: 'operational',
      likelihood: 'high',
      impact: 'medium',
      riskScore: 6,
      status: 'open',
    },
    {
      title: 'High: Regulatory non-compliance',
      description: 'Missing documentation for EU AI Act',
      category: 'legal',
      likelihood: 'medium',
      impact: 'high',
      riskScore: 6,
      status: 'in_evaluation',
    },
    {
      title: 'Medium: Third-party API dependency',
      description: 'External service availability concerns',
      category: 'operational',
      likelihood: 'medium',
      impact: 'medium',
      riskScore: 4,
      status: 'open',
    },
    {
      title: 'Medium: Insufficient model explainability',
      description: 'Black box AI decisions lacking transparency',
      category: 'bias_fairness',
      likelihood: 'high',
      impact: 'low',
      riskScore: 3,
      status: 'mitigating',
    },
    {
      title: 'Low: Minor documentation gaps',
      description: 'Some model cards incomplete',
      category: 'legal',
      likelihood: 'low',
      impact: 'medium',
      riskScore: 2,
      status: 'open',
    },
    {
      title: 'Low: Training data freshness',
      description: 'Dataset may be slightly outdated',
      category: 'operational',
      likelihood: 'low',
      impact: 'low',
      riskScore: 1,
      status: 'open',
    },
  ];

  for (const risk of risks) {
    const existing = await prisma.risk.findFirst({
      where: {
        organizationId: org.id,
        title: risk.title,
      },
    });

    if (existing) {
      console.log(`Risk already exists: ${risk.title}`);
      continue;
    }

    await prisma.risk.create({
      data: {
        organizationId: org.id,
        title: risk.title,
        description: risk.description,
        category: risk.category as any,
        likelihood: risk.likelihood as any,
        impact: risk.impact as any,
        riskScore: risk.riskScore,
        status: risk.status as any,
        // Add an overdue risk for testing
        dueDate: risk.title.includes('Critical: AI bias')
          ? new Date('2025-12-01') // past date for overdue
          : null,
      },
    });
    console.log(`Created risk: ${risk.title} (Score: ${risk.riskScore})`);
  }

  console.log('Test risks seeded successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
