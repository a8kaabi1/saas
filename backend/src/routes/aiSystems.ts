import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

// Non-viewer roles that can modify AI systems
const NON_VIEWER_ROLES = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager'] as const;

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/ai-systems - List AI systems for the organization
router.get('/', async (req: Request, res: Response) => {
  try {
    const aiSystems = await prisma.aiSystem.findMany({
      where: {
        organizationId: req.user!.organizationId,
      },
      include: {
        frameworks: {
          include: {
            framework: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ aiSystems });
  } catch (error) {
    console.error('Get AI systems error:', error);
    res.status(500).json({ message: 'Failed to get AI systems' });
  }
});

// GET /api/ai-systems/:id - Get AI system details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const aiSystem = await prisma.aiSystem.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        frameworks: {
          include: {
            framework: true,
          },
        },
        auditAiSystems: {
          include: {
            audit: {
              select: {
                id: true,
                name: true,
                status: true,
                overallScore: true,
                completedAt: true,
              },
            },
          },
        },
        vendorAiSystemLinks: {
          include: {
            vendor: {
              select: {
                id: true,
                name: true,
                category: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!aiSystem) {
      return res.status(404).json({ message: 'AI system not found' });
    }

    res.json({ aiSystem });
  } catch (error) {
    console.error('Get AI system error:', error);
    res.status(500).json({ message: 'Failed to get AI system' });
  }
});

// POST /api/ai-systems - Create a new AI system (non-viewer roles only)
router.post('/', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const {
      name,
      description,
      systemOwner,
      businessUnit,
      deploymentStage,
      environment,
      isThirdParty,
      vendorName,
      modelProvider,
      modelVersion,
      dataSourcesDescription,
      dataSensitivity,
      riskTier,
      euAiActCategory,
      impactDomain,
      lifecycleStatus,
      startDate,
    } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const aiSystem = await prisma.aiSystem.create({
      data: {
        name,
        description: description || null,
        systemOwner: systemOwner || null,
        businessUnit: businessUnit || null,
        deploymentStage: deploymentStage || 'research',
        environment: environment || 'cloud',
        isThirdParty: isThirdParty || false,
        vendorName: vendorName || null,
        modelProvider: modelProvider || null,
        modelVersion: modelVersion || null,
        dataSourcesDescription: dataSourcesDescription || null,
        dataSensitivity: dataSensitivity || 'internal',
        riskTier: riskTier || 'low',
        euAiActCategory: euAiActCategory || 'minimal',
        impactDomain: impactDomain || null,
        lifecycleStatus: lifecycleStatus || 'active',
        startDate: startDate ? new Date(startDate) : null,
        organizationId: req.user!.organizationId,
      },
    });

    res.status(201).json({ aiSystem });
  } catch (error) {
    console.error('Create AI system error:', error);
    res.status(500).json({ message: 'Failed to create AI system' });
  }
});

// PUT /api/ai-systems/:id - Update an AI system (non-viewer roles only)
router.put('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Verify AI system belongs to organization
    const existingSystem = await prisma.aiSystem.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingSystem) {
      return res.status(404).json({ message: 'AI system not found' });
    }

    // Remove non-updatable fields
    delete updateData.id;
    delete updateData.organizationId;
    delete updateData.createdAt;

    const aiSystem = await prisma.aiSystem.update({
      where: { id },
      data: updateData,
    });

    res.json({ aiSystem });
  } catch (error) {
    console.error('Update AI system error:', error);
    res.status(500).json({ message: 'Failed to update AI system' });
  }
});

// DELETE /api/ai-systems/:id - Delete an AI system (non-viewer roles only)
router.delete('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify AI system belongs to organization
    const existingSystem = await prisma.aiSystem.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingSystem) {
      return res.status(404).json({ message: 'AI system not found' });
    }

    // Delete related records first
    await prisma.aiSystemFramework.deleteMany({ where: { aiSystemId: id } });
    await prisma.auditAiSystem.deleteMany({ where: { aiSystemId: id } });
    await prisma.riskAiSystemLink.deleteMany({ where: { aiSystemId: id } });
    await prisma.vendorAiSystemLink.deleteMany({ where: { aiSystemId: id } });

    await prisma.aiSystem.delete({ where: { id } });

    res.json({ message: 'AI system deleted successfully' });
  } catch (error) {
    console.error('Delete AI system error:', error);
    res.status(500).json({ message: 'Failed to delete AI system' });
  }
});

export default router;
