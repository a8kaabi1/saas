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

// GET /api/dashboard/risk-overview - Get risk overview with severity breakdown
router.get('/risk-overview', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;

    // Get all open risks
    const risks = await prisma.risk.findMany({
      where: {
        organizationId,
        status: { in: ['open', 'in_evaluation', 'mitigating'] },
      },
      select: {
        id: true,
        title: true,
        riskScore: true,
        impact: true,
        likelihood: true,
        status: true,
        category: true,
        dueDate: true,
        createdAt: true,
      },
      orderBy: { riskScore: 'desc' },
    });

    // Categorize risks by severity based on riskScore
    // Critical: riskScore 9 (high impact * high likelihood)
    // High: riskScore 6-8
    // Medium: riskScore 3-5
    // Low: riskScore 1-2
    const criticalRisks = risks.filter(r => r.riskScore >= 9);
    const highRisks = risks.filter(r => r.riskScore >= 6 && r.riskScore < 9);
    const mediumRisks = risks.filter(r => r.riskScore >= 3 && r.riskScore < 6);
    const lowRisks = risks.filter(r => r.riskScore < 3);

    // Get overdue risks
    const now = new Date();
    const overdueRisks = risks.filter(r => r.dueDate && new Date(r.dueDate) < now);

    // Group risks by category
    const byCategory: Record<string, number> = {};
    risks.forEach(r => {
      const cat = r.category || 'uncategorized';
      byCategory[cat] = (byCategory[cat] || 0) + 1;
    });

    res.json({
      riskOverview: {
        total: risks.length,
        bySeverity: {
          critical: criticalRisks.length,
          high: highRisks.length,
          medium: mediumRisks.length,
          low: lowRisks.length,
        },
        byCategory,
        overdue: overdueRisks.length,
        // Return top critical/high risks for highlighting
        criticalRisksList: criticalRisks.slice(0, 5).map(r => ({
          id: r.id,
          title: r.title,
          riskScore: r.riskScore,
          status: r.status,
        })),
      },
    });
  } catch (error) {
    console.error('Get risk overview error:', error);
    res.status(500).json({ message: 'Failed to get risk overview' });
  }
});

// GET /api/dashboard/compliance-matrix - Get compliance matrix (AI Systems vs Frameworks)
router.get('/compliance-matrix', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;

    // Get all AI Systems for the organization
    const aiSystems = await prisma.aiSystem.findMany({
      where: { organizationId },
      select: {
        id: true,
        name: true,
        riskTier: true,
      },
      orderBy: { name: 'asc' },
    });

    // Get all active frameworks
    const frameworks = await prisma.framework.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
      },
      orderBy: { name: 'asc' },
    });

    // Get all compliance statuses for the organization's AI systems
    const complianceData = await prisma.aiSystemFramework.findMany({
      where: {
        aiSystem: { organizationId },
      },
      select: {
        aiSystemId: true,
        frameworkId: true,
        complianceStatus: true,
        lastAssessedAt: true,
      },
    });

    // Build matrix data structure
    // { [aiSystemId]: { [frameworkId]: complianceStatus } }
    const matrixData: Record<string, Record<string, { status: string; lastAssessedAt: Date | null }>> = {};

    for (const aiSystem of aiSystems) {
      matrixData[aiSystem.id] = {};
      for (const framework of frameworks) {
        matrixData[aiSystem.id][framework.id] = {
          status: 'not_assessed',
          lastAssessedAt: null,
        };
      }
    }

    // Fill in actual compliance data
    for (const data of complianceData) {
      if (matrixData[data.aiSystemId]) {
        matrixData[data.aiSystemId][data.frameworkId] = {
          status: data.complianceStatus,
          lastAssessedAt: data.lastAssessedAt,
        };
      }
    }

    // Calculate summary stats
    const totalCells = aiSystems.length * frameworks.length;
    const statusCounts = {
      compliant: 0,
      non_compliant: 0,
      in_progress: 0,
      not_assessed: 0,
    };

    for (const data of complianceData) {
      const status = data.complianceStatus as keyof typeof statusCounts;
      if (statusCounts[status] !== undefined) {
        statusCounts[status]++;
      }
    }
    // Remaining cells are not_assessed
    statusCounts.not_assessed = totalCells - (statusCounts.compliant + statusCounts.non_compliant + statusCounts.in_progress);

    res.json({
      complianceMatrix: {
        aiSystems: aiSystems.map(s => ({ id: s.id, name: s.name, riskTier: s.riskTier })),
        frameworks: frameworks.map(f => ({ id: f.id, name: f.name, slug: f.slug })),
        matrix: matrixData,
        summary: {
          totalSystems: aiSystems.length,
          totalFrameworks: frameworks.length,
          totalCells,
          statusCounts,
        },
      },
    });
  } catch (error) {
    console.error('Get compliance matrix error:', error);
    res.status(500).json({ message: 'Failed to get compliance matrix' });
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
        riskScore: true,
        impact: true,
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

// GET /api/dashboard/action-items - Get outstanding action items
router.get('/action-items', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;

    // Get all open/in_progress action items for risks in this organization
    const actionItems = await prisma.riskActionItem.findMany({
      where: {
        status: { in: ['open', 'in_progress'] },
        risk: { organizationId },
      },
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        dueDate: true,
        assignee: {
          select: {
            id: true,
            fullName: true,
          },
        },
        risk: {
          select: {
            id: true,
            title: true,
          },
        },
        createdAt: true,
      },
      orderBy: [
        { dueDate: 'asc' }, // Closest due dates first (nulls last in Prisma)
        { createdAt: 'desc' },
      ],
      take: 10, // Limit to 10 most urgent items
    });

    // Separate overdue and upcoming items
    const now = new Date();
    const overdueItems = actionItems.filter(
      (item) => item.dueDate && new Date(item.dueDate) < now
    );
    const upcomingItems = actionItems.filter(
      (item) => !item.dueDate || new Date(item.dueDate) >= now
    );

    res.json({
      actionItems: {
        total: actionItems.length,
        overdue: overdueItems.length,
        items: actionItems.map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          status: item.status,
          dueDate: item.dueDate,
          isOverdue: item.dueDate ? new Date(item.dueDate) < now : false,
          assignee: item.assignee
            ? { id: item.assignee.id, name: item.assignee.fullName }
            : null,
          risk: { id: item.risk.id, title: item.risk.title },
        })),
      },
    });
  } catch (error) {
    console.error('Get action items error:', error);
    res.status(500).json({ message: 'Failed to get action items' });
  }
});

export default router;
