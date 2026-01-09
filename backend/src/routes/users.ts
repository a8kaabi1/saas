import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/users - List organization users
router.get('/', async (req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      where: {
        organizationId: req.user!.organizationId,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        avatarUrl: true,
        emailVerified: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ users });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ message: 'Failed to get users' });
  }
});

// GET /api/users/invitations - List pending invitations (org_admin only)
router.get('/invitations', authorize('org_admin'), async (req: Request, res: Response) => {
  try {
    const invitations = await prisma.invitation.findMany({
      where: {
        organizationId: req.user!.organizationId,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        expiresAt: true,
        invitedBy: {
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

    res.json({ invitations });
  } catch (error) {
    console.error('Get invitations error:', error);
    res.status(500).json({ message: 'Failed to get invitations' });
  }
});

// POST /api/users/invite - Invite a user (org_admin only)
router.post('/invite', authorize('org_admin'), async (req: Request, res: Response) => {
  try {
    const { email, role } = req.body;

    if (!email || !role) {
      return res.status(400).json({ message: 'Email and role are required' });
    }

    // Validate role
    const validRoles = ['audit_manager', 'contributor', 'risk_vendor_manager', 'viewer'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    // Check if user already exists in this organization
    const existingUser = await prisma.user.findFirst({
      where: {
        email: email.toLowerCase(),
        organizationId: req.user!.organizationId,
      },
    });

    if (existingUser) {
      return res.status(400).json({ message: 'User already exists in organization' });
    }

    // Check if invitation already exists
    const existingInvitation = await prisma.invitation.findFirst({
      where: {
        email: email.toLowerCase(),
        organizationId: req.user!.organizationId,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (existingInvitation) {
      return res.status(400).json({ message: 'Invitation already sent' });
    }

    // Generate invitation token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

    const invitation = await prisma.invitation.create({
      data: {
        email: email.toLowerCase(),
        role,
        token,
        organizationId: req.user!.organizationId,
        invitedById: req.user!.id,
        expiresAt,
      },
    });

    // In development, log the invitation link
    console.log(`\n=== INVITATION LINK ===`);
    console.log(`Email: ${email}`);
    console.log(`Role: ${role}`);
    console.log(`Link: ${process.env.FRONTEND_URL}/accept-invitation/${token}`);
    console.log(`========================\n`);

    res.status(201).json({
      message: 'Invitation sent',
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
      },
    });
  } catch (error) {
    console.error('Invite user error:', error);
    res.status(500).json({ message: 'Failed to send invitation' });
  }
});

// PUT /api/users/:id/role - Update user role (org_admin only)
router.put('/:id/role', authorize('org_admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!role) {
      return res.status(400).json({ message: 'Role is required' });
    }

    // Validate role
    const validRoles = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager', 'viewer'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    // Verify user belongs to organization
    const user = await prisma.user.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Prevent self-demotion
    if (id === req.user!.id && role !== 'org_admin') {
      return res.status(400).json({ message: 'Cannot change your own role to non-admin' });
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { role },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
      },
    });

    res.json({ user: updatedUser });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({ message: 'Failed to update user role' });
  }
});

// DELETE /api/users/:id - Remove user (org_admin only)
router.delete('/:id', authorize('org_admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify user belongs to organization
    const user = await prisma.user.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Prevent self-deletion
    if (id === req.user!.id) {
      return res.status(400).json({ message: 'Cannot delete your own account this way. Use account deletion instead.' });
    }

    // Delete user sessions
    await prisma.userSession.deleteMany({ where: { userId: id } });

    // Delete user
    await prisma.user.delete({ where: { id } });

    res.json({ message: 'User removed successfully' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ message: 'Failed to remove user' });
  }
});

// GET /api/users/profile - Get current user profile
router.get('/profile', async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        avatarUrl: true,
        emailVerified: true,
        lastLoginAt: true,
        createdAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            industry: true,
            country: true,
          },
        },
      },
    });

    res.json({ user });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: 'Failed to get profile' });
  }
});

// PUT /api/users/profile - Update current user profile
router.put('/profile', async (req: Request, res: Response) => {
  try {
    const { fullName, avatarUrl } = req.body;

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(fullName && { fullName }),
        ...(avatarUrl !== undefined && { avatarUrl }),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        avatarUrl: true,
      },
    });

    res.json({ user });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Failed to update profile' });
  }
});

// PUT /api/users/password - Change password
router.put('/password', async (req: Request, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current and new password are required' });
    }

    // Validate new password strength
    if (newPassword.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    // Get user with password hash
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify current password
    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: req.user!.id },
      data: { passwordHash },
    });

    // Invalidate all OTHER sessions (keep current session)
    // Get current session's refresh token hash to exclude it
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) {
      const currentRefreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await prisma.userSession.deleteMany({
        where: {
          userId: req.user!.id,
          NOT: {
            refreshTokenHash: currentRefreshTokenHash,
          },
        },
      });
    } else {
      // If no refresh token cookie (shouldn't happen), delete all sessions
      await prisma.userSession.deleteMany({
        where: {
          userId: req.user!.id,
        },
      });
    }

    res.json({ message: 'Password updated successfully. Other devices have been logged out.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Failed to change password' });
  }
});

// POST /api/users/change-email - Change email (requires password)
router.post('/change-email', async (req: Request, res: Response) => {
  try {
    const { newEmail, password } = req.body;

    if (!newEmail || !password) {
      return res.status(400).json({ message: 'New email and password are required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail)) {
      return res.status(400).json({ message: 'Invalid email format' });
    }

    // Get user with password hash
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid password' });
    }

    // Check if new email is already in use
    const existingUser = await prisma.user.findFirst({
      where: {
        email: newEmail.toLowerCase(),
        id: { not: req.user!.id },
      },
    });

    if (existingUser) {
      return res.status(400).json({ message: 'Email already in use' });
    }

    // Update email
    await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        email: newEmail.toLowerCase(),
        emailVerified: false, // Require re-verification for new email
      },
    });

    // Invalidate all sessions
    await prisma.userSession.deleteMany({
      where: { userId: req.user!.id },
    });

    res.json({ message: 'Email changed successfully. Please login with your new email.' });
  } catch (error) {
    console.error('Change email error:', error);
    res.status(500).json({ message: 'Failed to change email' });
  }
});

// POST /api/users/delete-account - Request account deletion (requires password)
router.post('/delete-account', async (req: Request, res: Response) => {
  try {
    const { password } = req.body;
    const userId = req.user!.id;
    const organizationId = req.user!.organizationId;

    if (!password) {
      return res.status(400).json({ message: 'Password is required' });
    }

    // Get user with password hash
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid password' });
    }

    // Check if user is the only org_admin
    if (user.role === 'org_admin') {
      const adminCount = await prisma.user.count({
        where: {
          organizationId,
          role: 'org_admin',
        },
      });

      if (adminCount === 1) {
        return res.status(400).json({
          message: 'Cannot delete account. You are the only admin. Please assign another admin first.'
        });
      }
    }

    // Log the deletion request
    await prisma.auditLog.create({
      data: {
        organizationId,
        userId,
        action: 'account_deletion',
        resourceType: 'user',
        resourceId: userId,
        details: {
          email: user.email,
          deletedAt: new Date().toISOString()
        },
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('user-agent') || null,
      },
    });

    // Delete user sessions first
    await prisma.userSession.deleteMany({
      where: { userId },
    });

    // Delete the user account
    await prisma.user.delete({
      where: { id: userId },
    });

    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ message: 'Failed to delete account' });
  }
});

// POST /api/users/complete-onboarding - Mark onboarding as complete
router.post('/complete-onboarding', async (req: Request, res: Response) => {
  try {
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { onboardingCompleted: true },
    });

    res.json({ message: 'Onboarding completed successfully' });
  } catch (error) {
    console.error('Complete onboarding error:', error);
    res.status(500).json({ message: 'Failed to complete onboarding' });
  }
});

// POST /api/users/export-data - Export user data (PDPL compliance)
router.post('/export-data', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const organizationId = req.user!.organizationId;

    // Gather all user data
    const userData = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        avatarUrl: true,
        emailVerified: true,
        createdAt: true,
        updatedAt: true,
        lastLoginAt: true,
        notificationPreferences: true,
        organization: {
          select: {
            id: true,
            name: true,
            industry: true,
            country: true,
          },
        },
      },
    });

    // Get audit logs related to the user
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        userId,
      },
      select: {
        action: true,
        resourceType: true,
        resourceId: true,
        details: true,
        ipAddress: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 100, // Limit to last 100 entries
    });

    // Get user's sessions
    const sessions = await prisma.userSession.findMany({
      where: {
        userId,
      },
      select: {
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
      },
    });

    // Get risks owned by user
    const risksOwned = await prisma.risk.findMany({
      where: {
        ownerId: userId,
      },
      select: {
        id: true,
        title: true,
        description: true,
        createdAt: true,
      },
      take: 100,
    });

    // Get audits created by user
    const audits = await prisma.audit.findMany({
      where: {
        createdById: userId,
      },
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
      },
      take: 100,
    });

    const exportData = {
      exportDate: new Date().toISOString(),
      dataSubject: {
        ...userData,
      },
      activityLog: auditLogs,
      sessions: sessions.map(s => ({
        ...s,
        // Mask IP address partially
        ipAddress: s.ipAddress ? s.ipAddress.replace(/\.\d+$/, '.xxx') : null,
      })),
      createdContent: {
        risks: risksOwned,
        audits,
      },
      dataRetentionInfo: {
        description: 'Your data is retained for the duration of your account. You can request account deletion at any time.',
        legalBasis: 'Contract performance and legitimate business interest',
        dataController: 'AuditAI',
      },
    };

    // Log the export action
    await prisma.auditLog.create({
      data: {
        organizationId,
        userId,
        action: 'data_export',
        resourceType: 'user',
        resourceId: userId,
        details: { exportDate: new Date().toISOString() },
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('user-agent') || null,
      },
    });

    res.json({
      message: 'Data export generated successfully',
      export: exportData,
    });
  } catch (error) {
    console.error('Data export error:', error);
    res.status(500).json({ message: 'Failed to generate data export' });
  }
});

export default router;
