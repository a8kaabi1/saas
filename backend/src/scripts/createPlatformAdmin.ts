import bcrypt from 'bcrypt';
import prisma from '../utils/prisma';

async function createPlatformAdmin() {
  const email = process.argv[2] || 'admin@auditai.com';
  const password = process.argv[3] || 'Admin123!';
  const fullName = process.argv[4] || 'Platform Admin';

  try {
    // Check if admin already exists
    const existing = await prisma.platformAdmin.findUnique({
      where: { email },
    });

    if (existing) {
      console.log(`Platform admin ${email} already exists`);
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const admin = await prisma.platformAdmin.create({
      data: {
        email,
        passwordHash,
        fullName,
      },
    });

    console.log('Platform admin created successfully:');
    console.log(`  Email: ${admin.email}`);
    console.log(`  Name: ${admin.fullName}`);
    console.log(`  ID: ${admin.id}`);
    console.log('\nLogin at: /platform-admin/login');
  } catch (error) {
    console.error('Failed to create platform admin:', error);
  } finally {
    await prisma.$disconnect();
  }
}

createPlatformAdmin();
