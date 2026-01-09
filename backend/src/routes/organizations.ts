import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/organizations/current - Get current organization
router.get('/current', async (req: Request, res: Response) => {
  try {
    const organization = await prisma.organization.findUnique({
      where: { id: req.user!.organizationId },
      include: {
        subscription: {
          include: {
            package: true,
          },
        },
      },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    res.json({ organization });
  } catch (error) {
    console.error('Get organization error:', error);
    res.status(500).json({ message: 'Failed to get organization' });
  }
});

// PUT /api/organizations/current - Update organization (org_admin only)
router.put('/current', authorize('org_admin'), async (req: Request, res: Response) => {
  try {
    const { name, industry, country, logoUrl, publicRegistryOptIn } = req.body;

    const organization = await prisma.organization.update({
      where: { id: req.user!.organizationId },
      data: {
        ...(name && { name }),
        ...(industry !== undefined && { industry }),
        ...(country !== undefined && { country }),
        ...(logoUrl !== undefined && { logoUrl }),
        ...(publicRegistryOptIn !== undefined && { publicRegistryOptIn }),
      },
    });

    res.json({ organization });
  } catch (error) {
    console.error('Update organization error:', error);
    res.status(500).json({ message: 'Failed to update organization' });
  }
});

// GET /api/organizations/settings - Get organization settings
router.get('/settings', async (req: Request, res: Response) => {
  try {
    const organization = await prisma.organization.findUnique({
      where: { id: req.user!.organizationId },
      select: {
        id: true,
        name: true,
        industry: true,
        country: true,
        logoUrl: true,
        settings: true,
        publicRegistryOptIn: true,
        pdplConsentGiven: true,
        pdplConsentDate: true,
      },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    res.json({ settings: organization });
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ message: 'Failed to get settings' });
  }
});

// PUT /api/organizations/settings - Update organization settings (org_admin only)
router.put('/settings', authorize('org_admin'), async (req: Request, res: Response) => {
  try {
    const { settings, publicRegistryOptIn, timezone, dateFormat } = req.body;

    // Build the settings update
    const currentOrg = await prisma.organization.findUnique({
      where: { id: req.user!.organizationId },
    });

    const currentSettings = (currentOrg?.settings as Record<string, any>) || {};
    const updatedSettings = {
      ...currentSettings,
      ...(timezone && { timezone }),
      ...(dateFormat && { dateFormat }),
      ...(settings && settings),
    };

    const organization = await prisma.organization.update({
      where: { id: req.user!.organizationId },
      data: {
        settings: updatedSettings,
        ...(publicRegistryOptIn !== undefined && { publicRegistryOptIn }),
      },
      select: {
        id: true,
        name: true,
        settings: true,
        publicRegistryOptIn: true,
      },
    });

    res.json({ settings: organization });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ message: 'Failed to update settings' });
  }
});

// DELETE /api/organizations/current - Delete organization (org_admin only, requires password)
router.delete('/current', authorize('org_admin'), async (req: Request, res: Response) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ message: 'Password is required to delete organization' });
    }

    // Verify password
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid password' });
    }

    const organizationId = req.user!.organizationId;

    // Delete all related data in order (to avoid foreign key constraints)
    // Delete user sessions for all users in org
    await prisma.userSession.deleteMany({
      where: { user: { organizationId } },
    });

    // Delete invitations
    await prisma.invitation.deleteMany({ where: { organizationId } });

    // Delete notifications
    await prisma.notification.deleteMany({ where: { organizationId } });

    // Delete API keys
    await prisma.apiKey.deleteMany({ where: { organizationId } });

    // Delete audit logs
    await prisma.auditLog.deleteMany({ where: { organizationId } });

    // Delete slack integrations
    await prisma.slackIntegration.deleteMany({ where: { organizationId } });

    // Delete SSO configurations
    await prisma.ssoConfiguration.deleteMany({ where: { organizationId } });

    // Delete vendor evidence
    await prisma.vendorEvidence.deleteMany({
      where: { vendor: { organizationId } },
    });

    // Delete vendor assessments
    await prisma.vendorAssessment.deleteMany({
      where: { vendor: { organizationId } },
    });

    // Delete vendor AI system links
    await prisma.vendorAiSystemLink.deleteMany({
      where: { vendor: { organizationId } },
    });

    // Delete vendor framework links
    await prisma.vendorFrameworkLink.deleteMany({
      where: { vendor: { organizationId } },
    });

    // Delete vendors
    await prisma.vendor.deleteMany({ where: { organizationId } });

    // Delete risk action items
    await prisma.riskActionItem.deleteMany({
      where: { risk: { organizationId } },
    });

    // Delete risk AI system links
    await prisma.riskAiSystemLink.deleteMany({
      where: { risk: { organizationId } },
    });

    // Delete risk control links
    await prisma.riskControlLink.deleteMany({
      where: { risk: { organizationId } },
    });

    // Delete risks
    await prisma.risk.deleteMany({ where: { organizationId } });

    // Delete policy approvals
    await prisma.policyApproval.deleteMany({
      where: { policyVersion: { policy: { organizationId } } },
    });

    // Delete policy control mappings
    await prisma.policyControlMapping.deleteMany({
      where: { policy: { organizationId } },
    });

    // Delete policy versions
    await prisma.policyVersion.deleteMany({
      where: { policy: { organizationId } },
    });

    // Delete policies
    await prisma.policy.deleteMany({ where: { organizationId } });

    // Delete certificates
    await prisma.certificate.deleteMany({ where: { organizationId } });

    // Delete analysis jobs
    await prisma.analysisJob.deleteMany({
      where: { audit: { organizationId } },
    });

    // Delete evidence control links
    await prisma.evidenceControlLink.deleteMany({
      where: { evidence: { organizationId } },
    });

    // Delete evidence question links
    await prisma.evidenceQuestionLink.deleteMany({
      where: { evidence: { organizationId } },
    });

    // Delete evidence files
    await prisma.evidenceFile.deleteMany({ where: { organizationId } });

    // Delete audit responses
    await prisma.auditResponse.deleteMany({
      where: { audit: { organizationId } },
    });

    // Delete audit frameworks
    await prisma.auditFramework.deleteMany({
      where: { audit: { organizationId } },
    });

    // Delete audit AI systems
    await prisma.auditAiSystem.deleteMany({
      where: { audit: { organizationId } },
    });

    // Delete audits
    await prisma.audit.deleteMany({ where: { organizationId } });

    // Delete AI system frameworks
    await prisma.aiSystemFramework.deleteMany({
      where: { aiSystem: { organizationId } },
    });

    // Delete AI systems
    await prisma.aiSystem.deleteMany({ where: { organizationId } });

    // Delete subscription
    await prisma.subscription.deleteMany({ where: { organizationId } });

    // Delete users
    await prisma.user.deleteMany({ where: { organizationId } });

    // Finally delete organization
    await prisma.organization.delete({ where: { id: organizationId } });

    res.json({ message: 'Organization deleted successfully' });
  } catch (error) {
    console.error('Delete organization error:', error);
    res.status(500).json({ message: 'Failed to delete organization' });
  }
});

export default router;
