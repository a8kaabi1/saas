import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// All routes require authentication and org_admin role
router.use(authenticate);
router.use(authorize('org_admin'));

// GET /api/api-keys - List API keys
router.get('/', async (req: Request, res: Response) => {
  try {
    const apiKeys = await prisma.apiKey.findMany({
      where: {
        organizationId: req.user!.organizationId,
        revokedAt: null,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        permissions: true,
        lastUsedAt: true,
        expiresAt: true,
        createdAt: true,
        createdBy: {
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

    res.json({ apiKeys });
  } catch (error) {
    console.error('Get API keys error:', error);
    res.status(500).json({ message: 'Failed to get API keys' });
  }
});

// POST /api/api-keys - Create API key (requires password)
router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, password, permissions = { read: true, write: false } } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'API key name is required' });
    }

    if (!password) {
      return res.status(400).json({ message: 'Password is required to generate API key' });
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

    // Generate API key
    const apiKey = `aai_${crypto.randomBytes(32).toString('hex')}`;
    const keyPrefix = apiKey.substring(0, 12);
    const keyHash = await bcrypt.hash(apiKey, 10);

    // Set expiry to 1 year
    const expiresAt = new Date();
    expiresAt.setFullYear(expiresAt.getFullYear() + 1);

    await prisma.apiKey.create({
      data: {
        name,
        keyHash,
        keyPrefix,
        permissions: permissions,
        organizationId: req.user!.organizationId,
        createdById: req.user!.id,
        expiresAt,
      },
    });

    // Return the full key only once - it cannot be retrieved later
    res.status(201).json({
      message: 'API key created successfully',
      apiKey,
      warning: 'Save this key now. You will not be able to see it again.',
    });
  } catch (error) {
    console.error('Create API key error:', error);
    res.status(500).json({ message: 'Failed to create API key' });
  }
});

// DELETE /api/api-keys/:id - Revoke API key
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify key belongs to organization
    const apiKey = await prisma.apiKey.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
        revokedAt: null,
      },
    });

    if (!apiKey) {
      return res.status(404).json({ message: 'API key not found' });
    }

    // Revoke the key
    await prisma.apiKey.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    res.json({ message: 'API key revoked successfully' });
  } catch (error) {
    console.error('Revoke API key error:', error);
    res.status(500).json({ message: 'Failed to revoke API key' });
  }
});

export default router;
