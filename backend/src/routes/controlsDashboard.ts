import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate } from '../middleware/auth';
import { authenticatePlatformAdmin } from './platformAdmin';

const router = Router();

// Helper to calculate date range
function getDateRange(period: string): { startDate: Date; endDate: Date } {
  const endDate = new Date();
  const startDate = new Date();

  switch (period) {
    case '7d':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(startDate.getDate() - 30);
      break;
    case '90d':
      startDate.setDate(startDate.getDate() - 90);
      break;
    default:
      startDate.setDate(startDate.getDate() - 30);
  }

  return { startDate, endDate };
}

// ==========================================
// PLATFORM ADMIN ENDPOINTS (no org filter)
// ==========================================

// GET /api/controls-dashboard/admin/stats
router.get('/admin/stats', authenticatePlatformAdmin, async (_req: Request, res: Response) => {
  try {
    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // Framework stats
    const [totalFrameworks, activeFrameworks, inactiveFrameworks, frameworksThisMonth] = await Promise.all([
      prisma.framework.count(),
      prisma.framework.count({ where: { isActive: true } }),
      prisma.framework.count({ where: { isActive: false } }),
      prisma.framework.count({ where: { createdAt: { gte: thisMonthStart } } }),
    ]);

    // Control stats
    const [totalControls, controlsThisMonth] = await Promise.all([
      prisma.control.count(),
      prisma.control.count({ where: { createdAt: { gte: thisMonthStart } } }),
    ]);

    // Controls by framework
    const controlsByFramework = await prisma.control.groupBy({
      by: ['frameworkId'],
      _count: { id: true },
    });

    // Extraction stats
    const [totalExtracted, pendingReview, approvedControls, rejectedControls] = await Promise.all([
      prisma.extractedControl.count(),
      prisma.extractedControl.count({ where: { reviewStatus: 'pending' } }),
      prisma.extractedControl.count({ where: { reviewStatus: 'approved' } }),
      prisma.extractedControl.count({ where: { reviewStatus: 'rejected' } }),
    ]);

    // Average confidence
    const avgConfidenceResult = await prisma.extractedControl.aggregate({
      _avg: { confidence: true },
    });

    // Document stats
    const [totalDocuments, approvedDocs, failedDocs] = await Promise.all([
      prisma.sourceDocument.count(),
      prisma.sourceDocument.count({ where: { status: 'approved' } }),
      prisma.sourceDocument.count({ where: { status: 'failed' } }),
    ]);

    const successRate = totalDocuments > 0
      ? Math.round((approvedDocs / totalDocuments) * 100)
      : 0;

    res.json({
      frameworks: {
        total: totalFrameworks,
        active: activeFrameworks,
        inactive: inactiveFrameworks,
        thisMonth: frameworksThisMonth,
      },
      controls: {
        total: totalControls,
        byFramework: controlsByFramework.reduce((acc, item) => {
          acc[item.frameworkId] = item._count.id;
          return acc;
        }, {} as Record<string, number>),
        thisMonth: controlsThisMonth,
      },
      extraction: {
        total: totalExtracted,
        pending: pendingReview,
        approved: approvedControls,
        rejected: rejectedControls,
        avgConfidence: avgConfidenceResult._avg.confidence ?? 0,
      },
      documents: {
        total: totalDocuments,
        successRate,
        approved: approvedDocs,
        failed: failedDocs,
      },
    });
  } catch (error) {
    console.error('Get admin controls dashboard stats error:', error);
    res.status(500).json({ message: 'Failed to get controls dashboard stats' });
  }
});

// GET /api/controls-dashboard/admin/framework-coverage
router.get('/admin/framework-coverage', authenticatePlatformAdmin, async (_req: Request, res: Response) => {
  try {
    const frameworks = await prisma.framework.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        version: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: { controls: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    res.json({
      frameworks: frameworks.map(f => ({
        id: f.id,
        name: f.name,
        slug: f.slug,
        version: f.version,
        controlCount: f._count.controls,
        isActive: f.isActive,
        createdAt: f.createdAt,
      })),
    });
  } catch (error) {
    console.error('Get framework coverage error:', error);
    res.status(500).json({ message: 'Failed to get framework coverage' });
  }
});

// GET /api/controls-dashboard/admin/category-distribution
router.get('/admin/category-distribution', authenticatePlatformAdmin, async (_req: Request, res: Response) => {
  try {
    // Get controls with categories
    const controls = await prisma.control.findMany({
      select: {
        category: true,
        framework: {
          select: { name: true },
        },
      },
    });

    // Group by category
    const categoryMap: Record<string, { count: number; frameworks: Set<string> }> = {};
    let total = 0;

    controls.forEach(control => {
      const category = control.category || 'Uncategorized';
      if (!categoryMap[category]) {
        categoryMap[category] = { count: 0, frameworks: new Set() };
      }
      categoryMap[category].count++;
      categoryMap[category].frameworks.add(control.framework.name);
      total++;
    });

    const categories = Object.entries(categoryMap)
      .map(([name, data]) => ({
        name,
        count: data.count,
        percentage: total > 0 ? Math.round((data.count / total) * 100) : 0,
        frameworks: Array.from(data.frameworks),
      }))
      .sort((a, b) => b.count - a.count);

    res.json({ categories, total });
  } catch (error) {
    console.error('Get category distribution error:', error);
    res.status(500).json({ message: 'Failed to get category distribution' });
  }
});

// GET /api/controls-dashboard/admin/category-correlation
router.get('/admin/category-correlation', authenticatePlatformAdmin, async (_req: Request, res: Response) => {
  try {
    // Get all controls grouped by framework and category
    const controls = await prisma.control.findMany({
      select: {
        category: true,
        frameworkId: true,
        framework: { select: { name: true } },
      },
    });

    // Build framework-category matrix
    const frameworkCategories: Record<string, Set<string>> = {};

    controls.forEach(control => {
      const category = control.category || 'Uncategorized';
      if (!frameworkCategories[control.frameworkId]) {
        frameworkCategories[control.frameworkId] = new Set();
      }
      frameworkCategories[control.frameworkId].add(category);
    });

    // Find categories that appear across multiple frameworks
    const categoryFrameworks: Record<string, string[]> = {};

    Object.entries(frameworkCategories).forEach(([frameworkId, categories]) => {
      const framework = controls.find(c => c.frameworkId === frameworkId)?.framework.name || frameworkId;
      categories.forEach(category => {
        if (!categoryFrameworks[category]) {
          categoryFrameworks[category] = [];
        }
        categoryFrameworks[category].push(framework);
      });
    });

    // Calculate correlation matrix (categories that frequently appear together)
    const allCategories = Object.keys(categoryFrameworks);
    const matrix: Array<{
      category1: string;
      category2: string;
      correlation: number;
      sharedFrameworks: string[];
    }> = [];

    for (let i = 0; i < allCategories.length; i++) {
      for (let j = i + 1; j < allCategories.length; j++) {
        const cat1 = allCategories[i];
        const cat2 = allCategories[j];
        const frameworks1 = new Set(categoryFrameworks[cat1]);
        const frameworks2 = new Set(categoryFrameworks[cat2]);

        const sharedFrameworks = Array.from(frameworks1).filter(f => frameworks2.has(f));
        const unionSize = new Set([...frameworks1, ...frameworks2]).size;
        const correlation = unionSize > 0 ? sharedFrameworks.length / unionSize : 0;

        if (correlation > 0) {
          matrix.push({
            category1: cat1,
            category2: cat2,
            correlation: Math.round(correlation * 100) / 100,
            sharedFrameworks,
          });
        }
      }
    }

    // Sort by correlation (highest first)
    matrix.sort((a, b) => b.correlation - a.correlation);

    res.json({
      matrix: matrix.slice(0, 50), // Top 50 correlations
      categories: allCategories,
    });
  } catch (error) {
    console.error('Get category correlation error:', error);
    res.status(500).json({ message: 'Failed to get category correlation' });
  }
});

// GET /api/controls-dashboard/admin/framework-trends
router.get('/admin/framework-trends', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const period = (req.query.period as string) || '30d';
    const { startDate, endDate } = getDateRange(period);

    // Get frameworks created in the period
    const frameworks = await prisma.framework.findMany({
      where: {
        createdAt: { gte: startDate, lte: endDate },
      },
      select: {
        createdAt: true,
      },
    });

    // Get controls created in the period
    const controls = await prisma.control.findMany({
      where: {
        createdAt: { gte: startDate, lte: endDate },
      },
      select: {
        createdAt: true,
      },
    });

    // Group by date
    const trendsMap: Record<string, { frameworksCreated: number; controlsAdded: number }> = {};

    // Initialize all dates in range
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const dateKey = currentDate.toISOString().split('T')[0];
      trendsMap[dateKey] = { frameworksCreated: 0, controlsAdded: 0 };
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Count frameworks by date
    frameworks.forEach(f => {
      const dateKey = f.createdAt.toISOString().split('T')[0];
      if (trendsMap[dateKey]) {
        trendsMap[dateKey].frameworksCreated++;
      }
    });

    // Count controls by date
    controls.forEach(c => {
      const dateKey = c.createdAt.toISOString().split('T')[0];
      if (trendsMap[dateKey]) {
        trendsMap[dateKey].controlsAdded++;
      }
    });

    // Convert to array sorted by date
    const trends = Object.entries(trendsMap)
      .map(([date, data]) => ({
        date,
        ...data,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    res.json({ trends });
  } catch (error) {
    console.error('Get framework trends error:', error);
    res.status(500).json({ message: 'Failed to get framework trends' });
  }
});

// GET /api/controls-dashboard/admin/document-stats
router.get('/admin/document-stats', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;

    const [total, byStatus, recentDocuments] = await Promise.all([
      prisma.sourceDocument.count(),
      prisma.sourceDocument.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      prisma.sourceDocument.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          fileName: true,
          fileType: true,
          fileSize: true,
          documentType: true,
          status: true,
          createdAt: true,
          organization: {
            select: { name: true },
          },
          _count: {
            select: { extractedControls: true },
          },
        },
      }),
    ]);

    // Calculate success rate
    const statusMap = byStatus.reduce((acc, item) => {
      acc[item.status] = item._count.id;
      return acc;
    }, {} as Record<string, number>);

    const approved = statusMap['approved'] || 0;
    const failed = statusMap['failed'] || 0;
    const completed = approved + failed;
    const successRate = completed > 0 ? Math.round((approved / completed) * 100) : 0;

    res.json({
      total,
      byStatus: {
        pending: statusMap['pending'] || 0,
        uploading: statusMap['uploading'] || 0,
        parsing: statusMap['parsing'] || 0,
        extracting: statusMap['extracting'] || 0,
        review: statusMap['review'] || 0,
        approved: statusMap['approved'] || 0,
        failed: statusMap['failed'] || 0,
      },
      successRate,
      recentDocuments: recentDocuments.map(doc => ({
        id: doc.id,
        fileName: doc.fileName,
        fileType: doc.fileType,
        fileSize: doc.fileSize,
        documentType: doc.documentType,
        status: doc.status,
        createdAt: doc.createdAt,
        organizationName: doc.organization.name,
        extractedControlsCount: doc._count.extractedControls,
      })),
    });
  } catch (error) {
    console.error('Get document stats error:', error);
    res.status(500).json({ message: 'Failed to get document stats' });
  }
});

// GET /api/controls-dashboard/admin/review-queue
router.get('/admin/review-queue', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;

    const [pendingControls, totalPending] = await Promise.all([
      prisma.extractedControl.findMany({
        where: { reviewStatus: 'pending' },
        orderBy: [
          { confidence: 'desc' },
          { createdAt: 'desc' },
        ],
        take: limit,
        select: {
          id: true,
          code: true,
          title: true,
          category: true,
          confidence: true,
          createdAt: true,
          sourceDocument: {
            select: {
              fileName: true,
              organization: {
                select: { name: true },
              },
            },
          },
        },
      }),
      prisma.extractedControl.count({ where: { reviewStatus: 'pending' } }),
    ]);

    res.json({
      pendingReview: pendingControls.map(control => ({
        id: control.id,
        code: control.code,
        title: control.title,
        category: control.category,
        confidence: control.confidence,
        createdAt: control.createdAt,
        documentName: control.sourceDocument.fileName,
        organizationName: control.sourceDocument.organization.name,
      })),
      total: totalPending,
    });
  } catch (error) {
    console.error('Get review queue error:', error);
    res.status(500).json({ message: 'Failed to get review queue' });
  }
});

// GET /api/controls-dashboard/admin/recent-activity
router.get('/admin/recent-activity', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 20;

    // Get recent frameworks
    const recentFrameworks = await prisma.framework.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        name: true,
        createdAt: true,
      },
    });

    // Get recent document uploads
    const recentDocuments = await prisma.sourceDocument.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        fileName: true,
        status: true,
        createdAt: true,
        organization: { select: { name: true } },
      },
    });

    // Get recent control extractions
    const recentExtractions = await prisma.extractedControl.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        code: true,
        title: true,
        reviewStatus: true,
        createdAt: true,
        sourceDocument: { select: { fileName: true } },
      },
    });

    // Get recent generation logs
    const recentGenerations = await prisma.frameworkGenerationLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        name: true,
        status: true,
        controlsGenerated: true,
        createdAt: true,
      },
    });

    // Combine and sort all activities
    const activities: Array<{
      type: string;
      description: string;
      timestamp: Date;
      metadata: Record<string, unknown>;
    }> = [];

    recentFrameworks.forEach(f => {
      activities.push({
        type: 'framework_created',
        description: `Framework "${f.name}" was created`,
        timestamp: f.createdAt,
        metadata: { frameworkId: f.id, frameworkName: f.name },
      });
    });

    recentDocuments.forEach(d => {
      activities.push({
        type: 'document_uploaded',
        description: `Document "${d.fileName}" uploaded by ${d.organization.name}`,
        timestamp: d.createdAt,
        metadata: { documentId: d.id, fileName: d.fileName, status: d.status },
      });
    });

    recentExtractions.forEach(e => {
      activities.push({
        type: 'control_extracted',
        description: `Control "${e.code}: ${e.title}" extracted from ${e.sourceDocument.fileName}`,
        timestamp: e.createdAt,
        metadata: { controlId: e.id, code: e.code, reviewStatus: e.reviewStatus },
      });
    });

    recentGenerations.forEach(g => {
      activities.push({
        type: 'framework_generation',
        description: `Framework generation "${g.name}" ${g.status} (${g.controlsGenerated} controls)`,
        timestamp: g.createdAt,
        metadata: { logId: g.id, name: g.name, status: g.status },
      });
    });

    // Sort by timestamp (newest first) and limit
    activities.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

    res.json({ activities: activities.slice(0, limit) });
  } catch (error) {
    console.error('Get recent activity error:', error);
    res.status(500).json({ message: 'Failed to get recent activity' });
  }
});

// ==========================================
// USER ENDPOINTS (organization-scoped)
// ==========================================

// All user routes require authentication
router.use(authenticate);

// GET /api/controls-dashboard/stats
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;
    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // Framework stats (frameworks are shared, but we can count usage)
    const [totalFrameworks, activeFrameworks] = await Promise.all([
      prisma.framework.count(),
      prisma.framework.count({ where: { isActive: true } }),
    ]);

    // Get frameworks used by this org's audits
    const usedFrameworks = await prisma.auditFramework.findMany({
      where: {
        audit: { organizationId },
      },
      select: { frameworkId: true },
      distinct: ['frameworkId'],
    });

    // Control stats
    const totalControls = await prisma.control.count();

    // Extraction stats for this org
    const [totalExtracted, pendingReview, approvedControls, rejectedControls] = await Promise.all([
      prisma.extractedControl.count({ where: { organizationId } }),
      prisma.extractedControl.count({ where: { organizationId, reviewStatus: 'pending' } }),
      prisma.extractedControl.count({ where: { organizationId, reviewStatus: 'approved' } }),
      prisma.extractedControl.count({ where: { organizationId, reviewStatus: 'rejected' } }),
    ]);

    // Average confidence for org's extractions
    const avgConfidenceResult = await prisma.extractedControl.aggregate({
      where: { organizationId },
      _avg: { confidence: true },
    });

    // Document stats for this org
    const [totalDocuments, approvedDocs, failedDocs, docsThisMonth] = await Promise.all([
      prisma.sourceDocument.count({ where: { organizationId } }),
      prisma.sourceDocument.count({ where: { organizationId, status: 'approved' } }),
      prisma.sourceDocument.count({ where: { organizationId, status: 'failed' } }),
      prisma.sourceDocument.count({
        where: {
          organizationId,
          createdAt: { gte: thisMonthStart },
        },
      }),
    ]);

    const successRate = totalDocuments > 0
      ? Math.round((approvedDocs / totalDocuments) * 100)
      : 0;

    res.json({
      frameworks: {
        total: totalFrameworks,
        active: activeFrameworks,
        used: usedFrameworks.length,
      },
      controls: {
        total: totalControls,
      },
      extraction: {
        total: totalExtracted,
        pending: pendingReview,
        approved: approvedControls,
        rejected: rejectedControls,
        avgConfidence: avgConfidenceResult._avg.confidence ?? 0,
      },
      documents: {
        total: totalDocuments,
        successRate,
        thisMonth: docsThisMonth,
      },
    });
  } catch (error) {
    console.error('Get controls dashboard stats error:', error);
    res.status(500).json({ message: 'Failed to get controls dashboard stats' });
  }
});

// GET /api/controls-dashboard/framework-coverage
router.get('/framework-coverage', async (_req: Request, res: Response) => {
  try {
    const frameworks = await prisma.framework.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
        version: true,
        createdAt: true,
        _count: {
          select: { controls: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    res.json({
      frameworks: frameworks.map(f => ({
        id: f.id,
        name: f.name,
        slug: f.slug,
        version: f.version,
        controlCount: f._count.controls,
        isActive: true,
        createdAt: f.createdAt,
      })),
    });
  } catch (error) {
    console.error('Get framework coverage error:', error);
    res.status(500).json({ message: 'Failed to get framework coverage' });
  }
});

// GET /api/controls-dashboard/category-distribution
router.get('/category-distribution', async (_req: Request, res: Response) => {
  try {
    const controls = await prisma.control.findMany({
      where: {
        framework: { isActive: true },
      },
      select: {
        category: true,
        framework: {
          select: { name: true },
        },
      },
    });

    const categoryMap: Record<string, { count: number; frameworks: Set<string> }> = {};
    let total = 0;

    controls.forEach(control => {
      const category = control.category || 'Uncategorized';
      if (!categoryMap[category]) {
        categoryMap[category] = { count: 0, frameworks: new Set() };
      }
      categoryMap[category].count++;
      categoryMap[category].frameworks.add(control.framework.name);
      total++;
    });

    const categories = Object.entries(categoryMap)
      .map(([name, data]) => ({
        name,
        count: data.count,
        percentage: total > 0 ? Math.round((data.count / total) * 100) : 0,
        frameworks: Array.from(data.frameworks),
      }))
      .sort((a, b) => b.count - a.count);

    res.json({ categories, total });
  } catch (error) {
    console.error('Get category distribution error:', error);
    res.status(500).json({ message: 'Failed to get category distribution' });
  }
});

// GET /api/controls-dashboard/review-queue
router.get('/review-queue', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;
    const limit = parseInt(req.query.limit as string) || 10;

    const [pendingControls, totalPending] = await Promise.all([
      prisma.extractedControl.findMany({
        where: {
          organizationId,
          reviewStatus: 'pending',
        },
        orderBy: [
          { confidence: 'desc' },
          { createdAt: 'desc' },
        ],
        take: limit,
        select: {
          id: true,
          code: true,
          title: true,
          category: true,
          confidence: true,
          createdAt: true,
          sourceDocument: {
            select: { fileName: true },
          },
        },
      }),
      prisma.extractedControl.count({
        where: { organizationId, reviewStatus: 'pending' },
      }),
    ]);

    res.json({
      pendingReview: pendingControls.map(control => ({
        id: control.id,
        code: control.code,
        title: control.title,
        category: control.category,
        confidence: control.confidence,
        createdAt: control.createdAt,
        documentName: control.sourceDocument.fileName,
      })),
      total: totalPending,
    });
  } catch (error) {
    console.error('Get review queue error:', error);
    res.status(500).json({ message: 'Failed to get review queue' });
  }
});

// GET /api/controls-dashboard/document-stats
router.get('/document-stats', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;
    const limit = parseInt(req.query.limit as string) || 10;

    const [total, byStatus, recentDocuments] = await Promise.all([
      prisma.sourceDocument.count({ where: { organizationId } }),
      prisma.sourceDocument.groupBy({
        by: ['status'],
        where: { organizationId },
        _count: { id: true },
      }),
      prisma.sourceDocument.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          fileName: true,
          fileType: true,
          fileSize: true,
          documentType: true,
          status: true,
          createdAt: true,
          _count: {
            select: { extractedControls: true },
          },
        },
      }),
    ]);

    const statusMap = byStatus.reduce((acc, item) => {
      acc[item.status] = item._count.id;
      return acc;
    }, {} as Record<string, number>);

    const approved = statusMap['approved'] || 0;
    const failed = statusMap['failed'] || 0;
    const completed = approved + failed;
    const successRate = completed > 0 ? Math.round((approved / completed) * 100) : 0;

    res.json({
      total,
      byStatus: {
        pending: statusMap['pending'] || 0,
        uploading: statusMap['uploading'] || 0,
        parsing: statusMap['parsing'] || 0,
        extracting: statusMap['extracting'] || 0,
        review: statusMap['review'] || 0,
        approved: statusMap['approved'] || 0,
        failed: statusMap['failed'] || 0,
      },
      successRate,
      recentDocuments: recentDocuments.map(doc => ({
        id: doc.id,
        fileName: doc.fileName,
        fileType: doc.fileType,
        fileSize: doc.fileSize,
        documentType: doc.documentType,
        status: doc.status,
        createdAt: doc.createdAt,
        extractedControlsCount: doc._count.extractedControls,
      })),
    });
  } catch (error) {
    console.error('Get document stats error:', error);
    res.status(500).json({ message: 'Failed to get document stats' });
  }
});

// GET /api/controls-dashboard/recent-activity
router.get('/recent-activity', async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;
    const limit = parseInt(req.query.limit as string) || 20;

    // Get recent document uploads for this org
    const recentDocuments = await prisma.sourceDocument.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        fileName: true,
        status: true,
        createdAt: true,
      },
    });

    // Get recent control extractions for this org
    const recentExtractions = await prisma.extractedControl.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        code: true,
        title: true,
        reviewStatus: true,
        createdAt: true,
        sourceDocument: { select: { fileName: true } },
      },
    });

    // Combine and sort activities
    const activities: Array<{
      type: string;
      description: string;
      timestamp: Date;
      metadata: Record<string, unknown>;
    }> = [];

    recentDocuments.forEach(d => {
      activities.push({
        type: 'document_uploaded',
        description: `Document "${d.fileName}" was uploaded`,
        timestamp: d.createdAt,
        metadata: { documentId: d.id, fileName: d.fileName, status: d.status },
      });
    });

    recentExtractions.forEach(e => {
      activities.push({
        type: 'control_extracted',
        description: `Control "${e.code}: ${e.title}" extracted from ${e.sourceDocument.fileName}`,
        timestamp: e.createdAt,
        metadata: { controlId: e.id, code: e.code, reviewStatus: e.reviewStatus },
      });
    });

    activities.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

    res.json({ activities: activities.slice(0, limit) });
  } catch (error) {
    console.error('Get recent activity error:', error);
    res.status(500).json({ message: 'Failed to get recent activity' });
  }
});

export default router;
