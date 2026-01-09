import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      fullName: true,
      organizationId: true,
      organization: {
        select: { name: true }
      }
    },
    take: 10
  });

  console.log('Users in database:');
  for (const user of users) {
    console.log(`- ${user.email} (${user.fullName}) - Org: ${user.organization.name}`);
  }

  if (users.length === 0) {
    console.log('No users found in database.');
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
