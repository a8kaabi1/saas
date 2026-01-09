import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../utils/prisma';

const router = Router();

// GET /api/invitations/:token - Get invitation details (public - no auth required)
router.get('/:token', async (req: Request, res: Response) => {
  try {
    const { token } = req.params;

    const invitation = await prisma.invitation.findFirst({
      where: {
        token,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        invitedBy: {
          select: {
            fullName: true,
            email: true,
          },
        },
      },
    });

    if (!invitation) {
      return res.status(404).json({
        message: 'Invitation not found or has expired',
        code: 'INVITATION_NOT_FOUND'
      });
    }

    res.json({
      invitation: {
        email: invitation.email,
        role: invitation.role,
        organizationName: invitation.organization.name,
        invitedBy: invitation.invitedBy?.fullName || 'Organization Admin',
        expiresAt: invitation.expiresAt,
      },
    });
  } catch (error) {
    console.error('Get invitation error:', error);
    res.status(500).json({ message: 'Failed to get invitation details' });
  }
});

// POST /api/invitations/:token/accept - Accept invitation and create account
router.post('/:token/accept', async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const { fullName, password } = req.body;

    if (!fullName || !password) {
      return res.status(400).json({ message: 'Full name and password are required' });
    }

    // Validate password strength
    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    const hasUppercase = /[A-Z]/.test(password);
    const hasLowercase = /[a-z]/.test(password);
    const hasNumber = /\d/.test(password);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);

    if (!hasUppercase || !hasLowercase || !hasNumber || !hasSpecial) {
      return res.status(400).json({
        message: 'Password must contain uppercase, lowercase, number, and special character'
      });
    }

    // Find valid invitation
    const invitation = await prisma.invitation.findFirst({
      where: {
        token,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: {
        organization: true,
      },
    });

    if (!invitation) {
      return res.status(404).json({
        message: 'Invitation not found or has expired',
        code: 'INVITATION_NOT_FOUND'
      });
    }

    // Check if user already exists with this email
    const existingUser = await prisma.user.findFirst({
      where: {
        email: invitation.email,
        organizationId: invitation.organizationId,
      },
    });

    if (existingUser) {
      return res.status(400).json({ message: 'User already exists in this organization' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create user and mark invitation as accepted in a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create user
      const user = await tx.user.create({
        data: {
          email: invitation.email,
          passwordHash,
          fullName,
          role: invitation.role as any,
          organizationId: invitation.organizationId,
          emailVerified: true, // Email is verified through invitation
        },
      });

      // Mark invitation as accepted
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { acceptedAt: new Date() },
      });

      // Log the event
      await tx.auditLog.create({
        data: {
          organizationId: invitation.organizationId,
          userId: user.id,
          action: 'invitation_accepted',
          resourceType: 'user',
          resourceId: user.id,
          details: {
            email: invitation.email,
            role: invitation.role,
            invitedById: invitation.invitedById,
          },
          ipAddress: req.ip || 'unknown',
          userAgent: req.get('user-agent') || null,
        },
      });

      return user;
    });

    // Generate JWT tokens for auto-login
    const accessToken = jwt.sign(
      { userId: result.id, organizationId: result.organizationId },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '15m' }
    );

    const refreshToken = crypto.randomBytes(32).toString('hex');
    const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    // Store refresh token
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.userSession.create({
      data: {
        userId: result.id,
        refreshTokenHash,
        expiresAt,
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('user-agent') || null,
      },
    });

    // Set refresh token as httpOnly cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    res.status(201).json({
      message: 'Account created successfully',
      user: {
        id: result.id,
        email: result.email,
        fullName: result.fullName,
        role: result.role,
        organizationId: result.organizationId,
        organization: {
          id: invitation.organization.id,
          name: invitation.organization.name,
        },
      },
      accessToken,
    });
  } catch (error) {
    console.error('Accept invitation error:', error);
    res.status(500).json({ message: 'Failed to accept invitation' });
  }
});

export default router;
