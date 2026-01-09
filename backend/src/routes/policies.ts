import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

// Roles that can create/manage policies (non-viewer roles)
const NON_VIEWER_ROLES = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager'] as const;

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/policies - List policies for the organization
router.get('/', async (req: Request, res: Response): Promise<void> => {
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

    const policies = await prisma.policy.findMany({
      where,
      include: {
        owner: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        versions: {
          orderBy: {
            versionNumber: 'desc',
          },
          take: 1,
          select: {
            id: true,
            versionNumber: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            versions: true,
          },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
    });

    res.json({ policies });
  } catch (error) {
    console.error('Get policies error:', error);
    res.status(500).json({ message: 'Failed to get policies' });
  }
});

// GET /api/policies/:id - Get policy details
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const policy = await prisma.policy.findFirst({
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
        versions: {
          orderBy: {
            versionNumber: 'desc',
          },
          include: {
            createdBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
            approvedBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
        controlMappings: {
          include: {
            control: {
              select: {
                id: true,
                code: true,
                title: true,
              },
            },
          },
        },
      },
    });

    if (!policy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    res.json({ policy });
  } catch (error) {
    console.error('Get policy error:', error);
    res.status(500).json({ message: 'Failed to get policy' });
  }
});

// POST /api/policies - Create a new policy (non-viewer roles only)
router.post('/', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      title,
      summary,
      category,
      content,
      effectiveDate,
      reviewDate,
    } = req.body;

    if (!title) {
      res.status(400).json({ message: 'Title is required' });
      return;
    }

    if (!content) {
      res.status(400).json({ message: 'Content is required' });
      return;
    }

    // Create policy with initial version in a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create the policy
      const policy = await tx.policy.create({
        data: {
          organizationId: req.user!.organizationId,
          title,
          summary: summary || null,
          category: category || null,
          ownerId: req.user!.id,
          effectiveDate: effectiveDate ? new Date(effectiveDate) : null,
          reviewDate: reviewDate ? new Date(reviewDate) : null,
          status: 'draft',
        },
      });

      // Create the first version
      const version = await tx.policyVersion.create({
        data: {
          policyId: policy.id,
          versionNumber: 1,
          content,
          createdById: req.user!.id,
        },
      });

      // Update policy with current version
      await tx.policy.update({
        where: { id: policy.id },
        data: { currentVersionId: version.id },
      });

      return { policy, version };
    });

    res.status(201).json({
      policy: result.policy,
      version: result.version,
    });
  } catch (error) {
    console.error('Create policy error:', error);
    res.status(500).json({ message: 'Failed to create policy' });
  }
});

// PUT /api/policies/:id - Update a policy (non-viewer roles only)
router.put('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const {
      title,
      summary,
      category,
      content,
      effectiveDate,
      reviewDate,
      status,
      revisionNotes,
    } = req.body;

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    // If content is updated, create a new version
    let newVersion = null;
    if (content) {
      const latestVersion = existingPolicy.versions[0];
      const newVersionNumber = latestVersion ? latestVersion.versionNumber + 1 : 1;

      newVersion = await prisma.policyVersion.create({
        data: {
          policyId: id,
          versionNumber: newVersionNumber,
          content,
          revisionNotes: revisionNotes || null,
          createdById: req.user!.id,
        },
      });
    }

    // Update policy metadata
    const policy = await prisma.policy.update({
      where: { id },
      data: {
        title: title || existingPolicy.title,
        summary: summary !== undefined ? summary : existingPolicy.summary,
        category: category !== undefined ? category : existingPolicy.category,
        effectiveDate: effectiveDate ? new Date(effectiveDate) : existingPolicy.effectiveDate,
        reviewDate: reviewDate ? new Date(reviewDate) : existingPolicy.reviewDate,
        status: status || existingPolicy.status,
        currentVersionId: newVersion?.id || existingPolicy.currentVersionId,
      },
      include: {
        owner: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    res.json({ policy, version: newVersion });
  } catch (error) {
    console.error('Update policy error:', error);
    res.status(500).json({ message: 'Failed to update policy' });
  }
});

// POST /api/policies/:id/publish - Publish a policy (non-viewer roles only)
router.post('/:id/publish', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    const policy = await prisma.policy.update({
      where: { id },
      data: {
        status: 'published',
        effectiveDate: existingPolicy.effectiveDate || new Date(),
      },
    });

    res.json({ policy, message: 'Policy published successfully' });
  } catch (error) {
    console.error('Publish policy error:', error);
    res.status(500).json({ message: 'Failed to publish policy' });
  }
});

// POST /api/policies/:id/archive - Archive a policy (non-viewer roles only)
router.post('/:id/archive', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    const policy = await prisma.policy.update({
      where: { id },
      data: {
        status: 'archived',
      },
    });

    res.json({ policy, message: 'Policy archived successfully' });
  } catch (error) {
    console.error('Archive policy error:', error);
    res.status(500).json({ message: 'Failed to archive policy' });
  }
});

// POST /api/policies/:id/submit-for-review - Submit a policy for review (non-viewer roles only)
router.post('/:id/submit-for-review', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify policy belongs to organization and is draft
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    if (existingPolicy.status !== 'draft') {
      res.status(400).json({ message: 'Only draft policies can be submitted for review' });
      return;
    }

    const policy = await prisma.policy.update({
      where: { id },
      data: {
        status: 'under_review',
      },
    });

    res.json({ policy, message: 'Policy submitted for review' });
  } catch (error) {
    console.error('Submit policy for review error:', error);
    res.status(500).json({ message: 'Failed to submit policy for review' });
  }
});

// POST /api/policies/:id/approve - Approve a policy (org_admin or audit_manager)
router.post('/:id/approve', authorize('org_admin', 'audit_manager'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { comments } = req.body;

    // Verify policy belongs to organization and is under review
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    if (existingPolicy.status !== 'under_review') {
      res.status(400).json({ message: 'Only policies under review can be approved' });
      return;
    }

    const currentVersion = existingPolicy.versions[0];
    if (!currentVersion) {
      res.status(400).json({ message: 'Policy has no versions' });
      return;
    }

    // Create approval record and update version
    const result = await prisma.$transaction(async (tx) => {
      // Create approval record
      const approval = await tx.policyApproval.create({
        data: {
          policyVersionId: currentVersion.id,
          reviewerId: req.user!.id,
          status: 'approved',
          comments: comments || null,
          reviewedAt: new Date(),
        },
      });

      // Update version with approver info
      await tx.policyVersion.update({
        where: { id: currentVersion.id },
        data: {
          approvedById: req.user!.id,
          approvedAt: new Date(),
        },
      });

      // Update policy status to published
      const policy = await tx.policy.update({
        where: { id },
        data: {
          status: 'published',
          effectiveDate: existingPolicy.effectiveDate || new Date(),
        },
      });

      return { policy, approval };
    });

    res.json({ policy: result.policy, approval: result.approval, message: 'Policy approved and published' });
  } catch (error) {
    console.error('Approve policy error:', error);
    res.status(500).json({ message: 'Failed to approve policy' });
  }
});

// POST /api/policies/:id/reject - Reject a policy (org_admin or audit_manager)
router.post('/:id/reject', authorize('org_admin', 'audit_manager'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { comments } = req.body;

    if (!comments) {
      res.status(400).json({ message: 'Comments are required when rejecting a policy' });
      return;
    }

    // Verify policy belongs to organization and is under review
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    if (existingPolicy.status !== 'under_review') {
      res.status(400).json({ message: 'Only policies under review can be rejected' });
      return;
    }

    const currentVersion = existingPolicy.versions[0];
    if (!currentVersion) {
      res.status(400).json({ message: 'Policy has no versions' });
      return;
    }

    // Create rejection record and revert status
    const result = await prisma.$transaction(async (tx) => {
      // Create rejection record
      const approval = await tx.policyApproval.create({
        data: {
          policyVersionId: currentVersion.id,
          reviewerId: req.user!.id,
          status: 'rejected',
          comments,
          reviewedAt: new Date(),
        },
      });

      // Revert policy status to draft
      const policy = await tx.policy.update({
        where: { id },
        data: {
          status: 'draft',
        },
      });

      return { policy, approval };
    });

    res.json({ policy: result.policy, approval: result.approval, message: 'Policy rejected and returned to draft' });
  } catch (error) {
    console.error('Reject policy error:', error);
    res.status(500).json({ message: 'Failed to reject policy' });
  }
});

// DELETE /api/policies/:id - Delete a policy (org_admin only)
router.delete('/:id', authorize('org_admin'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    // Delete policy (cascade will handle versions and mappings)
    await prisma.policy.delete({ where: { id } });

    res.json({ message: 'Policy deleted successfully' });
  } catch (error) {
    console.error('Delete policy error:', error);
    res.status(500).json({ message: 'Failed to delete policy' });
  }
});

// POST /api/policies/:id/controls - Map controls to policy (non-viewer roles only)
router.post('/:id/controls', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { controlIds } = req.body;

    if (!controlIds || !Array.isArray(controlIds)) {
      res.status(400).json({ message: 'Control IDs array is required' });
      return;
    }

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    // Create mappings (skip duplicates with skipDuplicates)
    const mappings = await prisma.policyControlMapping.createMany({
      data: controlIds.map((controlId: string) => ({
        policyId: id,
        controlId,
      })),
      skipDuplicates: true,
    });

    // Get updated policy with control mappings
    const policy = await prisma.policy.findUnique({
      where: { id },
      include: {
        controlMappings: {
          include: {
            control: {
              select: {
                id: true,
                code: true,
                title: true,
              },
            },
          },
        },
      },
    });

    res.json({ policy, mappingsCreated: mappings.count, message: 'Controls mapped successfully' });
  } catch (error) {
    console.error('Map controls to policy error:', error);
    res.status(500).json({ message: 'Failed to map controls to policy' });
  }
});

// PUT /api/policies/:id/controls - Replace all control mappings for policy (non-viewer roles only)
router.put('/:id/controls', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { controlIds } = req.body;

    if (!controlIds || !Array.isArray(controlIds)) {
      res.status(400).json({ message: 'Control IDs array is required' });
      return;
    }

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    // Replace all mappings in a transaction
    await prisma.$transaction(async (tx) => {
      // Delete existing mappings
      await tx.policyControlMapping.deleteMany({
        where: { policyId: id },
      });

      // Create new mappings
      if (controlIds.length > 0) {
        await tx.policyControlMapping.createMany({
          data: controlIds.map((controlId: string) => ({
            policyId: id,
            controlId,
          })),
        });
      }
    });

    // Get updated policy with control mappings
    const policy = await prisma.policy.findUnique({
      where: { id },
      include: {
        controlMappings: {
          include: {
            control: {
              select: {
                id: true,
                code: true,
                title: true,
              },
            },
          },
        },
      },
    });

    res.json({ policy, message: 'Control mappings updated successfully' });
  } catch (error) {
    console.error('Update control mappings error:', error);
    res.status(500).json({ message: 'Failed to update control mappings' });
  }
});

// DELETE /api/policies/:id/controls/:controlId - Remove a control mapping (non-viewer roles only)
router.delete('/:id/controls/:controlId', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, controlId } = req.params;

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    // Delete the mapping
    await prisma.policyControlMapping.deleteMany({
      where: {
        policyId: id,
        controlId,
      },
    });

    res.json({ message: 'Control mapping removed successfully' });
  } catch (error) {
    console.error('Remove control mapping error:', error);
    res.status(500).json({ message: 'Failed to remove control mapping' });
  }
});

// GET /api/policies/:id/versions - Get all versions of a policy
router.get('/:id/versions', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    const versions = await prisma.policyVersion.findMany({
      where: { policyId: id },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        approvedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        versionNumber: 'desc',
      },
    });

    res.json({ versions });
  } catch (error) {
    console.error('Get policy versions error:', error);
    res.status(500).json({ message: 'Failed to get policy versions' });
  }
});

// GET /api/policies/:id/versions/:versionId - Get specific version content
router.get('/:id/versions/:versionId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, versionId } = req.params;

    // Verify policy belongs to organization
    const existingPolicy = await prisma.policy.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingPolicy) {
      res.status(404).json({ message: 'Policy not found' });
      return;
    }

    const version = await prisma.policyVersion.findFirst({
      where: {
        id: versionId,
        policyId: id,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        approvedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (!version) {
      res.status(404).json({ message: 'Version not found' });
      return;
    }

    res.json({ version });
  } catch (error) {
    console.error('Get policy version error:', error);
    res.status(500).json({ message: 'Failed to get policy version' });
  }
});

export default router;
