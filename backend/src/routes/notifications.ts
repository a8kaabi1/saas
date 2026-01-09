import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/notifications - List notifications for current user
router.get('/', async (req: Request, res: Response) => {
  try {
    const { limit = '20', offset = '0', unreadOnly = 'false' } = req.query;

    const where: any = {
      userId: req.user!.id,
      organizationId: req.user!.organizationId,
    };

    if (unreadOnly === 'true') {
      where.isRead = false;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: {
          createdAt: 'desc',
        },
        take: parseInt(limit as string),
        skip: parseInt(offset as string),
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: {
          userId: req.user!.id,
          organizationId: req.user!.organizationId,
          isRead: false,
        },
      }),
    ]);

    res.json({ notifications, total, unreadCount });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ message: 'Failed to get notifications' });
  }
});

// GET /api/notifications/unread-count - Get unread count only
router.get('/unread-count', async (req: Request, res: Response) => {
  try {
    const unreadCount = await prisma.notification.count({
      where: {
        userId: req.user!.id,
        organizationId: req.user!.organizationId,
        isRead: false,
      },
    });

    res.json({ unreadCount });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ message: 'Failed to get unread count' });
  }
});

// PUT /api/notifications/:id/read - Mark notification as read
router.put('/:id/read', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify notification belongs to user
    const notification = await prisma.notification.findFirst({
      where: {
        id,
        userId: req.user!.id,
      },
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });

    res.json({ notification: updated });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ message: 'Failed to mark notification as read' });
  }
});

// PUT /api/notifications/read-all - Mark all notifications as read
router.put('/read-all', async (req: Request, res: Response) => {
  try {
    await prisma.notification.updateMany({
      where: {
        userId: req.user!.id,
        organizationId: req.user!.organizationId,
        isRead: false,
      },
      data: { isRead: true },
    });

    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Mark all read error:', error);
    res.status(500).json({ message: 'Failed to mark all as read' });
  }
});

// POST /api/notifications - Create notification (internal use)
router.post('/', async (req: Request, res: Response) => {
  try {
    const { userId, type, title, message, link } = req.body;

    if (!userId || !type || !title || !message) {
      return res.status(400).json({ message: 'userId, type, title, and message are required' });
    }

    // Verify target user exists in same organization
    const targetUser = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId: req.user!.organizationId,
      },
    });

    if (!targetUser) {
      return res.status(404).json({ message: 'Target user not found' });
    }

    const notification = await prisma.notification.create({
      data: {
        userId,
        organizationId: req.user!.organizationId,
        type,
        title,
        message,
        link: link || null,
      },
    });

    res.status(201).json({ notification });
  } catch (error) {
    console.error('Create notification error:', error);
    res.status(500).json({ message: 'Failed to create notification' });
  }
});

// DELETE /api/notifications/:id - Delete a notification
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify notification belongs to user
    const notification = await prisma.notification.findFirst({
      where: {
        id,
        userId: req.user!.id,
      },
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    await prisma.notification.delete({
      where: { id },
    });

    res.json({ message: 'Notification deleted' });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ message: 'Failed to delete notification' });
  }
});

// GET /api/notifications/preferences - Get notification preferences
router.get('/preferences', async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { notificationPreferences: true },
    });

    // Default preferences
    const defaultPreferences = {
      emailNotifications: true,
      auditComplete: true,
      riskAlerts: true,
      policyUpdates: true,
      trialExpiring: true,
      weeklyDigest: false,
    };

    const preferences = user?.notificationPreferences
      ? { ...defaultPreferences, ...(user.notificationPreferences as object) }
      : defaultPreferences;

    res.json({ preferences });
  } catch (error) {
    console.error('Get notification preferences error:', error);
    res.status(500).json({ message: 'Failed to get notification preferences' });
  }
});

// PUT /api/notifications/preferences - Update notification preferences
router.put('/preferences', async (req: Request, res: Response) => {
  try {
    const preferences = req.body;

    // Validate preferences object
    const validKeys = [
      'emailNotifications',
      'auditComplete',
      'riskAlerts',
      'policyUpdates',
      'trialExpiring',
      'weeklyDigest',
    ];

    const sanitizedPreferences: Record<string, boolean> = {};
    for (const key of validKeys) {
      if (typeof preferences[key] === 'boolean') {
        sanitizedPreferences[key] = preferences[key];
      }
    }

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        notificationPreferences: sanitizedPreferences,
      },
      select: { notificationPreferences: true },
    });

    res.json({
      preferences: user.notificationPreferences,
      message: 'Notification preferences updated',
    });
  } catch (error) {
    console.error('Update notification preferences error:', error);
    res.status(500).json({ message: 'Failed to update notification preferences' });
  }
});

export default router;
