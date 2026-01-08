import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Get Organization A (Test Company Inc)
  const orgA = await prisma.organization.findFirst({
    where: {
      name: 'Test Company Inc',
    },
    include: {
      users: true,
    },
  });

  if (!orgA) {
    console.log('Organization A (Test Company Inc) not found');
    return;
  }

  const adminUser = orgA.users.find(u => u.role === 'org_admin');
  if (!adminUser) {
    console.log('Admin user not found');
    return;
  }

  // Check if we need to create a package first
  let package_ = await prisma.package.findFirst();
  if (!package_) {
    package_ = await prisma.package.create({
      data: {
        name: 'Essential',
        slug: 'essential',
        priceMonthly: 99,
        priceYearly: 999,
        maxFrameworks: 1,
        maxAiSystemsPerAudit: 1,
        maxEvidenceFiles: 10,
        includesRemediation: false,
        includesDedicatedAnalyst: false,
        isActive: true,
        sortOrder: 1,
      },
    });
    console.log('Created Essential package');
  }

  // Create a test audit in Organization A
  const audit = await prisma.audit.create({
    data: {
      name: 'Test Audit for Org A - CONFIDENTIAL',
      description: 'This audit belongs to Organization A and should not be accessible by Organization B',
      status: 'draft',
      organizationId: orgA.id,
      packageId: package_.id,
      createdById: adminUser.id,
      isTrial: true,
    },
  });

  console.log('=== TEST AUDIT CREATED ===');
  console.log('Audit ID:', audit.id);
  console.log('Audit Name:', audit.name);
  console.log('Organization ID:', orgA.id);
  console.log('Organization Name:', orgA.name);
  console.log('=========================');
  console.log('\nUse this audit ID to test multi-tenant isolation.');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
