import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

// Roles that can issue/revoke certificates (audit_manager and org_admin only)
const CERTIFICATE_MANAGER_ROLES = ['org_admin', 'audit_manager'] as const;

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/certificates - List certificates for the organization
router.get('/', async (req: Request, res: Response) => {
  try {
    const { status, auditId } = req.query;

    const where: any = {
      organizationId: req.user!.organizationId,
    };

    if (status) {
      where.status = status;
    }

    if (auditId) {
      where.auditId = auditId;
    }

    const certificates = await prisma.certificate.findMany({
      where,
      include: {
        audit: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ certificates });
  } catch (error) {
    console.error('Get certificates error:', error);
    res.status(500).json({ message: 'Failed to get certificates' });
  }
});

// GET /api/certificates/:id - Get certificate details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const certificate = await prisma.certificate.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        audit: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!certificate) {
      return res.status(404).json({ message: 'Certificate not found' });
    }

    res.json({ certificate });
  } catch (error) {
    console.error('Get certificate error:', error);
    res.status(500).json({ message: 'Failed to get certificate' });
  }
});

// POST /api/certificates - Issue a new certificate (audit_manager/org_admin only)
router.post('/', authorize(...CERTIFICATE_MANAGER_ROLES), async (req: Request, res: Response) => {
  try {
    const {
      auditId,
      certificationLevel,
      frameworks,
      aiSystems,
      overallScore,
      issueDate,
      expiryDate,
      isTrial,
    } = req.body;

    if (!auditId || !certificationLevel) {
      return res.status(400).json({ message: 'Audit ID and certification level are required' });
    }

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id: auditId,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      return res.status(404).json({ message: 'Audit not found' });
    }

    // Generate certificate number
    const certificateNumber = `CERT-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const certificate = await prisma.certificate.create({
      data: {
        organizationId: req.user!.organizationId,
        auditId,
        certificateNumber,
        certificationLevel,
        frameworks: frameworks || [],
        aiSystems: aiSystems || [],
        overallScore: overallScore || 0,
        issueDate: issueDate ? new Date(issueDate) : new Date(),
        expiryDate: expiryDate ? new Date(expiryDate) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // Default 1 year
        isTrial: isTrial || false,
        status: 'valid',
      },
    });

    res.status(201).json({ certificate });
  } catch (error) {
    console.error('Create certificate error:', error);
    res.status(500).json({ message: 'Failed to create certificate' });
  }
});

// POST /api/certificates/:id/revoke - Revoke a certificate (audit_manager/org_admin only)
router.post('/:id/revoke', authorize(...CERTIFICATE_MANAGER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    // Verify certificate belongs to organization
    const existingCertificate = await prisma.certificate.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingCertificate) {
      return res.status(404).json({ message: 'Certificate not found' });
    }

    if (existingCertificate.status === 'revoked') {
      return res.status(400).json({ message: 'Certificate is already revoked' });
    }

    const certificate = await prisma.certificate.update({
      where: { id },
      data: {
        status: 'revoked',
        revokedAt: new Date(),
        revokedReason: reason || 'No reason provided',
      },
    });

    res.json({ certificate, message: 'Certificate revoked successfully' });
  } catch (error) {
    console.error('Revoke certificate error:', error);
    res.status(500).json({ message: 'Failed to revoke certificate' });
  }
});

// DELETE /api/certificates/:id - Delete a certificate (org_admin only)
router.delete('/:id', authorize('org_admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify certificate belongs to organization
    const existingCertificate = await prisma.certificate.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingCertificate) {
      return res.status(404).json({ message: 'Certificate not found' });
    }

    await prisma.certificate.delete({ where: { id } });

    res.json({ message: 'Certificate deleted successfully' });
  } catch (error) {
    console.error('Delete certificate error:', error);
    res.status(500).json({ message: 'Failed to delete certificate' });
  }
});

export default router;
