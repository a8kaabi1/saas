import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);
  const user = await prisma.user.update({
    where: { email: 'admin@testcompany.com' },
    data: { passwordHash },
    select: { email: true, fullName: true }
  });
  console.log('Password reset for:', user);
}

main().finally(() => prisma.$disconnect());
