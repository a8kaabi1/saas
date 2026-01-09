import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Get an existing framework
  const framework = await prisma.framework.findFirst({
    where: { isActive: true },
    include: { controls: true },
  });

  if (!framework) {
    console.error('No active framework found. Run seed-frameworks.ts first.');
    process.exit(1);
  }

  console.log(`Using framework: ${framework.name}`);

  // Get or create a control for our questions
  let control = await prisma.control.findFirst({
    where: { code: 'QUESTION-TYPES-TEST' },
  });

  if (!control) {
    control = await prisma.control.create({
      data: {
        frameworkId: framework.id,
        code: 'QUESTION-TYPES-TEST',
        title: 'Question Types Test Control',
        description: 'A control with all question types for testing',
        category: 'testing',
        sortOrder: 100,
      },
    });
    console.log(`Created control: ${control.code}`);
  } else {
    console.log(`Found existing control: ${control.code}`);
  }

  // Define questions for all 4 types
  const questionsData = [
    {
      controlId: control.id,
      questionText: 'Is there a documented AI governance policy in place?',
      questionType: 'yes_no' as const,
      isRequired: true,
      weight: 1.0,
      helpText: 'Select Yes if a formal documented policy exists.',
      riskClassFilter: [],
      sortOrder: 1,
    },
    {
      controlId: control.id,
      questionText: 'What is the primary deployment environment for this AI system?',
      questionType: 'multiple_choice' as const,
      options: ['Cloud', 'On-Premise', 'Hybrid', 'Edge'],
      isRequired: true,
      weight: 1.0,
      helpText: 'Select the main environment where the AI system operates.',
      riskClassFilter: [],
      sortOrder: 2,
    },
    {
      controlId: control.id,
      questionText: 'Describe the data sources used for training the AI model.',
      questionType: 'free_text' as const,
      isRequired: true,
      weight: 1.5,
      helpText: 'Provide details about all data sources used in model training.',
      riskClassFilter: [],
      sortOrder: 3,
    },
    {
      controlId: control.id,
      questionText: 'How many users interact with this AI system daily?',
      questionType: 'numeric' as const,
      isRequired: true,
      weight: 1.0,
      helpText: 'Enter the approximate number of daily active users.',
      riskClassFilter: [],
      sortOrder: 4,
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
      console.log(`Found existing question (${qData.questionType}): ${qData.questionText.substring(0, 40)}...`);
    } else {
      const question = await prisma.question.create({
        data: qData,
      });
      questions.push(question);
      console.log(`Created question (${qData.questionType}): ${qData.questionText.substring(0, 40)}...`);
    }
  }

  console.log('\nAll question types seeded successfully!');
  console.log('Question IDs for testing:');
  questions.forEach((q, i) => {
    console.log(`  ${questionsData[i].questionType}: ${q.id}`);
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
