import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';
import puppeteer from 'puppeteer';
import QRCode from 'qrcode';
import { signCertificate, verifyCertificateSignature, getPublicKeyPem } from '../utils/crypto';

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

    // Check if organization is on trial subscription
    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: req.user!.organizationId },
    });

    const isTrialSubscription = subscription?.status === 'trial';

    // Generate certificate number
    const certificateNumber = `CERT-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    // Prepare dates
    const issueDateValue = issueDate ? new Date(issueDate) : new Date();
    const expiryDateValue = expiryDate ? new Date(expiryDate) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // Default 1 year

    // Generate Ed25519 digital signature
    const digitalSignature = signCertificate({
      certificateNumber,
      organizationId: req.user!.organizationId,
      auditId,
      certificationLevel,
      overallScore: overallScore || 0,
      issueDate: issueDateValue,
      expiryDate: expiryDateValue,
    });

    const certificate = await prisma.certificate.create({
      data: {
        organizationId: req.user!.organizationId,
        auditId,
        certificateNumber,
        certificationLevel,
        frameworks: frameworks || [],
        aiSystems: aiSystems || [],
        overallScore: overallScore || 0,
        issueDate: issueDateValue,
        expiryDate: expiryDateValue,
        isTrial: isTrialSubscription, // Automatically mark as trial if on trial subscription
        digitalSignature, // Ed25519 digital signature
        status: 'valid',
      },
    });

    res.status(201).json({ certificate, isTrial: isTrialSubscription });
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

// GET /api/certificates/:id/download - Download certificate as PDF
router.get('/:id/download', async (req: Request, res: Response) => {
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
        organization: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!certificate) {
      return res.status(404).json({ message: 'Certificate not found' });
    }

    // Generate QR code with verification URL
    const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/verify-certificate/${certificate.certificateNumber}`;
    const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, {
      width: 120,
      margin: 1,
      color: {
        dark: '#1a365d',
        light: '#ffffff',
      },
    });

    // Generate HTML for the certificate
    const watermarkStyle = certificate.isTrial
      ? `
        <div style="
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 120px;
          font-weight: bold;
          color: rgba(255, 0, 0, 0.15);
          z-index: 1000;
          pointer-events: none;
        ">TRIAL</div>
      `
      : '';

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body {
            font-family: 'Georgia', serif;
            margin: 0;
            padding: 40px;
            background: white;
            position: relative;
          }
          .certificate {
            border: 8px double #1a365d;
            padding: 40px;
            max-width: 800px;
            margin: 0 auto;
            text-align: center;
            background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
            position: relative;
          }
          .header {
            font-size: 36px;
            color: #1a365d;
            font-weight: bold;
            margin-bottom: 10px;
          }
          .title {
            font-size: 48px;
            color: #2563eb;
            font-weight: bold;
            margin: 20px 0;
            text-transform: uppercase;
            letter-spacing: 3px;
          }
          .certification-level {
            font-size: 28px;
            color: #059669;
            font-weight: bold;
            margin: 20px 0;
          }
          .organization {
            font-size: 32px;
            color: #1e293b;
            font-weight: bold;
            margin: 30px 0;
          }
          .details {
            font-size: 16px;
            color: #475569;
            margin: 20px 0;
            line-height: 1.8;
          }
          .certificate-number {
            font-size: 14px;
            color: #64748b;
            margin-top: 30px;
          }
          .dates {
            display: flex;
            justify-content: space-around;
            margin: 30px 0;
            font-size: 14px;
          }
          .date-item {
            text-align: center;
          }
          .date-label {
            color: #64748b;
          }
          .date-value {
            font-weight: bold;
            color: #1e293b;
          }
          .score {
            font-size: 48px;
            font-weight: bold;
            color: #059669;
            margin: 20px 0;
          }
          .trial-notice {
            background: #fef2f2;
            border: 2px solid #ef4444;
            color: #dc2626;
            padding: 15px;
            margin-top: 30px;
            font-weight: bold;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        ${watermarkStyle}
        <div class="certificate">
          <div class="header">AuditAI</div>
          <div class="title">Certificate of Compliance</div>
          <div class="certification-level">${certificate.certificationLevel}</div>
          <p>This is to certify that</p>
          <div class="organization">${certificate.organization.name}</div>
          <p>has successfully completed the AI compliance audit</p>
          <p><strong>${certificate.audit.name}</strong></p>

          ${certificate.overallScore ? `<div class="score">${certificate.overallScore}%</div>` : ''}

          <div class="details">
            ${certificate.frameworks ? `<p><strong>Frameworks:</strong> ${Array.isArray(certificate.frameworks) ? (certificate.frameworks as string[]).join(', ') : certificate.frameworks}</p>` : ''}
            ${certificate.aiSystems ? `<p><strong>AI Systems:</strong> ${Array.isArray(certificate.aiSystems) ? (certificate.aiSystems as string[]).join(', ') : certificate.aiSystems}</p>` : ''}
          </div>

          <div class="dates">
            <div class="date-item">
              <div class="date-label">Issue Date</div>
              <div class="date-value">${new Date(certificate.issueDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
            </div>
            <div class="date-item">
              <div class="date-label">Expiry Date</div>
              <div class="date-value">${new Date(certificate.expiryDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
            </div>
          </div>

          <div class="certificate-number">Certificate No: ${certificate.certificateNumber}</div>

          <div style="margin-top: 30px;">
            <img src="${qrCodeDataUrl}" alt="Verification QR Code" style="width: 120px; height: 120px;" />
            <p style="font-size: 10px; color: #64748b; margin-top: 5px;">Scan to verify certificate</p>
          </div>

          ${certificate.digitalSignature ? `
          <div style="margin-top: 20px; padding: 10px; background: #f1f5f9; border-radius: 4px;">
            <p style="font-size: 10px; color: #475569; margin: 0;">
              <strong>Digital Signature (Ed25519):</strong><br/>
              <span style="word-break: break-all; font-family: monospace; font-size: 8px;">${certificate.digitalSignature}</span>
            </p>
          </div>
          ` : ''}

          ${certificate.isTrial ? '<div class="trial-notice">This is a TRIAL certificate and is not valid for compliance purposes.</div>' : ''}
        </div>
      </body>
      </html>
    `;

    // Generate PDF using puppeteer
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '20px',
        right: '20px',
        bottom: '20px',
        left: '20px',
      },
    });

    await browser.close();

    // Set headers for PDF download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${certificate.certificateNumber}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Download certificate error:', error);
    res.status(500).json({ message: 'Failed to generate certificate PDF' });
  }
});

// GET /api/certificates/:id/verify - Verify certificate signature
router.get('/:id/verify', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const certificate = await prisma.certificate.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!certificate) {
      return res.status(404).json({ message: 'Certificate not found' });
    }

    if (!certificate.digitalSignature) {
      return res.status(400).json({
        valid: false,
        message: 'Certificate does not have a digital signature',
        hasSignature: false,
      });
    }

    // Verify the signature
    const isValid = verifyCertificateSignature(
      {
        certificateNumber: certificate.certificateNumber,
        organizationId: certificate.organizationId,
        auditId: certificate.auditId,
        certificationLevel: certificate.certificationLevel,
        overallScore: Number(certificate.overallScore),
        issueDate: certificate.issueDate,
        expiryDate: certificate.expiryDate,
      },
      certificate.digitalSignature
    );

    res.json({
      valid: isValid,
      hasSignature: true,
      signatureAlgorithm: 'Ed25519',
      certificateNumber: certificate.certificateNumber,
      status: certificate.status,
      message: isValid ? 'Certificate signature is valid' : 'Certificate signature is invalid - may have been tampered with',
    });
  } catch (error) {
    console.error('Verify certificate error:', error);
    res.status(500).json({ message: 'Failed to verify certificate' });
  }
});

// GET /api/certificates/public-key - Get public key for external verification
router.get('/public-key/pem', async (req: Request, res: Response) => {
  try {
    const publicKeyPem = getPublicKeyPem();
    res.json({
      publicKey: publicKeyPem,
      algorithm: 'Ed25519',
      format: 'PEM (SPKI)',
    });
  } catch (error) {
    console.error('Get public key error:', error);
    res.status(500).json({ message: 'Failed to get public key' });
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
