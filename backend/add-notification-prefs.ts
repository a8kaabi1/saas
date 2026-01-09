import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function addNotificationPreferencesColumn() {
  try {
    // Try to add the column using raw SQL
    await prisma.$executeRaw`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS notification_preferences JSONB DEFAULT '{}'::jsonb
    `;
    console.log('Successfully added notification_preferences column');
  } catch (error: any) {
    if (error.message?.includes('already exists')) {
      console.log('Column already exists');
    } else {
      console.error('Error:', error);
    }
  } finally {
    await prisma.$disconnect();
  }
}

addNotificationPreferencesColumn();
