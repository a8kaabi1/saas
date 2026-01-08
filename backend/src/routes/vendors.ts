import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

// Non-viewer roles that can modify vendors
const NON_VIEWER_ROLES = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager'] as const;

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/vendors - List vendors for the organization
router.get('/', async (req: Request, res: Response) => {
  try {
    const vendors = await prisma.vendor.findMany({
      where: {
        organizationId: req.user!.organizationId,
      },
      include: {
        aiSystemLinks: {
          include: {
            aiSystem: {
              select: {
                name: true,
              },
            },
          },
        },
        assessments: {
          select: {
            id: true,
            riskLevel: true,
            assessmentDate: true,
          },
          orderBy: {
            assessmentDate: 'desc',
          },
          take: 1,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ vendors });
  } catch (error) {
    console.error('Get vendors error:', error);
    res.status(500).json({ message: 'Failed to get vendors' });
  }
});

// GET /api/vendors/:id - Get vendor details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        aiSystemLinks: {
          include: {
            aiSystem: true,
          },
        },
        assessments: {
          orderBy: {
            assessmentDate: 'desc',
          },
        },
        evidence: {
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    res.json({ vendor });
  } catch (error) {
    console.error('Get vendor error:', error);
    res.status(500).json({ message: 'Failed to get vendor' });
  }
});

// POST /api/vendors - Create a new vendor (non-viewer roles only)
router.post('/', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const {
      name,
      servicesProvided,
      category,
      contractStartDate,
      contractEndDate,
      renewalTerms,
      riskTier,
      hasDpa,
      notes,
    } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const vendor = await prisma.vendor.create({
      data: {
        name,
        servicesProvided: servicesProvided || null,
        category: category || null,
        contractStartDate: contractStartDate ? new Date(contractStartDate) : null,
        contractEndDate: contractEndDate ? new Date(contractEndDate) : null,
        renewalTerms: renewalTerms || null,
        riskTier: riskTier || 'medium',
        hasDpa: hasDpa || false,
        notes: notes || null,
        status: 'active',
        organizationId: req.user!.organizationId,
      },
    });

    res.status(201).json({ vendor });
  } catch (error) {
    console.error('Create vendor error:', error);
    res.status(500).json({ message: 'Failed to create vendor' });
  }
});

// PUT /api/vendors/:id - Update a vendor (non-viewer roles only)
router.put('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Verify vendor belongs to organization
    const existingVendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingVendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    // Remove non-updatable fields
    delete updateData.id;
    delete updateData.organizationId;
    delete updateData.createdAt;

    // Handle date fields
    if (updateData.contractStartDate) {
      updateData.contractStartDate = new Date(updateData.contractStartDate);
    }
    if (updateData.contractEndDate) {
      updateData.contractEndDate = new Date(updateData.contractEndDate);
    }

    const vendor = await prisma.vendor.update({
      where: { id },
      data: updateData,
    });

    res.json({ vendor });
  } catch (error) {
    console.error('Update vendor error:', error);
    res.status(500).json({ message: 'Failed to update vendor' });
  }
});

// POST /api/vendors/:id/ai-systems - Link vendor to AI system (non-viewer roles only)
router.post('/:id/ai-systems', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { aiSystemId } = req.body;

    if (!aiSystemId) {
      return res.status(400).json({ message: 'AI system ID is required' });
    }

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    // Verify AI system belongs to organization
    const aiSystem = await prisma.aiSystem.findFirst({
      where: {
        id: aiSystemId,
        organizationId: req.user!.organizationId,
      },
    });

    if (!aiSystem) {
      return res.status(404).json({ message: 'AI system not found' });
    }

    // Create link (will fail if already exists due to unique constraint)
    const link = await prisma.vendorAiSystemLink.create({
      data: {
        vendorId: id,
        aiSystemId,
      },
      include: {
        aiSystem: {
          select: {
            name: true,
          },
        },
      },
    });

    res.status(201).json({ link });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return res.status(400).json({ message: 'Link already exists' });
    }
    console.error('Link vendor to AI system error:', error);
    res.status(500).json({ message: 'Failed to link vendor to AI system' });
  }
});

// DELETE /api/vendors/:id/ai-systems/:aiSystemId - Unlink vendor from AI system (non-viewer roles only)
router.delete('/:id/ai-systems/:aiSystemId', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id, aiSystemId } = req.params;

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    // Delete the link
    await prisma.vendorAiSystemLink.deleteMany({
      where: {
        vendorId: id,
        aiSystemId,
      },
    });

    res.json({ message: 'AI system unlinked successfully' });
  } catch (error) {
    console.error('Unlink vendor from AI system error:', error);
    res.status(500).json({ message: 'Failed to unlink vendor from AI system' });
  }
});

// DELETE /api/vendors/:id - Delete a vendor (non-viewer roles only)
router.delete('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify vendor belongs to organization
    const existingVendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingVendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    // Delete related records first
    await prisma.vendorEvidence.deleteMany({ where: { vendorId: id } });
    await prisma.vendorAssessment.deleteMany({ where: { vendorId: id } });
    await prisma.vendorAiSystemLink.deleteMany({ where: { vendorId: id } });

    await prisma.vendor.delete({ where: { id } });

    res.json({ message: 'Vendor deleted successfully' });
  } catch (error) {
    console.error('Delete vendor error:', error);
    res.status(500).json({ message: 'Failed to delete vendor' });
  }
});

export default router;
