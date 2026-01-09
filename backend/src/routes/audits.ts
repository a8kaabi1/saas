import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, requireActiveSubscription } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/audits - List audits for the organization
router.get('/', async (req: Request, res: Response) => {
  try {
    const audits = await prisma.audit.findMany({
      where: {
        organizationId: req.user!.organizationId,
      },
      include: {
        package: {
          select: {
            name: true,
          },
        },
        createdBy: {
          select: {
            fullName: true,
          },
        },
        frameworks: {
          include: {
            framework: {
              select: {
                name: true,
              },
            },
          },
        },
        aiSystems: {
          include: {
            aiSystem: {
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

    res.json({ audits });
  } catch (error) {
    console.error('Get audits error:', error);
    res.status(500).json({ message: 'Failed to get audits' });
  }
});

// GET /api/audits/:id - Get audit details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        package: true,
        createdBy: {
          select: {
            fullName: true,
            email: true,
          },
        },
        frameworks: {
          include: {
            framework: true,
          },
        },
        aiSystems: {
          include: {
            aiSystem: true,
          },
        },
        responses: {
          include: {
            question: true,
          },
        },
        evidenceFiles: true,
      },
    });

    if (!audit) {
      return res.status(404).json({ message: 'Audit not found' });
    }

    res.json({ audit });
  } catch (error) {
    console.error('Get audit error:', error);
    res.status(500).json({ message: 'Failed to get audit' });
  }
});

// POST /api/audits - Create a new audit (org_admin or audit_manager only, requires active subscription)
router.post('/', authorize('org_admin', 'audit_manager'), requireActiveSubscription, async (req: Request, res: Response) => {
  try {
    const { name, description, packageId, aiSystemIds, frameworkIds } = req.body;

    if (!name || !packageId) {
      return res.status(400).json({ message: 'Name and package are required' });
    }

    // Get the package to check limits
    const packageInfo = await prisma.package.findUnique({
      where: { id: packageId },
    });

    if (!packageInfo) {
      return res.status(400).json({ message: 'Invalid package selected' });
    }

    // Check framework limits (999 or -1 means unlimited)
    const frameworkCount = frameworkIds?.length || 0;
    if (packageInfo.maxFrameworks !== 999 && packageInfo.maxFrameworks !== -1 && frameworkCount > packageInfo.maxFrameworks) {
      return res.status(403).json({
        message: `Your ${packageInfo.name} plan allows a maximum of ${packageInfo.maxFrameworks} framework${packageInfo.maxFrameworks !== 1 ? 's' : ''} per audit. Please upgrade to add more frameworks.`,
        code: 'PACKAGE_LIMIT_EXCEEDED',
        limitType: 'frameworks',
        currentLimit: packageInfo.maxFrameworks,
        requested: frameworkCount,
        requiresUpgrade: true,
      });
    }

    // Check AI systems limits (999 or -1 means unlimited)
    const aiSystemCount = aiSystemIds?.length || 0;
    if (packageInfo.maxAiSystemsPerAudit !== 999 && packageInfo.maxAiSystemsPerAudit !== -1 && aiSystemCount > packageInfo.maxAiSystemsPerAudit) {
      return res.status(403).json({
        message: `Your ${packageInfo.name} plan allows a maximum of ${packageInfo.maxAiSystemsPerAudit} AI system${packageInfo.maxAiSystemsPerAudit !== 1 ? 's' : ''} per audit. Please upgrade to add more AI systems.`,
        code: 'PACKAGE_LIMIT_EXCEEDED',
        limitType: 'aiSystems',
        currentLimit: packageInfo.maxAiSystemsPerAudit,
        requested: aiSystemCount,
        requiresUpgrade: true,
      });
    }

    // Get the subscription to check if it's in trial
    const subscription = await prisma.subscription.findFirst({
      where: {
        organizationId: req.user!.organizationId,
      },
    });

    const audit = await prisma.audit.create({
      data: {
        name,
        description: description || null,
        organizationId: req.user!.organizationId,
        packageId,
        createdById: req.user!.id,
        status: 'draft',
        isTrial: subscription?.status === 'trial',
      },
    });

    // Link AI systems if provided
    if (aiSystemIds && aiSystemIds.length > 0) {
      await prisma.auditAiSystem.createMany({
        data: aiSystemIds.map((aiSystemId: string) => ({
          auditId: audit.id,
          aiSystemId,
        })),
      });
    }

    // Link frameworks if provided
    if (frameworkIds && frameworkIds.length > 0) {
      await prisma.auditFramework.createMany({
        data: frameworkIds.map((frameworkId: string) => ({
          auditId: audit.id,
          frameworkId,
          complianceStatus: 'pending',
        })),
      });
    }

    res.status(201).json({ audit });
  } catch (error) {
    console.error('Create audit error:', error);
    res.status(500).json({ message: 'Failed to create audit' });
  }
});

// PUT /api/audits/:id - Update an audit (org_admin or audit_manager only)
router.put('/:id', authorize('org_admin', 'audit_manager'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, status } = req.body;

    // Verify audit belongs to organization
    const existingAudit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingAudit) {
      return res.status(404).json({ message: 'Audit not found' });
    }

    const audit = await prisma.audit.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(status && { status }),
      },
    });

    res.json({ audit });
  } catch (error) {
    console.error('Update audit error:', error);
    res.status(500).json({ message: 'Failed to update audit' });
  }
});

// DELETE /api/audits/:id - Delete an audit (org_admin or audit_manager only)
router.delete('/:id', authorize('org_admin', 'audit_manager'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const existingAudit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingAudit) {
      return res.status(404).json({ message: 'Audit not found' });
    }

    // Delete related records first (due to foreign key constraints)
    await prisma.auditResponse.deleteMany({ where: { auditId: id } });
    await prisma.auditFramework.deleteMany({ where: { auditId: id } });
    await prisma.auditAiSystem.deleteMany({ where: { auditId: id } });
    await prisma.evidenceFile.deleteMany({ where: { auditId: id } });

    await prisma.audit.delete({ where: { id } });

    res.json({ message: 'Audit deleted successfully' });
  } catch (error) {
    console.error('Delete audit error:', error);
    res.status(500).json({ message: 'Failed to delete audit' });
  }
});

// GET /api/audits/:id/policy-evidence - Get policies linked as evidence
router.get('/:id/policy-evidence', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    const policyEvidence = await prisma.auditPolicyEvidence.findMany({
      where: { auditId: id },
      include: {
        policy: {
          select: {
            id: true,
            title: true,
            summary: true,
            status: true,
            category: true,
            effectiveDate: true,
            owner: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
        linkedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ policyEvidence });
  } catch (error) {
    console.error('Get policy evidence error:', error);
    res.status(500).json({ message: 'Failed to get policy evidence' });
  }
});

// POST /api/audits/:id/policy-evidence - Link a policy as evidence
router.post('/:id/policy-evidence', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { policyId, description } = req.body;

    if (!policyId) {
      res.status(400).json({ message: 'Policy ID is required' });
      return;
    }

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Verify policy belongs to organization and is published
    const policy = await prisma.policy.findFirst({
      where: {
        id: policyId,
        organizationId: req.user!.organizationId,
        status: 'published',
      },
    });

    if (!policy) {
      res.status(404).json({ message: 'Published policy not found' });
      return;
    }

    // Check if already linked
    const existing = await prisma.auditPolicyEvidence.findFirst({
      where: {
        auditId: id,
        policyId,
      },
    });

    if (existing) {
      res.status(400).json({ message: 'Policy is already linked as evidence' });
      return;
    }

    const evidence = await prisma.auditPolicyEvidence.create({
      data: {
        auditId: id,
        policyId,
        description: description || null,
        linkedById: req.user!.id,
      },
      include: {
        policy: {
          select: {
            id: true,
            title: true,
            summary: true,
            status: true,
            category: true,
          },
        },
        linkedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    res.status(201).json({ evidence, message: 'Policy linked as evidence' });
  } catch (error) {
    console.error('Link policy evidence error:', error);
    res.status(500).json({ message: 'Failed to link policy as evidence' });
  }
});

// DELETE /api/audits/:id/policy-evidence/:policyId - Unlink a policy from evidence
router.delete('/:id/policy-evidence/:policyId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, policyId } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Find and delete the evidence link
    const evidence = await prisma.auditPolicyEvidence.findFirst({
      where: {
        auditId: id,
        policyId,
      },
    });

    if (!evidence) {
      res.status(404).json({ message: 'Policy evidence link not found' });
      return;
    }

    await prisma.auditPolicyEvidence.delete({
      where: { id: evidence.id },
    });

    res.json({ message: 'Policy unlinked from evidence' });
  } catch (error) {
    console.error('Unlink policy evidence error:', error);
    res.status(500).json({ message: 'Failed to unlink policy from evidence' });
  }
});

// GET /api/audits/:id/available-policies - Get published policies that can be linked
router.get('/:id/available-policies', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Get already linked policy IDs
    const linkedPolicies = await prisma.auditPolicyEvidence.findMany({
      where: { auditId: id },
      select: { policyId: true },
    });

    const linkedPolicyIds = linkedPolicies.map(p => p.policyId);

    // Get published policies not yet linked
    const policies = await prisma.policy.findMany({
      where: {
        organizationId: req.user!.organizationId,
        status: 'published',
        id: {
          notIn: linkedPolicyIds.length > 0 ? linkedPolicyIds : ['none'],
        },
      },
      select: {
        id: true,
        title: true,
        summary: true,
        category: true,
        effectiveDate: true,
        owner: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        title: 'asc',
      },
    });

    res.json({ policies });
  } catch (error) {
    console.error('Get available policies error:', error);
    res.status(500).json({ message: 'Failed to get available policies' });
  }
});

export default router;
