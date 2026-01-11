import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const admins = await prisma.platformAdmin.findMany({
    select: { id: true, email: true, fullName: true, isActive: true }
  });
  console.log('Platform Admins:', JSON.stringify(admins, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
