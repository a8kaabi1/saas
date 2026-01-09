import prisma from './src/utils/prisma';

async function createTestNotification() {
  // Find the user
  const user = await prisma.user.findFirst({
    where: { email: 'admin@testcompany.com' },
  });

  if (!user) {
    console.error('User not found');
    process.exit(1);
  }

  console.log('User found:', user.id, user.fullName);

  // Create a test notification
  const notification = await prisma.notification.create({
    data: {
      userId: user.id,
      organizationId: user.organizationId,
      type: 'audit_complete',
      title: 'TEST_NOTIFICATION_217_VERIFY',
      message: 'Your compliance audit has been completed successfully. View the results now!',
      link: '/audits',
      isRead: false,
    },
  });

  console.log('Notification created:', notification.id);

  // Create another notification
  const notification2 = await prisma.notification.create({
    data: {
      userId: user.id,
      organizationId: user.organizationId,
      type: 'risk_created',
      title: 'New Risk Identified',
      message: 'A new high-severity risk has been identified in your AI system.',
      link: '/risks',
      isRead: false,
    },
  });

  console.log('Notification 2 created:', notification2.id);

  // Count unread
  const count = await prisma.notification.count({
    where: {
      userId: user.id,
      isRead: false,
    },
  });

  console.log('Total unread notifications:', count);

  await prisma.$disconnect();
}

createTestNotification().catch(console.error);
