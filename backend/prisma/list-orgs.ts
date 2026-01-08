import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const orgs = await prisma.organization.findMany({
    include: {
      users: {
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
        },
      },
    },
  });

  console.log('=== ORGANIZATIONS ===');
  for (const org of orgs) {
    console.log(`\nOrganization: ${org.name} (ID: ${org.id})`);
    console.log('Users:');
    for (const user of org.users) {
      console.log(`  - ${user.email} (${user.role})`);
    }
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
