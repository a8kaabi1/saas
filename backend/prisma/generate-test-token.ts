import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });

const prisma = new PrismaClient();

async function main() {
  // Find the Limits Test Org user
  const user = await prisma.user.findFirst({
    where: {
      organization: { name: 'Limits Test Org' }
    },
    include: {
      organization: true
    }
  });

  if (!user) {
    console.error('No user found in Limits Test Org');
    process.exit(1);
  }

  console.log(`Found user: ${user.email} (${user.fullName})`);
  console.log(`Organization: ${user.organization.name}`);

  // Generate a test token - use the same secret as in .env
  const token = jwt.sign(
    {
      userId: user.id,
      organizationId: user.organizationId,
      role: user.role,
    },
    'dev-jwt-secret-change-in-production',
    { expiresIn: '1h' }
  );

  console.log('\nGenerated token:');
  console.log(token);

  // Also output the completed audit ID
  const audit = await prisma.audit.findFirst({
    where: {
      organizationId: user.organizationId,
      status: 'completed'
    }
  });

  if (audit) {
    console.log(`\nCompleted audit ID: ${audit.id}`);
    console.log(`Audit name: ${audit.name}`);
  } else {
    console.log('\nNo completed audit found');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
