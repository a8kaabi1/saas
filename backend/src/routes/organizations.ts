import { Router, Request, Response } from 'express';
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
    const { name, industry, country, logoUrl } = req.body;

    const organization = await prisma.organization.update({
      where: { id: req.user!.organizationId },
      data: {
        ...(name && { name }),
        ...(industry !== undefined && { industry }),
        ...(country !== undefined && { country }),
        ...(logoUrl !== undefined && { logoUrl }),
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

export default router;
