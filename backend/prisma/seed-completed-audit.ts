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

  // Get a user from the organization
  const user = await prisma.user.findFirst({
    where: { organizationId: org.id },
  });

  if (!user) {
    console.error('No user found in organization.');
    process.exit(1);
  }

  // Get an AI system from the organization
  const aiSystem = await prisma.aiSystem.findFirst({
    where: { organizationId: org.id },
  });

  if (!aiSystem) {
    console.error('No AI system found. Create one first.');
    process.exit(1);
  }

  // Get a framework
  const framework = await prisma.framework.findFirst({
    where: { isActive: true },
  });

  if (!framework) {
    console.error('No active framework found. Run seed-frameworks.ts first.');
    process.exit(1);
  }

  // Get or create a package
  const pkg = await prisma.package.findFirst({
    where: { isActive: true },
  });

  if (!pkg) {
    console.error('No active package found.');
    process.exit(1);
  }

  console.log(`Using framework: ${framework.name}`);
  console.log(`Using package: ${pkg.name}`);

  // Create controls for the framework if they don't exist
  const controlsData = [
    {
      frameworkId: framework.id,
      code: 'CTRL-001',
      title: 'Data Privacy Controls',
      description: 'Controls related to data privacy and protection',
      category: 'data_governance',
      sortOrder: 1,
    },
    {
      frameworkId: framework.id,
      code: 'CTRL-002',
      title: 'Bias and Fairness Controls',
      description: 'Controls related to bias detection and fairness',
      category: 'ethics',
      sortOrder: 2,
    },
    {
      frameworkId: framework.id,
      code: 'CTRL-003',
      title: 'Model Documentation',
      description: 'Controls related to model documentation and transparency',
      category: 'transparency',
      sortOrder: 3,
    },
    {
      frameworkId: framework.id,
      code: 'CTRL-004',
      title: 'Security Controls',
      description: 'Controls related to AI system security',
      category: 'security',
      sortOrder: 4,
    },
  ];

  const controls: any[] = [];
  for (const controlData of controlsData) {
    // Check if control exists
    let control = await prisma.control.findFirst({
      where: { code: controlData.code },
    });

    if (!control) {
      control = await prisma.control.create({
        data: controlData,
      });
      console.log(`Created control: ${control.code}`);
    } else {
      console.log(`Found existing control: ${control.code}`);
    }
    controls.push(control);
  }

  // Create questions for each control
  const questionsData = [
    {
      controlId: controls[0].id,
      questionText: 'Does the AI system process personal data?',
      questionType: 'yes_no',
      isRequired: true,
      weight: 1.0,
      helpText: 'Consider all types of personal data including direct and indirect identifiers.',
      riskClassFilter: [],
      sortOrder: 1,
    },
    {
      controlId: controls[0].id,
      questionText: 'What data retention policies are in place for training data?',
      questionType: 'free_text',
      isRequired: true,
      weight: 1.5,
      helpText: 'Describe the policies governing how long training data is retained.',
      riskClassFilter: [],
      sortOrder: 2,
    },
    {
      controlId: controls[1].id,
      questionText: 'Has bias testing been performed on the AI model?',
      questionType: 'yes_no',
      isRequired: true,
      weight: 2.0,
      helpText: 'Include any demographic or fairness testing conducted.',
      riskClassFilter: [],
      sortOrder: 1,
    },
    {
      controlId: controls[1].id,
      questionText: 'Describe the bias mitigation strategies implemented',
      questionType: 'free_text',
      isRequired: true,
      weight: 1.5,
      helpText: 'Detail any techniques used to reduce or eliminate bias.',
      riskClassFilter: [],
      sortOrder: 2,
    },
    {
      controlId: controls[2].id,
      questionText: 'Is there complete documentation of the model architecture?',
      questionType: 'yes_no',
      isRequired: true,
      weight: 1.0,
      helpText: 'Documentation should include model type, parameters, and design decisions.',
      riskClassFilter: [],
      sortOrder: 1,
    },
    {
      controlId: controls[3].id,
      questionText: 'Are there access controls for the AI system?',
      questionType: 'yes_no',
      isRequired: true,
      weight: 1.2,
      helpText: 'Consider both physical and logical access controls.',
      riskClassFilter: [],
      sortOrder: 1,
    },
  ];

  const questions: any[] = [];
  for (const qData of questionsData) {
    // Check if question exists
    const existing = await prisma.question.findFirst({
      where: { questionText: qData.questionText },
    });

    if (existing) {
      questions.push(existing);
      console.log(`Found existing question: ${qData.questionText.substring(0, 50)}...`);
    } else {
      const question = await prisma.question.create({
        data: qData as any,
      });
      questions.push(question);
      console.log(`Created question: ${qData.questionText.substring(0, 50)}...`);
    }
  }

  // Check if completed audit already exists
  const existingAudit = await prisma.audit.findFirst({
    where: {
      organizationId: org.id,
      name: 'Completed AI Compliance Audit',
    },
  });

  let audit;
  if (existingAudit) {
    audit = existingAudit;
    console.log(`Found existing audit: ${audit.name}`);
  } else {
    // Create a completed audit
    audit = await prisma.audit.create({
      data: {
        organizationId: org.id,
        packageId: pkg.id,
        name: 'Completed AI Compliance Audit',
        description: 'A completed audit demonstrating the results page with gaps and recommendations',
        status: 'completed',
        createdById: user.id,
        overallScore: 72, // 72% overall score
        certificationLevel: 'silver',
        submittedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
        completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
      },
    });
    console.log(`Created completed audit: ${audit.name}`);

    // Link framework to audit with score
    await prisma.auditFramework.create({
      data: {
        auditId: audit.id,
        frameworkId: framework.id,
        score: 72,
        complianceStatus: 'partial',
      },
    });
    console.log(`Linked framework ${framework.name} to audit`);

    // Link AI system to audit
    await prisma.auditAiSystem.create({
      data: {
        auditId: audit.id,
        aiSystemId: aiSystem.id,
      },
    });
    console.log(`Linked AI system ${aiSystem.name} to audit`);
  }

  // Create audit responses with varying scores and recommendations
  const responsesData = [
    {
      auditId: audit.id,
      questionId: questions[0].id,
      responseValue: { answer: 'yes' },
      aiScore: 85,
      aiFeedback: 'Good awareness of personal data processing. Consider documenting specific data categories.',
      aiRecommendations: [
        'Create a data inventory categorizing all personal data processed',
        'Implement data minimization practices',
      ],
      answeredById: user.id,
      answeredAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    },
    {
      auditId: audit.id,
      questionId: questions[1].id,
      responseValue: { answer: 'Data is retained for 2 years after training completion.' },
      aiScore: 65, // Gap - below 70%
      aiFeedback: 'Data retention policy exists but lacks specificity on deletion procedures and legal basis.',
      aiRecommendations: [
        'Define clear data deletion procedures',
        'Document legal basis for retention periods',
        'Implement automated data deletion workflows',
      ],
      answeredById: user.id,
      answeredAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    },
    {
      auditId: audit.id,
      questionId: questions[2].id,
      responseValue: { answer: 'no' },
      aiScore: 35, // Major Gap - below 40%
      aiFeedback: 'Critical gap identified: No bias testing has been performed, which is a significant compliance risk.',
      aiRecommendations: [
        'Implement comprehensive bias testing framework immediately',
        'Test across all protected characteristics (age, gender, race, etc.)',
        'Establish regular bias monitoring schedule',
        'Document all bias testing results and remediation actions',
      ],
      answeredById: user.id,
      answeredAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
    },
    {
      auditId: audit.id,
      questionId: questions[3].id,
      responseValue: { answer: 'We use balanced datasets and regular fairness audits.' },
      aiScore: 78,
      aiFeedback: 'Good practices in place. Consider formalizing the bias mitigation strategy.',
      aiRecommendations: [
        'Create formal bias mitigation policy document',
        'Implement bias metrics dashboard',
      ],
      answeredById: user.id,
      answeredAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
    },
    {
      auditId: audit.id,
      questionId: questions[4].id,
      responseValue: { answer: 'no' },
      aiScore: 45, // Gap
      aiFeedback: 'Incomplete model documentation is a transparency concern that needs to be addressed.',
      aiRecommendations: [
        'Create comprehensive model card documentation',
        'Document model architecture, training process, and limitations',
        'Establish documentation update procedures',
      ],
      answeredById: user.id,
      answeredAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
    {
      auditId: audit.id,
      questionId: questions[5].id,
      responseValue: { answer: 'yes' },
      aiScore: 92,
      aiFeedback: 'Excellent access control implementation with role-based access and audit logging.',
      aiRecommendations: [
        'Consider adding multi-factor authentication for admin access',
      ],
      answeredById: user.id,
      answeredAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
  ];

  for (const respData of responsesData) {
    // Check if response already exists
    const existing = await prisma.auditResponse.findFirst({
      where: {
        auditId: respData.auditId,
        questionId: respData.questionId,
      },
    });

    if (existing) {
      console.log(`Response already exists for question ${respData.questionId.substring(0, 8)}...`);
      continue;
    }

    await prisma.auditResponse.create({
      data: respData as any,
    });
    console.log(`Created response with score ${respData.aiScore}% for question`);
  }

  console.log('Completed audit with responses seeded successfully!');
  console.log(`Audit ID: ${audit.id}`);
  console.log('Navigate to /audits/${audit.id} to view the results page');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
