import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/audit-logs - List audit logs for the organization (org_admin/audit_manager only)
router.get('/', authorize('org_admin', 'audit_manager'), async (req: Request, res: Response) => {
  try {
    const { action, resourceType, userId, startDate, endDate, limit = '50', offset = '0' } = req.query;

    const where: any = {
      organizationId: req.user!.organizationId,
    };

    if (action) {
      where.action = action;
    }

    if (resourceType) {
      where.resourceType = resourceType;
    }

    if (userId) {
      where.userId = userId;
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt.gte = new Date(startDate as string);
      }
      if (endDate) {
        where.createdAt.lte = new Date(endDate as string);
      }
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: {
          createdAt: 'desc',
        },
        take: parseInt(limit as string, 10),
        skip: parseInt(offset as string, 10),
      }),
      prisma.auditLog.count({ where }),
    ]);

    // Fetch user info for logs that have userId
    const userIds = [...new Set(logs.filter(l => l.userId).map(l => l.userId!))];
    const users = userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, email: true, fullName: true },
        })
      : [];

    const userMap = new Map(users.map(u => [u.id, u]));

    const logsWithUsers = logs.map(log => ({
      ...log,
      user: log.userId ? userMap.get(log.userId) || null : null,
    }));

    res.json({
      logs: logsWithUsers,
      total,
      limit: parseInt(limit as string, 10),
      offset: parseInt(offset as string, 10),
    });
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ message: 'Failed to get audit logs' });
  }
});

// GET /api/audit-logs/stats - Get audit log statistics
router.get('/stats', authorize('org_admin', 'audit_manager'), async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;

    // Get counts by action type for the last 24 hours
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const recentLogs = await prisma.auditLog.groupBy({
      by: ['action'],
      where: {
        organizationId,
        createdAt: { gte: oneDayAgo },
      },
      _count: {
        action: true,
      },
    });

    const stats = {
      last24Hours: recentLogs.reduce((acc, item) => {
        acc[item.action] = item._count.action;
        return acc;
      }, {} as Record<string, number>),
      totalEvents: await prisma.auditLog.count({
        where: { organizationId },
      }),
    };

    res.json({ stats });
  } catch (error) {
    console.error('Get audit log stats error:', error);
    res.status(500).json({ message: 'Failed to get audit log stats' });
  }
});

export default router;
