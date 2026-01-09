import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

// Non-viewer roles that can modify risks
const NON_VIEWER_ROLES = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager'] as const;

const router = Router();

// All routes require authentication
router.use(authenticate);

// Helper function to calculate risk score
function calculateRiskScore(likelihood: string, impact: string): number {
  const likelihoodScores: Record<string, number> = { low: 1, medium: 2, high: 3 };
  const impactScores: Record<string, number> = { low: 1, medium: 2, high: 3 };
  return likelihoodScores[likelihood] * impactScores[impact];
}

// GET /api/risks - List risks for the organization
router.get('/', async (req: Request, res: Response) => {
  try {
    const { status, category } = req.query;

    const where: any = {
      organizationId: req.user!.organizationId,
    };

    if (status) {
      where.status = status;
    }

    if (category) {
      where.category = category;
    }

    const risks = await prisma.risk.findMany({
      where,
      include: {
        owner: {
          select: {
            fullName: true,
          },
        },
        aiSystemLinks: {
          include: {
            aiSystem: {
              select: {
                name: true,
              },
            },
          },
        },
        actionItems: {
          select: {
            id: true,
            status: true,
          },
        },
      },
      orderBy: [
        { riskScore: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    res.json({ risks });
  } catch (error) {
    console.error('Get risks error:', error);
    res.status(500).json({ message: 'Failed to get risks' });
  }
});

// GET /api/risks/export/csv - Export risk register as CSV (must be before /:id route)
router.get('/export/csv', async (req: Request, res: Response) => {
  try {
    const risks = await prisma.risk.findMany({
      where: {
        organizationId: req.user!.organizationId,
      },
      include: {
        owner: {
          select: {
            fullName: true,
          },
        },
        aiSystemLinks: {
          include: {
            aiSystem: {
              select: {
                name: true,
              },
            },
          },
        },
        actionItems: {
          select: {
            id: true,
            status: true,
          },
        },
      },
      orderBy: [
        { riskScore: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    // Generate CSV header
    const headers = [
      'ID',
      'Title',
      'Category',
      'Description',
      'Likelihood',
      'Impact',
      'Risk Score',
      'Status',
      'Mitigation Strategy',
      'Owner',
      'Linked AI Systems',
      'Action Items (Total)',
      'Action Items (Completed)',
      'Due Date',
      'Created At',
      'Updated At',
    ];

    // Generate CSV rows
    const rows = risks.map((risk: any) => {
      const linkedSystems = risk.aiSystemLinks.map((link: any) => link.aiSystem.name).join('; ');
      const totalActions = risk.actionItems.length;
      const completedActions = risk.actionItems.filter((a: any) => a.status === 'completed').length;

      return [
        risk.id,
        `"${(risk.title || '').replace(/"/g, '""')}"`,
        risk.category || '',
        `"${(risk.description || '').replace(/"/g, '""')}"`,
        risk.likelihood || '',
        risk.impact || '',
        risk.riskScore || '',
        risk.status || '',
        `"${(risk.mitigationStrategy || '').replace(/"/g, '""')}"`,
        risk.owner?.fullName || '',
        `"${linkedSystems}"`,
        totalActions,
        completedActions,
        risk.dueDate ? new Date(risk.dueDate).toISOString().split('T')[0] : '',
        new Date(risk.createdAt).toISOString().split('T')[0],
        new Date(risk.updatedAt).toISOString().split('T')[0],
      ];
    });

    // Build CSV content
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(',')),
    ].join('\n');

    // Set headers for CSV download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="risk-register-${Date.now()}.csv"`);
    res.send(csvContent);
  } catch (error) {
    console.error('Export risks CSV error:', error);
    res.status(500).json({ message: 'Failed to export risks' });
  }
});

// GET /api/risks/:id - Get risk details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const risk = await prisma.risk.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        owner: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        aiSystemLinks: {
          include: {
            aiSystem: true,
          },
        },
        controlLinks: {
          include: {
            control: {
              include: {
                framework: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        },
        actionItems: {
          include: {
            assignee: {
              select: {
                fullName: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    if (!risk) {
      return res.status(404).json({ message: 'Risk not found' });
    }

    res.json({ risk });
  } catch (error) {
    console.error('Get risk error:', error);
    res.status(500).json({ message: 'Failed to get risk' });
  }
});

// POST /api/risks - Create a new risk (non-viewer roles only)
router.post('/', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const {
      title,
      description,
      category,
      likelihood,
      impact,
      ownerId,
      mitigationPlan,
      dueDate,
      aiSystemIds,
    } = req.body;

    if (!title || !category || !likelihood || !impact) {
      return res.status(400).json({
        message: 'Title, category, likelihood, and impact are required',
      });
    }

    const riskScore = calculateRiskScore(likelihood, impact);

    const risk = await prisma.risk.create({
      data: {
        title,
        description: description || '',
        category,
        likelihood,
        impact,
        riskScore,
        status: 'open',
        ownerId: ownerId || null,
        mitigationPlan: mitigationPlan || null,
        dueDate: dueDate ? new Date(dueDate) : null,
        organizationId: req.user!.organizationId,
      },
    });

    // Link AI systems if provided
    if (aiSystemIds && aiSystemIds.length > 0) {
      await prisma.riskAiSystemLink.createMany({
        data: aiSystemIds.map((aiSystemId: string) => ({
          riskId: risk.id,
          aiSystemId,
        })),
      });
    }

    res.status(201).json({ risk });
  } catch (error) {
    console.error('Create risk error:', error);
    res.status(500).json({ message: 'Failed to create risk' });
  }
});

// PUT /api/risks/:id - Update a risk (non-viewer roles only)
router.put('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      category,
      likelihood,
      impact,
      status,
      ownerId,
      mitigationPlan,
      dueDate,
    } = req.body;

    // Verify risk belongs to organization
    const existingRisk = await prisma.risk.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingRisk) {
      return res.status(404).json({ message: 'Risk not found' });
    }

    // Calculate new risk score if likelihood or impact changed
    const newLikelihood = likelihood || existingRisk.likelihood;
    const newImpact = impact || existingRisk.impact;
    const riskScore = calculateRiskScore(newLikelihood, newImpact);

    const risk = await prisma.risk.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(description !== undefined && { description }),
        ...(category && { category }),
        ...(likelihood && { likelihood }),
        ...(impact && { impact }),
        ...(status && { status }),
        ...(ownerId !== undefined && { ownerId: ownerId || null }),
        ...(mitigationPlan !== undefined && { mitigationPlan: mitigationPlan || null }),
        ...(dueDate !== undefined && { dueDate: dueDate ? new Date(dueDate) : null }),
        riskScore,
      },
    });

    res.json({ risk });
  } catch (error) {
    console.error('Update risk error:', error);
    res.status(500).json({ message: 'Failed to update risk' });
  }
});

// DELETE /api/risks/:id - Delete a risk (non-viewer roles only)
router.delete('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify risk belongs to organization
    const existingRisk = await prisma.risk.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingRisk) {
      return res.status(404).json({ message: 'Risk not found' });
    }

    // Delete related records first
    await prisma.riskActionItem.deleteMany({ where: { riskId: id } });
    await prisma.riskAiSystemLink.deleteMany({ where: { riskId: id } });
    await prisma.riskControlLink.deleteMany({ where: { riskId: id } });

    await prisma.risk.delete({ where: { id } });

    res.json({ message: 'Risk deleted successfully' });
  } catch (error) {
    console.error('Delete risk error:', error);
    res.status(500).json({ message: 'Failed to delete risk' });
  }
});

// GET /api/risks/:id/action-items - Get action items for a risk
router.get('/:id/action-items', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify risk belongs to organization
    const risk = await prisma.risk.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!risk) {
      return res.status(404).json({ message: 'Risk not found' });
    }

    const actionItems = await prisma.riskActionItem.findMany({
      where: { riskId: id },
      include: {
        assignee: {
          select: {
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ actionItems });
  } catch (error) {
    console.error('Get action items error:', error);
    res.status(500).json({ message: 'Failed to get action items' });
  }
});

// POST /api/risks/:id/action-items - Create an action item (non-viewer roles only)
router.post('/:id/action-items', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { title, description, assigneeId, dueDate } = req.body;

    if (!title) {
      return res.status(400).json({ message: 'Title is required' });
    }

    // Verify risk belongs to organization
    const risk = await prisma.risk.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!risk) {
      return res.status(404).json({ message: 'Risk not found' });
    }

    const actionItem = await prisma.riskActionItem.create({
      data: {
        riskId: id,
        title,
        description: description || null,
        assigneeId: assigneeId || null,
        dueDate: dueDate ? new Date(dueDate) : null,
        status: 'open',
      },
    });

    res.status(201).json({ actionItem });
  } catch (error) {
    console.error('Create action item error:', error);
    res.status(500).json({ message: 'Failed to create action item' });
  }
});

// PUT /api/risks/:id/action-items/:actionItemId - Update an action item
router.put('/:id/action-items/:actionItemId', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, actionItemId } = req.params;
    const { title, description, assigneeId, dueDate, status } = req.body;

    // Verify risk belongs to organization
    const risk = await prisma.risk.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!risk) {
      res.status(404).json({ message: 'Risk not found' });
      return;
    }

    // Verify action item belongs to this risk
    const existingItem = await prisma.riskActionItem.findFirst({
      where: {
        id: actionItemId,
        riskId: id,
      },
    });

    if (!existingItem) {
      res.status(404).json({ message: 'Action item not found' });
      return;
    }

    const actionItem = await prisma.riskActionItem.update({
      where: { id: actionItemId },
      data: {
        title: title !== undefined ? title : existingItem.title,
        description: description !== undefined ? description : existingItem.description,
        assigneeId: assigneeId !== undefined ? (assigneeId || null) : existingItem.assigneeId,
        dueDate: dueDate !== undefined ? (dueDate ? new Date(dueDate) : null) : existingItem.dueDate,
        status: status !== undefined ? status : existingItem.status,
      },
      include: {
        assignee: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    res.json({ actionItem });
  } catch (error) {
    console.error('Update action item error:', error);
    res.status(500).json({ message: 'Failed to update action item' });
  }
});

// DELETE /api/risks/:id/action-items/:actionItemId - Delete an action item
router.delete('/:id/action-items/:actionItemId', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, actionItemId } = req.params;

    // Verify risk belongs to organization
    const risk = await prisma.risk.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!risk) {
      res.status(404).json({ message: 'Risk not found' });
      return;
    }

    // Verify action item belongs to this risk
    const existingItem = await prisma.riskActionItem.findFirst({
      where: {
        id: actionItemId,
        riskId: id,
      },
    });

    if (!existingItem) {
      res.status(404).json({ message: 'Action item not found' });
      return;
    }

    await prisma.riskActionItem.delete({
      where: { id: actionItemId },
    });

    res.json({ message: 'Action item deleted successfully' });
  } catch (error) {
    console.error('Delete action item error:', error);
    res.status(500).json({ message: 'Failed to delete action item' });
  }
});

export default router;
