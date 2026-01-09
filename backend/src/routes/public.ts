import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';

const router = Router();

// GET /api/public/verify-certificate/:certificateNumber - Public certificate verification
router.get('/verify-certificate/:certificateNumber', async (req: Request, res: Response): Promise<void> => {
  try {
    const { certificateNumber } = req.params;

    const certificate = await prisma.certificate.findFirst({
      where: {
        certificateNumber,
      },
      include: {
        organization: {
          select: {
            name: true,
            publicRegistryOptIn: true,
          },
        },
        audit: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!certificate) {
      res.status(404).json({
        valid: false,
        message: 'Certificate not found',
      });
      return;
    }

    // Determine certificate status
    let status: 'valid' | 'expired' | 'revoked' = 'valid';
    let statusMessage = 'This certificate is valid and authentic.';

    if (certificate.status === 'revoked') {
      status = 'revoked';
      statusMessage = `This certificate was revoked on ${new Date(certificate.revokedAt!).toLocaleDateString()}.`;
      if (certificate.revokedReason) {
        statusMessage += ` Reason: ${certificate.revokedReason}`;
      }
    } else if (new Date(certificate.expiryDate) < new Date()) {
      status = 'expired';
      statusMessage = `This certificate expired on ${new Date(certificate.expiryDate).toLocaleDateString()}.`;
    }

    res.json({
      valid: status === 'valid',
      status,
      statusMessage,
      certificate: {
        certificateNumber: certificate.certificateNumber,
        organizationName: certificate.organization.publicRegistryOptIn
          ? certificate.organization.name
          : 'Verified Organization',
        auditName: certificate.audit.name,
        certificationLevel: certificate.certificationLevel,
        overallScore: certificate.overallScore,
        frameworks: certificate.frameworks,
        aiSystems: certificate.aiSystems,
        issueDate: certificate.issueDate,
        expiryDate: certificate.expiryDate,
        isTrial: certificate.isTrial,
      },
    });
  } catch (error) {
    console.error('Certificate verification error:', error);
    res.status(500).json({
      valid: false,
      message: 'Failed to verify certificate',
    });
  }
});

export default router;
