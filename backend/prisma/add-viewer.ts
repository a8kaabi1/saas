import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  // Get the existing organization
  const org = await prisma.organization.findFirst();

  if (!org) {
    console.log('No organization found');
    return;
  }

  // Check if viewer already exists
  const existingViewer = await prisma.user.findFirst({
    where: {
      email: 'viewer@testcompany.com',
    },
  });

  if (existingViewer) {
    console.log('Viewer user already exists');
    return;
  }

  // Create viewer user
  const passwordHash = await bcrypt.hash('TestPass123!', 12);

  const viewer = await prisma.user.create({
    data: {
      email: 'viewer@testcompany.com',
      passwordHash,
      fullName: 'Test Viewer',
      role: 'viewer',
      organizationId: org.id,
      emailVerified: true,
    },
  });

  console.log('Viewer user created:', viewer.email);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
