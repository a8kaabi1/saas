import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/dashboard/stats - Get dashboard statistics
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;

    // Get audit counts - using correct AuditStatus enum values
    const [activeAudits, completedAudits, totalAudits] = await Promise.all([
      prisma.audit.count({
        where: {
          organizationId,
          status: { in: ['draft', 'questionnaire_in_progress', 'evidence_pending', 'analysis_in_progress', 'review_pending'] },
        },
      }),
      prisma.audit.count({
        where: {
          organizationId,
          status: { in: ['completed', 'archived'] },
        },
      }),
      prisma.audit.count({
        where: { organizationId },
      }),
    ]);

    // Get AI systems count
    const aiSystemsCount = await prisma.aiSystem.count({
      where: { organizationId },
    });

    // Get open risks count - using correct RiskStatus enum values
    const openRisksCount = await prisma.risk.count({
      where: {
        organizationId,
        status: { in: ['open', 'in_evaluation', 'mitigating'] },
      },
    });

    // Calculate compliance score based on completed audits
    let complianceScore = 0;
    if (completedAudits > 0) {
      const completedAuditsWithScores = await prisma.audit.findMany({
        where: {
          organizationId,
          status: { in: ['completed', 'archived'] },
          overallScore: { not: null },
        },
        select: { overallScore: true },
      });

      if (completedAuditsWithScores.length > 0) {
        const totalScore = completedAuditsWithScores.reduce(
          (sum, audit) => sum + (audit.overallScore || 0),
          0
        );
        complianceScore = Math.round(totalScore / completedAuditsWithScores.length);
      }
    }

    res.json({
      stats: {
        activeAudits,
        completedAudits,
        totalAudits,
        aiSystems: aiSystemsCount,
        openRisks: openRisksCount,
        complianceScore,
      },
    });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({ message: 'Failed to get dashboard stats' });
  }
});

// GET /api/dashboard/recent-activity - Get recent activity
router.get('/recent-activity', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;

    // Get recent audits
    const recentAudits = await prisma.audit.findMany({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: {
        id: true,
        name: true,
        status: true,
        updatedAt: true,
      },
    });

    // Get recent risks
    const recentRisks = await prisma.risk.findMany({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: {
        id: true,
        title: true,
        severity: true,
        status: true,
        updatedAt: true,
      },
    });

    res.json({
      recentAudits,
      recentRisks,
    });
  } catch (error) {
    console.error('Get recent activity error:', error);
    res.status(500).json({ message: 'Failed to get recent activity' });
  }
});

export default router;
