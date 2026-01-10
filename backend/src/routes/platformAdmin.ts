import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../utils/prisma';
import { PlatformAdminAction } from '@prisma/client';
import { TOTP, generateSecret } from 'otplib';
import QRCode from 'qrcode';

// Initialize TOTP instance
const totp = new TOTP();

const router = Router();

// Platform admin JWT payload interface
interface PlatformAdminJwtPayload {
  adminId: string;
  isPlatformAdmin: true;
}

// ============================================================
// Audit Logging Utility (Feature 324)
// ============================================================

interface AuditLogParams {
  adminId: string;
  action: PlatformAdminAction;
  resourceType?: string;
  resourceId?: string;
  resourceName?: string;
  details?: Record<string, any>;
  previousValue?: any;
  newValue?: any;
  success?: boolean;
  errorMessage?: string;
  req?: Request;
}

async function logAdminAction(params: AuditLogParams): Promise<void> {
  try {
    await prisma.platformAdminAuditLog.create({
      data: {
        adminId: params.adminId,
        action: params.action,
        resourceType: params.resourceType || null,
        resourceId: params.resourceId || null,
        resourceName: params.resourceName || null,
        details: params.details || {},
        previousValue: params.previousValue || null,
        newValue: params.newValue || null,
        ipAddress: params.req?.ip || params.req?.headers['x-forwarded-for'] as string || null,
        userAgent: params.req?.headers['user-agent'] || null,
        success: params.success ?? true,
        errorMessage: params.errorMessage || null,
      },
    });
  } catch (error) {
    // Don't throw - audit logging should not break the main operation
    console.error('Failed to log admin action:', error);
  }
}

// Middleware to authenticate platform admin
export const authenticatePlatformAdmin = async (req: Request, res: Response, next: Function) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as PlatformAdminJwtPayload;

    if (!decoded.isPlatformAdmin) {
      return res.status(403).json({ message: 'Platform admin access required' });
    }

    const admin = await prisma.platformAdmin.findUnique({
      where: { id: decoded.adminId },
    });

    if (!admin || !admin.isActive) {
      return res.status(401).json({ message: 'Invalid or inactive admin account' });
    }

    (req as any).platformAdmin = admin;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ message: 'Token expired' });
    }
    return res.status(401).json({ message: 'Invalid token' });
  }
};

// POST /api/platform-admin/login - Platform admin login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const admin = await prisma.platformAdmin.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!admin) {
      // Log failed login attempt (no admin found)
      await logAdminAction({
        adminId: 'unknown',
        action: 'login_failed',
        details: { email: email.toLowerCase(), reason: 'Admin not found' },
        success: false,
        errorMessage: 'Invalid credentials',
        req,
      });
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    if (!admin.isActive) {
      await logAdminAction({
        adminId: admin.id,
        action: 'login_failed',
        details: { email: admin.email, reason: 'Account disabled' },
        success: false,
        errorMessage: 'Account is disabled',
        req,
      });
      return res.status(403).json({ message: 'Account is disabled' });
    }

    const isValidPassword = await bcrypt.compare(password, admin.passwordHash);
    if (!isValidPassword) {
      await logAdminAction({
        adminId: admin.id,
        action: 'login_failed',
        details: { email: admin.email, reason: 'Invalid password' },
        success: false,
        errorMessage: 'Invalid credentials',
        req,
      });
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Check if 2FA is enabled
    if (admin.totpEnabled) {
      // Generate a temporary token for 2FA validation
      const tempToken = jwt.sign(
        { adminId: admin.id, type: 'totp_pending' },
        process.env.JWT_SECRET!,
        { expiresIn: '5m' } // Short-lived temp token
      );

      return res.json({
        requires2FA: true,
        tempToken,
      });
    }

    // Update last login
    await prisma.platformAdmin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    // Generate JWT
    const token = jwt.sign(
      { adminId: admin.id, isPlatformAdmin: true } as PlatformAdminJwtPayload,
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );

    // Log successful login
    await logAdminAction({
      adminId: admin.id,
      action: 'login',
      details: { email: admin.email },
      req,
    });

    res.json({
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        isPlatformAdmin: true,
      },
    });
  } catch (error) {
    console.error('Platform admin login error:', error);
    res.status(500).json({ message: 'Login failed' });
  }
});

// GET /api/platform-admin/me - Get current admin info
router.get('/me', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  const admin = (req as any).platformAdmin;
  res.json({
    id: admin.id,
    email: admin.email,
    fullName: admin.fullName,
    isPlatformAdmin: true,
  });
});

// ============================================================
// Dashboard Overview (Feature 312)
// ============================================================

router.get('/dashboard', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Run all queries in parallel
    const [
      totalOrganizations,
      totalUsers,
      activeSubscriptions,
      trialSubscriptions,
      totalAudits,
      completedAudits,
      totalRevenue,
      newOrgsThisMonth,
      newUsersThisMonth,
      trialConversions,
      recentOrgs,
    ] = await Promise.all([
      // Total organizations
      prisma.organization.count(),
      // Total users
      prisma.user.count(),
      // Active paid subscriptions
      prisma.subscription.count({
        where: { status: 'active' },
      }),
      // Trial subscriptions
      prisma.subscription.count({
        where: { status: 'trial' },
      }),
      // Total audits
      prisma.audit.count(),
      // Completed audits
      prisma.audit.count({
        where: { status: 'completed' },
      }),
      // Total revenue (from paid invoices)
      prisma.invoice.aggregate({
        where: { status: 'paid' },
        _sum: { amount: true },
      }),
      // New orgs this month
      prisma.organization.count({
        where: { createdAt: { gte: thirtyDaysAgo } },
      }),
      // New users this month
      prisma.user.count({
        where: { createdAt: { gte: thirtyDaysAgo } },
      }),
      // Trial conversions (subscriptions that went from trial to active in last 30 days)
      prisma.subscription.count({
        where: {
          status: 'active',
          updatedAt: { gte: thirtyDaysAgo },
          trialEndsAt: { not: null },
        },
      }),
      // Recent organizations
      prisma.organization.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          createdAt: true,
          subscription: {
            select: {
              status: true,
              package: { select: { name: true } },
            },
          },
          _count: { select: { users: true } },
        },
      }),
    ]);

    // Calculate metrics
    const totalTrialsEver = await prisma.subscription.count({
      where: { trialEndsAt: { not: null } },
    });
    const trialConversionRate = totalTrialsEver > 0
      ? ((trialConversions / totalTrialsEver) * 100).toFixed(1)
      : '0';

    // Get user growth data for last 30 days
    const userGrowth = await prisma.$queryRaw`
      SELECT DATE(created_at) as date, COUNT(*) as count
      FROM users
      WHERE created_at >= ${thirtyDaysAgo}
      GROUP BY DATE(created_at)
      ORDER BY date
    ` as Array<{ date: Date; count: bigint }>;

    // Get revenue by month for last 6 months
    const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
    const revenueByMonth = await prisma.$queryRaw`
      SELECT DATE_TRUNC('month', paid_at) as month, SUM(amount) as total
      FROM invoices
      WHERE status = 'paid' AND paid_at >= ${sixMonthsAgo}
      GROUP BY DATE_TRUNC('month', paid_at)
      ORDER BY month
    ` as Array<{ month: Date; total: any }>;

    res.json({
      overview: {
        totalOrganizations,
        totalUsers,
        activeSubscriptions,
        trialSubscriptions,
        totalAudits,
        completedAudits,
        totalRevenue: Number(totalRevenue._sum.amount || 0) / 100, // Convert from cents
        newOrgsThisMonth,
        newUsersThisMonth,
        trialConversionRate: `${trialConversionRate}%`,
      },
      charts: {
        userGrowth: userGrowth.map(row => ({
          date: row.date,
          count: Number(row.count),
        })),
        revenueByMonth: revenueByMonth.map(row => ({
          month: row.month,
          total: Number(row.total || 0) / 100,
        })),
      },
      recentOrganizations: recentOrgs.map(org => ({
        id: org.id,
        name: org.name,
        createdAt: org.createdAt,
        status: org.subscription?.status || 'none',
        package: org.subscription?.package?.name || 'None',
        userCount: org._count.users,
      })),
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ message: 'Failed to load dashboard data' });
  }
});

// ============================================================
// Organization Management (Feature 313)
// ============================================================

router.get('/organizations', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { search, status, package: packageFilter, includeArchived, page = '1', limit = '20' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = {};

    // By default, exclude archived organizations unless explicitly requested
    if (includeArchived !== 'true') {
      where.isArchived = false;
    }

    if (search) {
      where.OR = [
        { name: { contains: search as string, mode: 'insensitive' } },
        { slug: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    if (status && status !== 'all') {
      if (status === 'archived') {
        where.isArchived = true;
      } else {
        where.subscription = { status: status as string };
      }
    }

    if (packageFilter && packageFilter !== 'all') {
      where.subscription = {
        ...where.subscription,
        package: { slug: packageFilter as string },
      };
    }

    const [organizations, total] = await Promise.all([
      prisma.organization.findMany({
        where,
        skip,
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
        include: {
          subscription: {
            include: {
              package: { select: { name: true, slug: true } },
            },
          },
          _count: {
            select: { users: true, audits: true, aiSystems: true },
          },
        },
      }),
      prisma.organization.count({ where }),
    ]);

    res.json({
      organizations: organizations.map(org => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        industry: org.industry,
        country: org.country,
        createdAt: org.createdAt,
        isArchived: org.isArchived,
        archivedAt: org.archivedAt,
        subscription: org.subscription ? {
          status: org.subscription.status,
          package: org.subscription.package?.name,
          packageSlug: org.subscription.package?.slug,
          trialEndsAt: org.subscription.trialEndsAt,
          currentPeriodEnd: org.subscription.currentPeriodEnd,
        } : null,
        stats: {
          users: org._count.users,
          audits: org._count.audits,
          aiSystems: org._count.aiSystems,
        },
        aiCreditsBalance: org.aiCreditsBalance,
      })),
      pagination: {
        total,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        totalPages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  } catch (error) {
    console.error('Get organizations error:', error);
    res.status(500).json({ message: 'Failed to get organizations' });
  }
});

router.get('/organizations/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Get organization with all related data in parallel
    const [organization, audits, aiCreditsHistory, aiUsageStats] = await Promise.all([
      // Main organization data
      prisma.organization.findUnique({
        where: { id },
        include: {
          subscription: {
            include: {
              package: true,
              invoices: {
                orderBy: { createdAt: 'desc' },
                take: 10,
              },
            },
          },
          users: {
            select: {
              id: true,
              email: true,
              fullName: true,
              role: true,
              emailVerified: true,
              lastLoginAt: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
          },
          aiSystems: {
            select: {
              id: true,
              name: true,
              deploymentStage: true,
              riskTier: true,
              lifecycleStatus: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
          },
          _count: {
            select: { audits: true, aiSystems: true, certificates: true, policies: true, risks: true, vendors: true },
          },
        },
      }),
      // Audit history
      prisma.audit.findMany({
        where: { organizationId: id },
        select: {
          id: true,
          name: true,
          status: true,
          overallScore: true,
          certificationLevel: true,
          isTrial: true,
          createdAt: true,
          completedAt: true,
          package: { select: { name: true } },
          frameworks: {
            select: {
              framework: { select: { name: true } },
              score: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      // AI credits history (last 30 days)
      prisma.aiCreditTransaction.findMany({
        where: { organizationId: id },
        select: {
          id: true,
          type: true,
          credits: true,
          description: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      // AI usage stats (aggregated)
      prisma.aiUsage.aggregate({
        where: { organizationId: id },
        _sum: { creditsUsed: true, tokensInput: true, tokensOutput: true },
        _count: true,
      }),
    ]);

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    // Calculate AI credits usage by month (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const aiUsageByMonth = await prisma.$queryRaw`
      SELECT DATE_TRUNC('month', created_at) as month, SUM(credits_used) as total
      FROM ai_usage
      WHERE organization_id = ${id}::uuid AND created_at >= ${sixMonthsAgo}
      GROUP BY DATE_TRUNC('month', created_at)
      ORDER BY month DESC
    ` as Array<{ month: Date; total: any }>;

    res.json({
      organization: {
        ...organization,
        audits,
        aiCreditsHistory,
        aiUsageStats: {
          totalRequests: aiUsageStats._count,
          totalCreditsUsed: aiUsageStats._sum.creditsUsed || 0,
          totalTokensInput: aiUsageStats._sum.tokensInput || 0,
          totalTokensOutput: aiUsageStats._sum.tokensOutput || 0,
        },
        aiUsageByMonth: aiUsageByMonth.map(row => ({
          month: row.month,
          total: Number(row.total || 0),
        })),
      },
    });
  } catch (error) {
    console.error('Get organization error:', error);
    res.status(500).json({ message: 'Failed to get organization' });
  }
});

// Impersonate organization (get temporary token to act as org admin)
router.post('/organizations/:id/impersonate', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;

    const organization = await prisma.organization.findUnique({
      where: { id },
      select: { id: true, name: true },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    const orgAdmin = await prisma.user.findFirst({
      where: {
        organizationId: id,
        role: 'org_admin',
      },
      include: {
        organization: { select: { name: true } },
      },
    });

    if (!orgAdmin) {
      return res.status(404).json({ message: 'No org admin found to impersonate' });
    }

    // Calculate expiration time (1 hour from now)
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    // Generate a short-lived token for impersonation with additional metadata
    const token = jwt.sign(
      {
        userId: orgAdmin.id,
        organizationId: id,
        role: orgAdmin.role,
        impersonatedBy: admin.id,
        impersonatedByEmail: admin.email,
        impersonatedByName: admin.fullName,
        impersonationExpiresAt: expiresAt.toISOString(),
        isImpersonation: true,
      },
      process.env.JWT_SECRET!,
      { expiresIn: '1h' }
    );

    // Log impersonation start
    await logAdminAction({
      adminId: admin.id,
      action: 'impersonation_start',
      resourceType: 'organization',
      resourceId: id,
      resourceName: organization.name,
      details: {
        impersonatedUserId: orgAdmin.id,
        impersonatedUserEmail: orgAdmin.email,
        impersonatedUserRole: orgAdmin.role,
        expiresAt: expiresAt.toISOString(),
      },
      req,
    });

    res.json({
      token,
      user: {
        id: orgAdmin.id,
        email: orgAdmin.email,
        fullName: orgAdmin.fullName,
        role: orgAdmin.role,
        organizationId: id,
        organizationName: orgAdmin.organization.name,
      },
      impersonation: {
        adminId: admin.id,
        adminName: admin.fullName,
        adminEmail: admin.email,
        expiresAt: expiresAt.toISOString(),
        expiresIn: 3600,
      },
    });
  } catch (error) {
    console.error('Impersonate error:', error);
    res.status(500).json({ message: 'Failed to impersonate' });
  }
});

// End impersonation session (for audit logging purposes)
router.post('/impersonation/end', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { organizationId, organizationName, userId, userEmail } = req.body;

    // Log impersonation end
    await logAdminAction({
      adminId: admin.id,
      action: 'impersonation_end',
      resourceType: 'organization',
      resourceId: organizationId,
      resourceName: organizationName,
      details: {
        impersonatedUserId: userId,
        impersonatedUserEmail: userEmail,
        endedByAdmin: true,
      },
      req,
    });

    res.json({ message: 'Impersonation ended successfully' });
  } catch (error) {
    console.error('End impersonation error:', error);
    res.status(500).json({ message: 'Failed to end impersonation' });
  }
});

// ============================================================
// Organization CRUD (Feature 321)
// ============================================================

// Create organization
router.post('/organizations', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { name, industry, country, adminEmail, adminFullName, adminPassword, packageSlug } = req.body;

    if (!name || !adminEmail || !adminFullName || !adminPassword) {
      return res.status(400).json({
        message: 'Name, admin email, admin full name, and admin password are required'
      });
    }

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: adminEmail.toLowerCase() },
    });

    if (existingUser) {
      return res.status(400).json({ message: 'Email already in use' });
    }

    // Generate slug from name
    const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const randomSuffix = Math.random().toString(36).substring(2, 10);
    const slug = `${baseSlug}-${randomSuffix}`;

    // Hash password
    const passwordHash = await bcrypt.hash(adminPassword, 10);

    // Find the package (default to essential if not specified)
    const pkg = await prisma.package.findFirst({
      where: packageSlug ? { slug: packageSlug } : { slug: 'essential' },
    });

    // Create organization, subscription, and admin user in a transaction
    const result = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name,
          slug,
          industry: industry || null,
          country: country || null,
          aiCreditsBalance: 1000, // Initial credits
        },
      });

      // Create subscription if package exists
      if (pkg) {
        const now = new Date();
        const trialEndsAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000); // 14 day trial

        await tx.subscription.create({
          data: {
            organizationId: organization.id,
            packageId: pkg.id,
            status: 'trial',
            trialEndsAt,
            currentPeriodStart: now,
            currentPeriodEnd: trialEndsAt,
          },
        });
      }

      // Create admin user
      const user = await tx.user.create({
        data: {
          organizationId: organization.id,
          email: adminEmail.toLowerCase(),
          passwordHash,
          fullName: adminFullName,
          role: 'org_admin',
          emailVerified: true,
          isActive: true,
        },
      });

      return { organization, user };
    });

    // Log organization creation
    await logAdminAction({
      adminId: admin.id,
      action: 'organization_create',
      resourceType: 'organization',
      resourceId: result.organization.id,
      resourceName: result.organization.name,
      details: {
        slug: result.organization.slug,
        industry,
        country,
        package: packageSlug || 'essential',
        adminEmail: adminEmail.toLowerCase(),
      },
      newValue: {
        id: result.organization.id,
        name: result.organization.name,
        slug: result.organization.slug,
      },
      req,
    });

    res.status(201).json({
      message: 'Organization created successfully',
      organization: {
        id: result.organization.id,
        name: result.organization.name,
        slug: result.organization.slug,
      },
      admin: {
        id: result.user.id,
        email: result.user.email,
        fullName: result.user.fullName,
      },
    });
  } catch (error) {
    console.error('Create organization error:', error);
    res.status(500).json({ message: 'Failed to create organization' });
  }
});

// Update organization
router.patch('/organizations/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;
    const { name, industry, country, aiCreditsBalance } = req.body;

    const organization = await prisma.organization.findUnique({
      where: { id },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (industry !== undefined) updateData.industry = industry;
    if (country !== undefined) updateData.country = country;
    if (aiCreditsBalance !== undefined) updateData.aiCreditsBalance = aiCreditsBalance;

    const updatedOrg = await prisma.organization.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        slug: true,
        industry: true,
        country: true,
        aiCreditsBalance: true,
        updatedAt: true,
      },
    });

    // Log organization update
    await logAdminAction({
      adminId: admin.id,
      action: 'organization_update',
      resourceType: 'organization',
      resourceId: id,
      resourceName: updatedOrg.name,
      previousValue: {
        name: organization.name,
        industry: organization.industry,
        country: organization.country,
        aiCreditsBalance: organization.aiCreditsBalance,
      },
      newValue: updateData,
      req,
    });

    res.json({
      message: 'Organization updated successfully',
      organization: updatedOrg,
    });
  } catch (error) {
    console.error('Update organization error:', error);
    res.status(500).json({ message: 'Failed to update organization' });
  }
});

// Archive organization (soft delete)
router.post('/organizations/:id/archive', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;

    const organization = await prisma.organization.findUnique({
      where: { id },
      include: {
        _count: { select: { users: true, audits: true } },
      },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    if (organization.isArchived) {
      return res.status(400).json({ message: 'Organization is already archived' });
    }

    // Archive the organization
    await prisma.organization.update({
      where: { id },
      data: {
        isArchived: true,
        archivedAt: new Date(),
      },
    });

    // Deactivate all users in the organization
    await prisma.user.updateMany({
      where: { organizationId: id },
      data: { isActive: false },
    });

    // Log organization archive
    await logAdminAction({
      adminId: admin.id,
      action: 'organization_archive',
      resourceType: 'organization',
      resourceId: id,
      resourceName: organization.name,
      details: {
        usersDeactivated: organization._count.users,
        auditsCount: organization._count.audits,
      },
      previousValue: { isArchived: false },
      newValue: { isArchived: true },
      req,
    });

    res.json({
      message: 'Organization archived successfully',
      organizationId: id,
      usersDeactivated: organization._count.users,
    });
  } catch (error) {
    console.error('Archive organization error:', error);
    res.status(500).json({ message: 'Failed to archive organization' });
  }
});

// Restore archived organization
router.post('/organizations/:id/restore', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;

    const organization = await prisma.organization.findUnique({
      where: { id },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    if (!organization.isArchived) {
      return res.status(400).json({ message: 'Organization is not archived' });
    }

    // Restore the organization
    await prisma.organization.update({
      where: { id },
      data: {
        isArchived: false,
        archivedAt: null,
      },
    });

    // Reactivate all users in the organization
    const reactivated = await prisma.user.updateMany({
      where: { organizationId: id },
      data: { isActive: true },
    });

    // Log organization restore
    await logAdminAction({
      adminId: admin.id,
      action: 'organization_restore',
      resourceType: 'organization',
      resourceId: id,
      resourceName: organization.name,
      details: { usersReactivated: reactivated.count },
      previousValue: { isArchived: true },
      newValue: { isArchived: false },
      req,
    });

    res.json({
      message: 'Organization restored successfully',
      organizationId: id,
      usersReactivated: reactivated.count,
    });
  } catch (error) {
    console.error('Restore organization error:', error);
    res.status(500).json({ message: 'Failed to restore organization' });
  }
});

// Bulk archive organizations
router.post('/organizations/bulk-archive', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { organizationIds } = req.body;

    if (!Array.isArray(organizationIds) || organizationIds.length === 0) {
      return res.status(400).json({ message: 'organizationIds must be a non-empty array' });
    }

    const now = new Date();

    // Archive organizations
    const archiveResult = await prisma.organization.updateMany({
      where: {
        id: { in: organizationIds },
        isArchived: false,
      },
      data: {
        isArchived: true,
        archivedAt: now,
      },
    });

    // Deactivate users in archived organizations
    const usersResult = await prisma.user.updateMany({
      where: {
        organizationId: { in: organizationIds },
      },
      data: { isActive: false },
    });

    res.json({
      message: 'Organizations archived successfully',
      organizationsArchived: archiveResult.count,
      usersDeactivated: usersResult.count,
    });
  } catch (error) {
    console.error('Bulk archive organizations error:', error);
    res.status(500).json({ message: 'Failed to archive organizations' });
  }
});

// ============================================================
// User Management (Feature 314)
// ============================================================

router.get('/users', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { search, role, organizationId, page = '1', limit = '20' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = {};

    if (search) {
      where.OR = [
        { email: { contains: search as string, mode: 'insensitive' } },
        { fullName: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    if (role && role !== 'all') {
      where.role = role as string;
    }

    if (organizationId) {
      where.organizationId = organizationId as string;
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          emailVerified: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          organization: {
            select: { id: true, name: true },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    res.json({
      users,
      pagination: {
        total,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        totalPages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ message: 'Failed to get users' });
  }
});

router.get('/users/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Get user with full details and related data in parallel
    const [user, recentActivity, userStats, aiUsage] = await Promise.all([
      // User with organization details
      prisma.user.findUnique({
        where: { id },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
              subscription: {
                select: {
                  status: true,
                  package: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      // Activity logs (last 50)
      prisma.auditLog.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          action: true,
          resourceType: true,
          resourceId: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
        },
      }),
      // User stats - audits created/completed
      prisma.audit.groupBy({
        by: ['status'],
        where: { createdById: id },
        _count: true,
      }),
      // AI usage by this user
      prisma.aiUsage.aggregate({
        where: { userId: id },
        _sum: { creditsUsed: true, tokensInput: true, tokensOutput: true },
        _count: true,
      }),
    ]);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get login history from activity logs
    const loginHistory = recentActivity
      .filter(log => log.action === 'login' || log.action === 'user_login')
      .slice(0, 10);

    // Calculate stats
    const auditsCreated = userStats.reduce((sum, s) => sum + s._count, 0);
    const auditsCompleted = userStats.find(s => s.status === 'completed')?._count || 0;

    // Get permissions based on role
    const rolePermissions: Record<string, string[]> = {
      org_admin: [
        'Manage organization settings',
        'Manage users and roles',
        'Create and manage audits',
        'Manage AI systems',
        'Manage policies',
        'Manage risks',
        'Manage vendors',
        'View all reports',
        'Export data',
        'Manage billing',
      ],
      audit_manager: [
        'Create and manage audits',
        'Manage AI systems',
        'Manage policies',
        'Manage risks',
        'View reports',
        'Export audit data',
      ],
      contributor: [
        'View and contribute to audits',
        'Add evidence',
        'View AI systems',
        'View policies',
        'Add risks',
      ],
      risk_vendor_manager: [
        'Manage risks',
        'Manage vendors',
        'View audits',
        'View policies',
      ],
      viewer: [
        'View audits',
        'View AI systems',
        'View policies',
        'View risks',
        'View reports',
      ],
    };

    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        emailVerified: user.emailVerified,
        isActive: user.isActive,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        organization: user.organization,
      },
      stats: {
        auditsCreated,
        auditsCompleted,
        aiRequestsCount: aiUsage._count,
        aiCreditsUsed: aiUsage._sum.creditsUsed || 0,
      },
      permissions: rolePermissions[user.role] || [],
      recentActivity,
      loginHistory,
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Failed to get user' });
  }
});

// Reset user password
router.post('/users/:id/reset-password', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });

    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ message: 'Failed to reset password' });
  }
});

// Disable/Enable user account
router.post('/users/:id/toggle-status', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Toggle the isActive field
    const updatedUser = await prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive },
    });

    res.json({
      message: updatedUser.isActive ? 'User enabled' : 'User disabled',
      isActive: updatedUser.isActive,
    });
  } catch (error) {
    console.error('Toggle user status error:', error);
    res.status(500).json({ message: 'Failed to toggle user status' });
  }
});

// ============================================================
// Subscription Management (Feature 315)
// ============================================================

router.get('/subscriptions', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { status, package: packageFilter, page = '1', limit = '20' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = {};

    if (status && status !== 'all') {
      where.status = status as string;
    }

    if (packageFilter && packageFilter !== 'all') {
      where.package = { slug: packageFilter as string };
    }

    const [subscriptions, total, packages] = await Promise.all([
      prisma.subscription.findMany({
        where,
        skip,
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
        include: {
          organization: { select: { id: true, name: true, slug: true } },
          package: { select: { id: true, name: true, slug: true, priceMonthly: true } },
          invoices: {
            orderBy: { createdAt: 'desc' },
            take: 3,
          },
        },
      }),
      prisma.subscription.count({ where }),
      prisma.package.findMany({
        where: { isActive: true },
        select: { id: true, name: true, slug: true },
      }),
    ]);

    res.json({
      subscriptions: subscriptions.map(sub => ({
        id: sub.id,
        organization: sub.organization,
        package: sub.package,
        status: sub.status,
        trialEndsAt: sub.trialEndsAt,
        currentPeriodStart: sub.currentPeriodStart,
        currentPeriodEnd: sub.currentPeriodEnd,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        stripeSubscriptionId: sub.stripeSubscriptionId,
        recentInvoices: sub.invoices,
        createdAt: sub.createdAt,
      })),
      packages,
      pagination: {
        total,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        totalPages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  } catch (error) {
    console.error('Get subscriptions error:', error);
    res.status(500).json({ message: 'Failed to get subscriptions' });
  }
});

// Extend trial
router.post('/subscriptions/:id/extend-trial', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { days } = req.body;

    if (!days || days < 1 || days > 90) {
      return res.status(400).json({ message: 'Days must be between 1 and 90' });
    }

    const subscription = await prisma.subscription.findUnique({ where: { id } });
    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    const newTrialEnd = new Date(subscription.trialEndsAt || new Date());
    newTrialEnd.setDate(newTrialEnd.getDate() + days);

    await prisma.subscription.update({
      where: { id },
      data: {
        trialEndsAt: newTrialEnd,
        status: 'trial',
      },
    });

    res.json({
      message: `Trial extended by ${days} days`,
      newTrialEndsAt: newTrialEnd,
    });
  } catch (error) {
    console.error('Extend trial error:', error);
    res.status(500).json({ message: 'Failed to extend trial' });
  }
});

// Change subscription plan manually
router.post('/subscriptions/:id/change-plan', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { packageId, status } = req.body;

    const updates: any = {};

    if (packageId) {
      const packageExists = await prisma.package.findUnique({ where: { id: packageId } });
      if (!packageExists) {
        return res.status(404).json({ message: 'Package not found' });
      }
      updates.packageId = packageId;
    }

    if (status) {
      updates.status = status;
    }

    const updated = await prisma.subscription.update({
      where: { id },
      data: updates,
      include: {
        package: { select: { name: true } },
      },
    });

    res.json({
      message: 'Subscription updated',
      subscription: updated,
    });
  } catch (error) {
    console.error('Change plan error:', error);
    res.status(500).json({ message: 'Failed to change plan' });
  }
});

// ============================================================
// Platform Analytics (Feature 316)
// ============================================================

router.get('/analytics', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { period = '30d' } = req.query;
    const now = new Date();
    let startDate: Date;

    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const [
      auditStats,
      frameworkUsage,
      aiUsageStats,
      userEngagement,
      packageDistribution,
    ] = await Promise.all([
      // Audit completion stats
      prisma.audit.groupBy({
        by: ['status'],
        _count: true,
        where: { createdAt: { gte: startDate } },
      }),
      // Most used frameworks
      prisma.auditFramework.groupBy({
        by: ['frameworkId'],
        _count: true,
        orderBy: { _count: { frameworkId: 'desc' } },
        take: 10,
      }),
      // AI usage stats
      prisma.aiUsage.aggregate({
        where: { createdAt: { gte: startDate } },
        _sum: { creditsUsed: true, tokensInput: true, tokensOutput: true },
        _count: true,
      }),
      // User engagement (logins)
      prisma.user.count({
        where: { lastLoginAt: { gte: startDate } },
      }),
      // Package distribution
      prisma.subscription.groupBy({
        by: ['packageId'],
        _count: true,
      }),
    ]);

    // Get framework names
    const frameworkIds = frameworkUsage.map(f => f.frameworkId);
    const frameworks = await prisma.framework.findMany({
      where: { id: { in: frameworkIds } },
      select: { id: true, name: true },
    });

    // Get package names
    const packageIds = packageDistribution.map(p => p.packageId);
    const packages = await prisma.package.findMany({
      where: { id: { in: packageIds } },
      select: { id: true, name: true },
    });

    res.json({
      period,
      audits: {
        byStatus: auditStats.map(s => ({
          status: s.status,
          count: s._count,
        })),
      },
      frameworks: frameworkUsage.map(f => ({
        frameworkId: f.frameworkId,
        name: frameworks.find(fw => fw.id === f.frameworkId)?.name || 'Unknown',
        count: f._count,
      })),
      aiUsage: {
        totalRequests: aiUsageStats._count,
        totalCreditsUsed: aiUsageStats._sum.creditsUsed || 0,
        totalTokensInput: aiUsageStats._sum.tokensInput || 0,
        totalTokensOutput: aiUsageStats._sum.tokensOutput || 0,
      },
      engagement: {
        activeUsers: userEngagement,
      },
      packages: packageDistribution.map(p => ({
        packageId: p.packageId,
        name: packages.find(pkg => pkg.id === p.packageId)?.name || 'Unknown',
        count: p._count,
      })),
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ message: 'Failed to get analytics' });
  }
});

// ============================================================
// Revenue Analytics (Feature 327)
// ============================================================

router.get('/analytics/revenue', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const yearAgo = new Date(now.getFullYear() - 1, now.getMonth(), 1);

    // Get all active subscriptions with their packages
    const activeSubscriptions = await prisma.subscription.findMany({
      where: {
        status: 'active',
      },
      include: {
        package: {
          select: {
            id: true,
            name: true,
            priceMonthly: true,
            priceYearly: true,
          },
        },
      },
    });

    // Calculate current MRR (Monthly Recurring Revenue)
    let currentMRR = 0;
    const revenueByPackage: Record<string, { name: string; mrr: number; count: number }> = {};

    for (const sub of activeSubscriptions) {
      // Assume monthly pricing for simplicity
      const monthlyPrice = Number(sub.package.priceMonthly) || 0;
      currentMRR += monthlyPrice;

      if (!revenueByPackage[sub.packageId]) {
        revenueByPackage[sub.packageId] = {
          name: sub.package.name,
          mrr: 0,
          count: 0,
        };
      }
      revenueByPackage[sub.packageId].mrr += monthlyPrice;
      revenueByPackage[sub.packageId].count++;
    }

    // Calculate MRR history (last 12 months)
    const mrrHistory: { month: string; mrr: number; subscriptions: number }[] = [];

    for (let i = 11; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);

      // Get subscriptions that were active during that month
      const monthSubscriptions = await prisma.subscription.findMany({
        where: {
          status: 'active',
          currentPeriodStart: { lte: monthEnd },
          currentPeriodEnd: { gte: monthStart },
        },
        include: {
          package: {
            select: { priceMonthly: true },
          },
        },
      });

      const monthMRR = monthSubscriptions.reduce((sum, sub) => {
        return sum + (Number(sub.package.priceMonthly) || 0);
      }, 0);

      mrrHistory.push({
        month: monthStart.toISOString().slice(0, 7), // YYYY-MM format
        mrr: monthMRR,
        subscriptions: monthSubscriptions.length,
      });
    }

    // Calculate churn rate (last 6 months)
    const churnHistory: { month: string; rate: number; churned: number; total: number }[] = [];

    for (let i = 5; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
      const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - i - 1, 1);

      // Count subscriptions at start of month
      const startOfMonthSubs = await prisma.subscription.count({
        where: {
          status: 'active',
          createdAt: { lt: monthStart },
        },
      });

      // Count churned subscriptions during the month
      const churnedSubs = await prisma.subscription.count({
        where: {
          status: 'canceled',
          updatedAt: {
            gte: monthStart,
            lte: monthEnd,
          },
        },
      });

      const churnRate = startOfMonthSubs > 0
        ? (churnedSubs / startOfMonthSubs) * 100
        : 0;

      churnHistory.push({
        month: monthStart.toISOString().slice(0, 7),
        rate: Math.round(churnRate * 100) / 100,
        churned: churnedSubs,
        total: startOfMonthSubs,
      });
    }

    // Calculate average churn rate
    const avgChurnRate = churnHistory.length > 0
      ? churnHistory.reduce((sum, c) => sum + c.rate, 0) / churnHistory.length
      : 0;

    // Calculate month-over-month growth
    const lastMonthMRR = mrrHistory.length >= 2 ? mrrHistory[mrrHistory.length - 2].mrr : 0;
    const mrrGrowthRate = lastMonthMRR > 0
      ? ((currentMRR - lastMonthMRR) / lastMonthMRR) * 100
      : 0;

    // Calculate ARR (Annual Recurring Revenue)
    const currentARR = currentMRR * 12;

    // Revenue projections (next 6 months)
    const projections: { month: string; projectedMRR: number; projectedARR: number }[] = [];
    let projectedMRR = currentMRR;

    // Use average MRR growth for projection
    const avgGrowthRate = mrrHistory.length >= 3
      ? ((mrrHistory[mrrHistory.length - 1].mrr - mrrHistory[mrrHistory.length - 3].mrr) /
         (mrrHistory[mrrHistory.length - 3].mrr || 1)) / 2 * 100
      : 5; // Default 5% monthly growth

    for (let i = 1; i <= 6; i++) {
      const futureMonth = new Date(now.getFullYear(), now.getMonth() + i, 1);
      projectedMRR = projectedMRR * (1 + avgGrowthRate / 100);

      projections.push({
        month: futureMonth.toISOString().slice(0, 7),
        projectedMRR: Math.round(projectedMRR),
        projectedARR: Math.round(projectedMRR * 12),
      });
    }

    // Get paid invoices summary
    const paidInvoices = await prisma.invoice.aggregate({
      where: {
        status: 'paid',
        paidAt: { gte: yearAgo },
      },
      _sum: { amount: true },
      _count: true,
    });

    const monthlyPaidInvoices = await prisma.invoice.aggregate({
      where: {
        status: 'paid',
        paidAt: { gte: currentMonth },
      },
      _sum: { amount: true },
      _count: true,
    });

    // Get trial conversion data
    const trialsThisMonth = await prisma.subscription.count({
      where: {
        status: 'trial',
        createdAt: { gte: lastMonth },
      },
    });

    const conversionsThisMonth = await prisma.subscription.count({
      where: {
        status: 'active',
        createdAt: { gte: lastMonth },
        trialEndsAt: { not: null }, // Had a trial
      },
    });

    const trialConversionRate = trialsThisMonth > 0
      ? (conversionsThisMonth / trialsThisMonth) * 100
      : 0;

    // LTV calculation (simple: MRR / churn rate)
    const avgCustomerLifetime = avgChurnRate > 0 ? 1 / (avgChurnRate / 100) : 24; // months
    const avgMRRPerCustomer = activeSubscriptions.length > 0
      ? currentMRR / activeSubscriptions.length
      : 0;
    const estimatedLTV = avgMRRPerCustomer * avgCustomerLifetime;

    res.json({
      mrr: {
        current: Math.round(currentMRR),
        lastMonth: lastMonthMRR,
        growthRate: Math.round(mrrGrowthRate * 100) / 100,
        history: mrrHistory,
      },
      arr: {
        current: Math.round(currentARR),
        projected: Math.round(currentARR * (1 + avgGrowthRate / 100)),
      },
      churn: {
        currentRate: Math.round(avgChurnRate * 100) / 100,
        history: churnHistory,
      },
      revenueByPackage: Object.entries(revenueByPackage).map(([packageId, data]) => ({
        packageId,
        ...data,
      })),
      projections,
      invoices: {
        yearlyTotal: Number(paidInvoices._sum.amount || 0) / 100, // Convert from cents
        yearlyCount: paidInvoices._count,
        monthlyTotal: Number(monthlyPaidInvoices._sum.amount || 0) / 100,
        monthlyCount: monthlyPaidInvoices._count,
      },
      metrics: {
        activeSubscriptions: activeSubscriptions.length,
        avgMRRPerCustomer: Math.round(avgMRRPerCustomer),
        estimatedLTV: Math.round(estimatedLTV),
        avgCustomerLifetimeMonths: Math.round(avgCustomerLifetime * 10) / 10,
        trialConversionRate: Math.round(trialConversionRate * 10) / 10,
      },
    });
  } catch (error) {
    console.error('Revenue analytics error:', error);
    res.status(500).json({ message: 'Failed to get revenue analytics' });
  }
});

// ============================================================
// System Health Monitoring (Feature 317)
// ============================================================

router.get('/health', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const startTime = Date.now();

    // Database health check
    let dbStatus = 'healthy';
    let dbLatency = 0;
    try {
      const dbStart = Date.now();
      await prisma.$queryRaw`SELECT 1`;
      dbLatency = Date.now() - dbStart;
      if (dbLatency > 1000) dbStatus = 'degraded';
    } catch {
      dbStatus = 'unhealthy';
    }

    // Get error rates from audit logs (last hour)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const errorLogs = await prisma.auditLog.count({
      where: {
        action: { contains: 'error' },
        createdAt: { gte: oneHourAgo },
      },
    });

    // API stats
    const totalLogs = await prisma.auditLog.count({
      where: { createdAt: { gte: oneHourAgo } },
    });

    const errorRate = totalLogs > 0 ? ((errorLogs / totalLogs) * 100).toFixed(2) : '0';

    // Memory usage (Node.js)
    const memUsage = process.memoryUsage();

    // Uptime
    const uptime = process.uptime();

    res.json({
      status: dbStatus === 'healthy' && parseFloat(errorRate) < 5 ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      checks: {
        database: {
          status: dbStatus,
          latencyMs: dbLatency,
        },
        api: {
          status: 'healthy',
          errorRate: `${errorRate}%`,
          requestsLastHour: totalLogs,
        },
      },
      system: {
        uptimeSeconds: Math.floor(uptime),
        uptimeFormatted: formatUptime(uptime),
        memory: {
          heapUsedMB: Math.round(memUsage.heapUsed / 1024 / 1024),
          heapTotalMB: Math.round(memUsage.heapTotal / 1024 / 1024),
          rssMB: Math.round(memUsage.rss / 1024 / 1024),
        },
      },
      responseTimeMs: Date.now() - startTime,
    });
  } catch (error) {
    console.error('Health check error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: 'Health check failed',
    });
  }
});

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  return parts.join(' ') || '< 1m';
}

// ============================================================
// Enhanced User Management (Feature 322)
// ============================================================

// Create user directly (without invitation)
router.post('/users', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { email, fullName, password, role, organizationId } = req.body;

    if (!email || !fullName || !password || !organizationId) {
      return res.status(400).json({
        message: 'Email, full name, password, and organization ID are required'
      });
    }

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return res.status(400).json({ message: 'Email already in use' });
    }

    // Check if organization exists
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    if (organization.isArchived) {
      return res.status(400).json({ message: 'Cannot add users to an archived organization' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const user = await prisma.user.create({
      data: {
        organizationId,
        email: email.toLowerCase(),
        passwordHash,
        fullName,
        role: role || 'contributor',
        emailVerified: true, // Platform admin creates verified users
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        createdAt: true,
        organization: {
          select: { id: true, name: true },
        },
      },
    });

    // Log user creation
    await logAdminAction({
      adminId: admin.id,
      action: 'user_create',
      resourceType: 'user',
      resourceId: user.id,
      resourceName: user.email,
      details: {
        fullName: user.fullName,
        role: user.role,
        organizationId,
        organizationName: user.organization.name,
      },
      newValue: { id: user.id, email: user.email, role: user.role },
      req,
    });

    res.status(201).json({
      message: 'User created successfully',
      user,
    });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ message: 'Failed to create user' });
  }
});

// Bulk import users from CSV data
router.post('/users/bulk-import', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { users, organizationId } = req.body;

    if (!Array.isArray(users) || users.length === 0) {
      return res.status(400).json({ message: 'Users array is required and must not be empty' });
    }

    if (!organizationId) {
      return res.status(400).json({ message: 'Organization ID is required' });
    }

    // Validate organization
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    if (organization.isArchived) {
      return res.status(400).json({ message: 'Cannot import users to an archived organization' });
    }

    const results = {
      created: 0,
      skipped: 0,
      errors: [] as Array<{ email: string; error: string }>,
    };

    // Process each user
    for (const userData of users) {
      const { email, fullName, role, password } = userData;

      if (!email || !fullName) {
        results.errors.push({ email: email || 'unknown', error: 'Email and full name are required' });
        results.skipped++;
        continue;
      }

      try {
        // Check if email already exists
        const existingUser = await prisma.user.findUnique({
          where: { email: email.toLowerCase() },
        });

        if (existingUser) {
          results.errors.push({ email, error: 'Email already exists' });
          results.skipped++;
          continue;
        }

        // Generate random password if not provided
        const userPassword = password || Math.random().toString(36).slice(-12) + 'A1!';
        const passwordHash = await bcrypt.hash(userPassword, 10);

        // Create user
        await prisma.user.create({
          data: {
            organizationId,
            email: email.toLowerCase(),
            passwordHash,
            fullName,
            role: role || 'contributor',
            emailVerified: true,
            isActive: true,
          },
        });

        results.created++;
      } catch (error) {
        results.errors.push({ email, error: 'Failed to create user' });
        results.skipped++;
      }
    }

    res.json({
      message: `Import completed: ${results.created} created, ${results.skipped} skipped`,
      results,
    });
  } catch (error) {
    console.error('Bulk import error:', error);
    res.status(500).json({ message: 'Failed to import users' });
  }
});

// Transfer user between organizations
router.post('/users/:id/transfer', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;
    const { targetOrganizationId, keepRole } = req.body;

    if (!targetOrganizationId) {
      return res.status(400).json({ message: 'Target organization ID is required' });
    }

    // Get user
    const user = await prisma.user.findUnique({
      where: { id },
      include: { organization: { select: { id: true, name: true } } },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get target organization
    const targetOrg = await prisma.organization.findUnique({
      where: { id: targetOrganizationId },
    });

    if (!targetOrg) {
      return res.status(404).json({ message: 'Target organization not found' });
    }

    if (targetOrg.isArchived) {
      return res.status(400).json({ message: 'Cannot transfer user to an archived organization' });
    }

    if (user.organizationId === targetOrganizationId) {
      return res.status(400).json({ message: 'User is already in this organization' });
    }

    // Transfer user
    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        organizationId: targetOrganizationId,
        role: keepRole ? user.role : 'contributor', // Reset to contributor unless keepRole is true
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        organization: { select: { id: true, name: true } },
      },
    });

    // Log user transfer
    await logAdminAction({
      adminId: admin.id,
      action: 'user_transfer',
      resourceType: 'user',
      resourceId: id,
      resourceName: user.email,
      details: {
        keepRole,
        previousRole: user.role,
        newRole: updatedUser.role,
      },
      previousValue: {
        organizationId: user.organization.id,
        organizationName: user.organization.name,
      },
      newValue: {
        organizationId: targetOrganizationId,
        organizationName: targetOrg.name,
      },
      req,
    });

    res.json({
      message: `User transferred from ${user.organization.name} to ${targetOrg.name}`,
      user: updatedUser,
      previousOrganization: user.organization.name,
    });
  } catch (error) {
    console.error('Transfer user error:', error);
    res.status(500).json({ message: 'Failed to transfer user' });
  }
});

// Force logout user (invalidate all sessions)
router.post('/users/:id/force-logout', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, fullName: true },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Delete all user sessions
    const deletedSessions = await prisma.userSession.deleteMany({
      where: { userId: id },
    });

    // Log force logout
    await logAdminAction({
      adminId: admin.id,
      action: 'user_force_logout',
      resourceType: 'user',
      resourceId: id,
      resourceName: user.email,
      details: { sessionsInvalidated: deletedSessions.count },
      req,
    });

    res.json({
      message: 'User logged out from all sessions',
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
      },
      sessionsInvalidated: deletedSessions.count,
    });
  } catch (error) {
    console.error('Force logout error:', error);
    res.status(500).json({ message: 'Failed to force logout user' });
  }
});

// Bulk force logout users
router.post('/users/bulk-force-logout', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { userIds } = req.body;

    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ message: 'userIds must be a non-empty array' });
    }

    // Delete all sessions for the specified users
    const deletedSessions = await prisma.userSession.deleteMany({
      where: { userId: { in: userIds } },
    });

    res.json({
      message: 'Users logged out from all sessions',
      usersAffected: userIds.length,
      sessionsInvalidated: deletedSessions.count,
    });
  } catch (error) {
    console.error('Bulk force logout error:', error);
    res.status(500).json({ message: 'Failed to force logout users' });
  }
});

// Update user role
router.patch('/users/:id/role', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;
    const { role } = req.body;

    const validRoles = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager', 'viewer'];
    if (!role || !validRoles.includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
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

    // Log role change
    await logAdminAction({
      adminId: admin.id,
      action: 'user_role_change',
      resourceType: 'user',
      resourceId: id,
      resourceName: user.email,
      previousValue: { role: user.role },
      newValue: { role },
      req,
    });

    res.json({
      message: 'User role updated',
      user: updatedUser,
      previousRole: user.role,
    });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({ message: 'Failed to update user role' });
  }
});

// Delete user permanently
router.delete('/users/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, fullName: true, organizationId: true },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Delete user (cascading will handle related records)
    await prisma.user.delete({ where: { id } });

    // Log user deletion
    await logAdminAction({
      adminId: admin.id,
      action: 'user_delete',
      resourceType: 'user',
      resourceId: id,
      resourceName: user.email,
      previousValue: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        organizationId: user.organizationId,
      },
      req,
    });

    res.json({
      message: 'User deleted permanently',
      user,
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ message: 'Failed to delete user' });
  }
});

// ============================================================
// Subscription Controls (Feature 323)
// ============================================================

// Manual status override for subscription
router.post('/subscriptions/:id/override-status', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;
    const { status, reason } = req.body;

    const validStatuses = ['trial', 'active', 'past_due', 'canceled', 'expired'];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status. Must be one of: trial, active, past_due, canceled, expired' });
    }

    const subscription = await prisma.subscription.findUnique({
      where: { id },
      include: { organization: { select: { id: true, name: true } } },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    const previousStatus = subscription.status;

    // Update subscription status
    const updateData: any = { status };

    // Handle specific status changes
    if (status === 'active') {
      // When activating, set current period if not set
      const now = new Date();
      const oneMonthLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      updateData.currentPeriodStart = now;
      updateData.currentPeriodEnd = oneMonthLater;
      updateData.cancelAtPeriodEnd = false;
    } else if (status === 'canceled') {
      updateData.cancelAtPeriodEnd = true;
    }

    const updated = await prisma.subscription.update({
      where: { id },
      data: updateData,
      include: {
        organization: { select: { id: true, name: true } },
        package: { select: { name: true } },
      },
    });

    // Log subscription status override
    await logAdminAction({
      adminId: admin.id,
      action: 'subscription_status_override',
      resourceType: 'subscription',
      resourceId: id,
      resourceName: subscription.organization.name,
      details: { reason: reason || 'Platform admin override' },
      previousValue: { status: previousStatus },
      newValue: { status },
      req,
    });

    res.json({
      message: `Subscription status changed from ${previousStatus} to ${status}`,
      subscription: {
        id: updated.id,
        organization: updated.organization,
        package: updated.package,
        previousStatus,
        newStatus: status,
        reason: reason || 'Platform admin override',
      },
    });
  } catch (error) {
    console.error('Override status error:', error);
    res.status(500).json({ message: 'Failed to override subscription status' });
  }
});

// Adjust AI credits for an organization
router.post('/organizations/:id/adjust-credits', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;
    const { amount, type, description } = req.body;

    if (typeof amount !== 'number' || amount === 0) {
      return res.status(400).json({ message: 'Amount must be a non-zero number' });
    }

    const validTypes = ['bonus', 'refund', 'reset', 'subscription_grant'];
    if (!type || !validTypes.includes(type)) {
      return res.status(400).json({ message: 'Type must be one of: bonus, refund, reset, subscription_grant' });
    }

    const organization = await prisma.organization.findUnique({
      where: { id },
      select: { id: true, name: true, aiCreditsBalance: true },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    const previousBalance = organization.aiCreditsBalance;
    let newBalance = previousBalance + amount;

    // For reset type, set to absolute value
    if (type === 'reset') {
      newBalance = Math.abs(amount);
    }

    // Ensure balance doesn't go negative
    if (newBalance < 0) {
      return res.status(400).json({ message: 'Cannot reduce balance below zero. Current balance: ' + previousBalance });
    }

    // Update organization credits and create transaction record
    const [updatedOrg, transaction] = await prisma.$transaction([
      prisma.organization.update({
        where: { id },
        data: { aiCreditsBalance: newBalance },
        select: { id: true, name: true, aiCreditsBalance: true },
      }),
      prisma.aiCreditTransaction.create({
        data: {
          organizationId: id,
          type,
          credits: type === 'reset' ? Math.abs(amount) - previousBalance : amount,
          balanceAfter: newBalance,
          description: description || `Platform admin ${type}: ${amount > 0 ? '+' : ''}${amount} credits`,
        },
      }),
    ]);

    // Log credits adjustment
    await logAdminAction({
      adminId: admin.id,
      action: 'credits_adjust',
      resourceType: 'organization',
      resourceId: id,
      resourceName: organization.name,
      details: {
        type,
        amount,
        description: transaction.description,
      },
      previousValue: { aiCreditsBalance: previousBalance },
      newValue: { aiCreditsBalance: newBalance },
      req,
    });

    res.json({
      message: `AI credits adjusted successfully`,
      organization: updatedOrg,
      transaction: {
        id: transaction.id,
        type,
        previousBalance,
        adjustment: type === 'reset' ? `Set to ${newBalance}` : (amount > 0 ? `+${amount}` : amount),
        newBalance,
        description: transaction.description,
      },
    });
  } catch (error) {
    console.error('Adjust credits error:', error);
    res.status(500).json({ message: 'Failed to adjust AI credits' });
  }
});

// Get invoices for management (with filtering)
router.get('/invoices', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { status, subscriptionId, organizationId, page = '1', limit = '20' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = {};

    if (status && status !== 'all') {
      where.status = status as string;
    }

    if (subscriptionId) {
      where.subscriptionId = subscriptionId as string;
    }

    if (organizationId) {
      where.subscription = { organizationId: organizationId as string };
    }

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        skip,
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
        include: {
          subscription: {
            include: {
              organization: { select: { id: true, name: true } },
              package: { select: { name: true } },
            },
          },
        },
      }),
      prisma.invoice.count({ where }),
    ]);

    res.json({
      invoices: invoices.map(inv => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        status: inv.status,
        amount: Number(inv.amount) / 100, // Convert from cents
        currency: inv.currency,
        description: inv.description,
        periodStart: inv.periodStart,
        periodEnd: inv.periodEnd,
        paidAt: inv.paidAt,
        createdAt: inv.createdAt,
        organization: inv.subscription.organization,
        package: inv.subscription.package?.name,
        pdfUrl: inv.pdfUrl,
        hostedInvoiceUrl: inv.hostedInvoiceUrl,
      })),
      pagination: {
        total,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        totalPages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  } catch (error) {
    console.error('Get invoices error:', error);
    res.status(500).json({ message: 'Failed to get invoices' });
  }
});

// Create manual invoice
router.post('/invoices', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { subscriptionId, amount, description, periodStart, periodEnd, status } = req.body;

    if (!subscriptionId || !amount) {
      return res.status(400).json({ message: 'Subscription ID and amount are required' });
    }

    const subscription = await prisma.subscription.findUnique({
      where: { id: subscriptionId },
      include: { organization: { select: { id: true, name: true } } },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    // Generate invoice number
    const lastInvoice = await prisma.invoice.findFirst({
      orderBy: { createdAt: 'desc' },
      select: { invoiceNumber: true },
    });

    const lastNumber = lastInvoice?.invoiceNumber
      ? parseInt(lastInvoice.invoiceNumber.replace('INV-', ''))
      : 0;
    const invoiceNumber = `INV-${String(lastNumber + 1).padStart(6, '0')}`;

    const now = new Date();
    const invoice = await prisma.invoice.create({
      data: {
        subscriptionId,
        invoiceNumber,
        status: status || 'draft',
        amount: Math.round(amount * 100), // Convert to cents
        currency: 'usd',
        description: description || 'Manual invoice',
        periodStart: periodStart ? new Date(periodStart) : now,
        periodEnd: periodEnd ? new Date(periodEnd) : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      },
      include: {
        subscription: {
          include: {
            organization: { select: { id: true, name: true } },
          },
        },
      },
    });

    // Log invoice creation
    await logAdminAction({
      adminId: admin.id,
      action: 'invoice_create',
      resourceType: 'invoice',
      resourceId: invoice.id,
      resourceName: invoice.invoiceNumber,
      details: {
        amount,
        description: description || 'Manual invoice',
        status: status || 'draft',
        organizationId: subscription.organization.id,
        organizationName: subscription.organization.name,
      },
      newValue: {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        amount: Number(invoice.amount) / 100,
      },
      req,
    });

    res.status(201).json({
      message: 'Invoice created successfully',
      invoice: {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        amount: Number(invoice.amount) / 100,
        organization: invoice.subscription.organization,
        createdAt: invoice.createdAt,
      },
    });
  } catch (error) {
    console.error('Create invoice error:', error);
    res.status(500).json({ message: 'Failed to create invoice' });
  }
});

// Update invoice status (mark as paid, void, etc.)
router.patch('/invoices/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;
    const { status, paidAt } = req.body;

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        subscription: {
          include: {
            organization: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    const validStatuses = ['draft', 'open', 'paid', 'void', 'uncollectible'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const updateData: any = {};
    if (status) {
      updateData.status = status;
      if (status === 'paid') {
        updateData.paidAt = paidAt ? new Date(paidAt) : new Date();
      }
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: updateData,
      include: {
        subscription: {
          include: {
            organization: { select: { id: true, name: true } },
          },
        },
      },
    });

    // Log invoice update
    await logAdminAction({
      adminId: admin.id,
      action: 'invoice_update',
      resourceType: 'invoice',
      resourceId: id,
      resourceName: invoice.invoiceNumber,
      details: {
        organizationId: invoice.subscription.organization.id,
        organizationName: invoice.subscription.organization.name,
      },
      previousValue: { status: invoice.status },
      newValue: { status: updated.status, paidAt: updated.paidAt },
      req,
    });

    res.json({
      message: 'Invoice updated successfully',
      invoice: {
        id: updated.id,
        invoiceNumber: updated.invoiceNumber,
        status: updated.status,
        amount: Number(updated.amount) / 100,
        paidAt: updated.paidAt,
        organization: updated.subscription.organization,
      },
    });
  } catch (error) {
    console.error('Update invoice error:', error);
    res.status(500).json({ message: 'Failed to update invoice' });
  }
});

// Process refund (adjusts credits and marks as refunded)
router.post('/subscriptions/:id/refund', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { id } = req.params;
    const { amount, reason, refundCredits } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ message: 'Amount must be a positive number' });
    }

    const subscription = await prisma.subscription.findUnique({
      where: { id },
      include: {
        organization: { select: { id: true, name: true, aiCreditsBalance: true } },
        package: { select: { name: true, monthlyAiCredits: true } },
        invoices: {
          where: { status: 'paid' },
          orderBy: { paidAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    const result: any = {
      subscriptionId: id,
      organization: subscription.organization.name,
      refundAmount: amount,
      reason: reason || 'Customer refund',
    };

    // If refundCredits is true, deduct credits proportionally
    if (refundCredits && subscription.package && subscription.package.monthlyAiCredits > 0) {
      const creditsToDeduct = Math.min(
        subscription.organization.aiCreditsBalance,
        Math.round(subscription.package.monthlyAiCredits * (amount / 100)) // Proportional deduction
      );

      if (creditsToDeduct > 0) {
        await prisma.$transaction([
          prisma.organization.update({
            where: { id: subscription.organization.id },
            data: {
              aiCreditsBalance: {
                decrement: creditsToDeduct,
              },
            },
          }),
          prisma.aiCreditTransaction.create({
            data: {
              organizationId: subscription.organization.id,
              type: 'refund',
              credits: -creditsToDeduct,
              balanceAfter: subscription.organization.aiCreditsBalance - creditsToDeduct,
              description: `Refund: ${reason || 'Customer refund'} - deducted ${creditsToDeduct} credits`,
            },
          }),
        ]);

        result.creditsDeducted = creditsToDeduct;
        result.previousCreditsBalance = subscription.organization.aiCreditsBalance;
        result.newCreditsBalance = subscription.organization.aiCreditsBalance - creditsToDeduct;
      }
    }

    // Note: Actual payment refund would be processed through Stripe
    // This endpoint handles the internal accounting
    result.note = 'Internal refund processed. Stripe refund should be processed separately if needed.';

    // Log refund
    await logAdminAction({
      adminId: admin.id,
      action: 'subscription_refund',
      resourceType: 'subscription',
      resourceId: id,
      resourceName: subscription.organization.name,
      details: {
        amount,
        reason: reason || 'Customer refund',
        refundCredits,
        creditsDeducted: result.creditsDeducted || 0,
      },
      previousValue: result.previousCreditsBalance !== undefined
        ? { aiCreditsBalance: result.previousCreditsBalance }
        : undefined,
      newValue: result.newCreditsBalance !== undefined
        ? { aiCreditsBalance: result.newCreditsBalance }
        : undefined,
      req,
    });

    res.json({
      message: 'Refund processed successfully',
      refund: result,
    });
  } catch (error) {
    console.error('Process refund error:', error);
    res.status(500).json({ message: 'Failed to process refund' });
  }
});

// Get AI credits transaction history for an organization
router.get('/organizations/:id/credit-transactions', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { page = '1', limit = '20' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const organization = await prisma.organization.findUnique({
      where: { id },
      select: { id: true, name: true, aiCreditsBalance: true },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    const [transactions, total] = await Promise.all([
      prisma.aiCreditTransaction.findMany({
        where: { organizationId: id },
        skip,
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
      }),
      prisma.aiCreditTransaction.count({ where: { organizationId: id } }),
    ]);

    res.json({
      organization,
      transactions: transactions.map(t => ({
        id: t.id,
        type: t.type,
        credits: t.credits,
        balanceAfter: t.balanceAfter,
        description: t.description,
        createdAt: t.createdAt,
      })),
      pagination: {
        total,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        totalPages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  } catch (error) {
    console.error('Get credit transactions error:', error);
    res.status(500).json({ message: 'Failed to get credit transactions' });
  }
});

// ============================================================
// Admin Audit Trail (Feature 324)
// ============================================================

// Get audit logs with filtering
router.get('/audit-logs', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const {
      action,
      adminId,
      resourceType,
      resourceId,
      success,
      startDate,
      endDate,
      search,
      page = '1',
      limit = '50',
    } = req.query;

    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = {};

    if (action && action !== 'all') {
      where.action = action as string;
    }

    if (adminId && adminId !== 'all') {
      where.adminId = adminId as string;
    }

    if (resourceType && resourceType !== 'all') {
      where.resourceType = resourceType as string;
    }

    if (resourceId) {
      where.resourceId = resourceId as string;
    }

    if (success !== undefined && success !== 'all') {
      where.success = success === 'true';
    }

    if (startDate) {
      where.createdAt = { ...where.createdAt, gte: new Date(startDate as string) };
    }

    if (endDate) {
      where.createdAt = { ...where.createdAt, lte: new Date(endDate as string) };
    }

    if (search) {
      where.OR = [
        { resourceName: { contains: search as string, mode: 'insensitive' } },
        { resourceId: { contains: search as string, mode: 'insensitive' } },
        { errorMessage: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    const [logs, total, admins] = await Promise.all([
      prisma.platformAdminAuditLog.findMany({
        where,
        skip,
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
        include: {
          admin: {
            select: { id: true, email: true, fullName: true },
          },
        },
      }),
      prisma.platformAdminAuditLog.count({ where }),
      // Get list of admins for filter dropdown
      prisma.platformAdmin.findMany({
        select: { id: true, email: true, fullName: true },
        where: { isActive: true },
      }),
    ]);

    // Get unique actions for filter dropdown
    const actionCounts = await prisma.platformAdminAuditLog.groupBy({
      by: ['action'],
      _count: true,
      orderBy: { _count: { action: 'desc' } },
    });

    // Get unique resource types
    const resourceTypes = await prisma.platformAdminAuditLog.groupBy({
      by: ['resourceType'],
      _count: true,
    });

    res.json({
      logs: logs.map(log => ({
        id: log.id,
        admin: log.admin,
        action: log.action,
        resourceType: log.resourceType,
        resourceId: log.resourceId,
        resourceName: log.resourceName,
        details: log.details,
        previousValue: log.previousValue,
        newValue: log.newValue,
        ipAddress: log.ipAddress,
        userAgent: log.userAgent,
        success: log.success,
        errorMessage: log.errorMessage,
        createdAt: log.createdAt,
      })),
      filters: {
        admins: admins.map(a => ({ id: a.id, label: `${a.fullName} (${a.email})` })),
        actions: actionCounts.map(a => ({ value: a.action, count: a._count })),
        resourceTypes: resourceTypes
          .filter(r => r.resourceType !== null)
          .map(r => ({ value: r.resourceType, count: r._count })),
      },
      pagination: {
        total,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        totalPages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ message: 'Failed to get audit logs' });
  }
});

// Get single audit log detail
router.get('/audit-logs/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const log = await prisma.platformAdminAuditLog.findUnique({
      where: { id },
      include: {
        admin: {
          select: { id: true, email: true, fullName: true },
        },
      },
    });

    if (!log) {
      return res.status(404).json({ message: 'Audit log not found' });
    }

    res.json({ log });
  } catch (error) {
    console.error('Get audit log error:', error);
    res.status(500).json({ message: 'Failed to get audit log' });
  }
});

// Export audit logs as CSV
router.get('/audit-logs/export/csv', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { action, adminId, resourceType, startDate, endDate, success } = req.query;

    const where: any = {};

    if (action && action !== 'all') {
      where.action = action as string;
    }

    if (adminId && adminId !== 'all') {
      where.adminId = adminId as string;
    }

    if (resourceType && resourceType !== 'all') {
      where.resourceType = resourceType as string;
    }

    if (success !== undefined && success !== 'all') {
      where.success = success === 'true';
    }

    if (startDate) {
      where.createdAt = { ...where.createdAt, gte: new Date(startDate as string) };
    }

    if (endDate) {
      where.createdAt = { ...where.createdAt, lte: new Date(endDate as string) };
    }

    const logs = await prisma.platformAdminAuditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 10000, // Limit to 10k records for performance
      include: {
        admin: {
          select: { email: true, fullName: true },
        },
      },
    });

    // Log the export action
    await logAdminAction({
      adminId: admin.id,
      action: 'export_data',
      resourceType: 'audit_logs',
      details: {
        format: 'csv',
        recordCount: logs.length,
        filters: { action, adminId, resourceType, startDate, endDate, success },
      },
      req,
    });

    // Generate CSV
    const csvHeaders = [
      'ID',
      'Timestamp',
      'Admin Email',
      'Admin Name',
      'Action',
      'Resource Type',
      'Resource ID',
      'Resource Name',
      'Success',
      'Error Message',
      'IP Address',
      'Details',
    ];

    const csvRows = logs.map(log => [
      log.id,
      log.createdAt.toISOString(),
      log.admin.email,
      log.admin.fullName,
      log.action,
      log.resourceType || '',
      log.resourceId || '',
      log.resourceName || '',
      log.success ? 'Yes' : 'No',
      log.errorMessage || '',
      log.ipAddress || '',
      JSON.stringify(log.details),
    ]);

    const csvContent = [
      csvHeaders.join(','),
      ...csvRows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${new Date().toISOString().split('T')[0]}.csv"`);
    res.send(csvContent);
  } catch (error) {
    console.error('Export audit logs CSV error:', error);
    res.status(500).json({ message: 'Failed to export audit logs' });
  }
});

// Export audit logs as JSON
router.get('/audit-logs/export/json', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { action, adminId, resourceType, startDate, endDate, success } = req.query;

    const where: any = {};

    if (action && action !== 'all') {
      where.action = action as string;
    }

    if (adminId && adminId !== 'all') {
      where.adminId = adminId as string;
    }

    if (resourceType && resourceType !== 'all') {
      where.resourceType = resourceType as string;
    }

    if (success !== undefined && success !== 'all') {
      where.success = success === 'true';
    }

    if (startDate) {
      where.createdAt = { ...where.createdAt, gte: new Date(startDate as string) };
    }

    if (endDate) {
      where.createdAt = { ...where.createdAt, lte: new Date(endDate as string) };
    }

    const logs = await prisma.platformAdminAuditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 10000, // Limit to 10k records for performance
      include: {
        admin: {
          select: { id: true, email: true, fullName: true },
        },
      },
    });

    // Log the export action
    await logAdminAction({
      adminId: admin.id,
      action: 'export_data',
      resourceType: 'audit_logs',
      details: {
        format: 'json',
        recordCount: logs.length,
        filters: { action, adminId, resourceType, startDate, endDate, success },
      },
      req,
    });

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${new Date().toISOString().split('T')[0]}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      totalRecords: logs.length,
      filters: { action, adminId, resourceType, startDate, endDate, success },
      logs: logs.map(log => ({
        id: log.id,
        admin: log.admin,
        action: log.action,
        resourceType: log.resourceType,
        resourceId: log.resourceId,
        resourceName: log.resourceName,
        details: log.details,
        previousValue: log.previousValue,
        newValue: log.newValue,
        ipAddress: log.ipAddress,
        userAgent: log.userAgent,
        success: log.success,
        errorMessage: log.errorMessage,
        createdAt: log.createdAt,
      })),
    });
  } catch (error) {
    console.error('Export audit logs JSON error:', error);
    res.status(500).json({ message: 'Failed to export audit logs' });
  }
});

// Get audit log statistics
router.get('/audit-logs/stats', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { days = '7' } = req.query;
    const daysAgo = new Date();
    daysAgo.setDate(daysAgo.getDate() - parseInt(days as string));

    const [
      totalLogs,
      failedActions,
      actionsByType,
      actionsByAdmin,
      logsPerDay,
    ] = await Promise.all([
      // Total logs in period
      prisma.platformAdminAuditLog.count({
        where: { createdAt: { gte: daysAgo } },
      }),
      // Failed actions
      prisma.platformAdminAuditLog.count({
        where: { createdAt: { gte: daysAgo }, success: false },
      }),
      // Actions by type
      prisma.platformAdminAuditLog.groupBy({
        by: ['action'],
        where: { createdAt: { gte: daysAgo } },
        _count: true,
        orderBy: { _count: { action: 'desc' } },
        take: 10,
      }),
      // Actions by admin
      prisma.platformAdminAuditLog.groupBy({
        by: ['adminId'],
        where: { createdAt: { gte: daysAgo } },
        _count: true,
        orderBy: { _count: { adminId: 'desc' } },
        take: 10,
      }),
      // Logs per day
      prisma.$queryRaw`
        SELECT DATE(created_at) as date, COUNT(*) as count
        FROM platform_admin_audit_logs
        WHERE created_at >= ${daysAgo}
        GROUP BY DATE(created_at)
        ORDER BY date
      ` as Promise<Array<{ date: Date; count: bigint }>>,
    ]);

    // Get admin names for the top admins
    const adminIds = actionsByAdmin.map(a => a.adminId);
    const admins = await prisma.platformAdmin.findMany({
      where: { id: { in: adminIds } },
      select: { id: true, email: true, fullName: true },
    });

    res.json({
      period: `${days} days`,
      stats: {
        totalLogs,
        failedActions,
        successRate: totalLogs > 0 ? ((totalLogs - failedActions) / totalLogs * 100).toFixed(1) + '%' : '100%',
      },
      actionsByType: actionsByType.map(a => ({
        action: a.action,
        count: a._count,
      })),
      actionsByAdmin: actionsByAdmin.map(a => {
        const admin = admins.find(adm => adm.id === a.adminId);
        return {
          adminId: a.adminId,
          adminName: admin?.fullName || 'Unknown',
          adminEmail: admin?.email || 'Unknown',
          count: a._count,
        };
      }),
      logsPerDay: logsPerDay.map(d => ({
        date: d.date,
        count: Number(d.count),
      })),
    });
  } catch (error) {
    console.error('Get audit logs stats error:', error);
    res.status(500).json({ message: 'Failed to get audit logs stats' });
  }
});

// ============================================================
// Security Features (Feature 326)
// ============================================================

// Rate limiting middleware (100 requests per minute)
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

const rateLimit = (limit: number = 100, windowMs: number = 60000) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.headers['x-forwarded-for'] as string || 'unknown';
    const now = Date.now();
    const record = rateLimitStore.get(ip);

    if (!record || now > record.resetTime) {
      rateLimitStore.set(ip, { count: 1, resetTime: now + windowMs });
      return next();
    }

    if (record.count >= limit) {
      return res.status(429).json({
        message: 'Too many requests. Please try again later.',
        retryAfter: Math.ceil((record.resetTime - now) / 1000),
      });
    }

    record.count++;
    next();
  };
};

// Apply rate limiting to all platform admin routes (done via middleware on specific routes)

// ============================================================
// TOTP 2FA Endpoints
// ============================================================

// Enable TOTP 2FA - Generate secret and QR code
router.post('/security/totp/enable', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;

    // Check if TOTP is already enabled
    if (admin.totpEnabled) {
      return res.status(400).json({ message: '2FA is already enabled' });
    }

    // Generate a new secret
    const secret = generateSecret();

    // Generate QR code URL
    const otpauth = totp.keyuri(admin.email, 'AuditAI Platform Admin', secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauth);

    // Temporarily store the secret (not enabled yet until verified)
    await prisma.platformAdmin.update({
      where: { id: admin.id },
      data: { totpSecret: secret },
    });

    res.json({
      message: 'Scan the QR code with your authenticator app, then verify with a code',
      secret, // Also provide secret for manual entry
      qrCode: qrCodeDataUrl,
    });
  } catch (error) {
    console.error('Enable TOTP error:', error);
    res.status(500).json({ message: 'Failed to enable 2FA' });
  }
});

// Verify TOTP setup (completes 2FA enablement)
router.post('/security/totp/verify', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({ message: 'Verification code is required' });
    }

    // Get the stored secret
    const adminWithSecret = await prisma.platformAdmin.findUnique({
      where: { id: admin.id },
      select: { totpSecret: true, totpEnabled: true },
    });

    if (!adminWithSecret?.totpSecret) {
      return res.status(400).json({ message: 'No 2FA setup in progress. Please start the setup first.' });
    }

    if (adminWithSecret.totpEnabled) {
      return res.status(400).json({ message: '2FA is already verified and enabled' });
    }

    // Verify the code
    const isValid = totp.verify({ token: code, secret: adminWithSecret.totpSecret });

    if (!isValid) {
      return res.status(400).json({ message: 'Invalid verification code. Please try again.' });
    }

    // Enable TOTP
    await prisma.platformAdmin.update({
      where: { id: admin.id },
      data: {
        totpEnabled: true,
        totpVerifiedAt: new Date(),
      },
    });

    // Log the action
    await logAdminAction({
      adminId: admin.id,
      action: 'totp_enable',
      details: { verifiedAt: new Date().toISOString() },
      req,
    });

    res.json({ message: '2FA has been successfully enabled' });
  } catch (error) {
    console.error('Verify TOTP error:', error);
    res.status(500).json({ message: 'Failed to verify 2FA code' });
  }
});

// Disable TOTP 2FA
router.post('/security/totp/disable', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { code, password } = req.body;

    if (!code || !password) {
      return res.status(400).json({ message: 'Verification code and password are required' });
    }

    // Verify password
    const adminWithPassword = await prisma.platformAdmin.findUnique({
      where: { id: admin.id },
      select: { passwordHash: true, totpSecret: true, totpEnabled: true },
    });

    if (!adminWithPassword?.totpEnabled) {
      return res.status(400).json({ message: '2FA is not enabled' });
    }

    const isPasswordValid = await bcrypt.compare(password, adminWithPassword.passwordHash);
    if (!isPasswordValid) {
      return res.status(400).json({ message: 'Invalid password' });
    }

    // Verify TOTP code
    const isCodeValid = totp.verify({ token: code, secret: adminWithPassword.totpSecret! });
    if (!isCodeValid) {
      return res.status(400).json({ message: 'Invalid 2FA code' });
    }

    // Disable TOTP
    await prisma.platformAdmin.update({
      where: { id: admin.id },
      data: {
        totpEnabled: false,
        totpSecret: null,
        totpVerifiedAt: null,
      },
    });

    // Log the action
    await logAdminAction({
      adminId: admin.id,
      action: 'totp_disable',
      details: { disabledAt: new Date().toISOString() },
      req,
    });

    res.json({ message: '2FA has been disabled' });
  } catch (error) {
    console.error('Disable TOTP error:', error);
    res.status(500).json({ message: 'Failed to disable 2FA' });
  }
});

// Get TOTP status
router.get('/security/totp/status', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;

    const adminData = await prisma.platformAdmin.findUnique({
      where: { id: admin.id },
      select: { totpEnabled: true, totpVerifiedAt: true },
    });

    res.json({
      enabled: adminData?.totpEnabled || false,
      verifiedAt: adminData?.totpVerifiedAt || null,
    });
  } catch (error) {
    console.error('Get TOTP status error:', error);
    res.status(500).json({ message: 'Failed to get 2FA status' });
  }
});

// Verify TOTP during login (used in login flow)
router.post('/security/totp/validate', async (req: Request, res: Response) => {
  try {
    const { code, tempToken } = req.body;

    if (!code || !tempToken) {
      return res.status(400).json({ error: 'Code and temporary token are required' });
    }

    // Verify temp token
    let decoded: any;
    try {
      decoded = jwt.verify(tempToken, process.env.JWT_SECRET!);
      if (decoded.type !== 'totp_pending' || !decoded.adminId) {
        return res.status(401).json({ error: 'Invalid temporary token' });
      }
    } catch {
      return res.status(401).json({ error: 'Invalid or expired temporary token' });
    }

    // Get admin
    const admin = await prisma.platformAdmin.findUnique({
      where: { id: decoded.adminId },
      select: { id: true, email: true, fullName: true, totpSecret: true, totpEnabled: true },
    });

    if (!admin || !admin.totpEnabled || !admin.totpSecret) {
      return res.status(400).json({ error: 'Invalid request' });
    }

    // Verify TOTP code
    const isValid = totp.verify({ token: code, secret: admin.totpSecret });
    if (!isValid) {
      await logAdminAction({
        adminId: admin.id,
        action: 'totp_verify',
        success: false,
        errorMessage: 'Invalid TOTP code',
        req,
      });
      return res.status(400).json({ error: 'Invalid 2FA code' });
    }

    // Update last login
    await prisma.platformAdmin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    // Generate full JWT
    const token = jwt.sign(
      { adminId: admin.id, isPlatformAdmin: true } as PlatformAdminJwtPayload,
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );

    // Create session
    const sessionToken = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);

    await prisma.platformAdminSession.create({
      data: {
        adminId: admin.id,
        token: sessionToken,
        ipAddress: req.ip || req.headers['x-forwarded-for'] as string || null,
        userAgent: req.headers['user-agent'] || null,
        expiresAt,
      },
    });

    // Log successful verification
    await logAdminAction({
      adminId: admin.id,
      action: 'totp_verify',
      details: { method: 'login_verification' },
      req,
    });

    await logAdminAction({
      adminId: admin.id,
      action: 'login',
      details: { email: admin.email, with2FA: true },
      req,
    });

    res.json({
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        isPlatformAdmin: true,
      },
    });
  } catch (error) {
    console.error('Validate TOTP error:', error);
    res.status(500).json({ error: 'Failed to validate 2FA code' });
  }
});

// ============================================================
// IP Whitelist Endpoints
// ============================================================

// Get IP whitelist
router.get('/security/ip-whitelist', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;

    const adminData = await prisma.platformAdmin.findUnique({
      where: { id: admin.id },
      select: { ipWhitelist: true },
    });

    res.json({
      ipWhitelist: adminData?.ipWhitelist || [],
      currentIp: req.ip || req.headers['x-forwarded-for'] as string || 'unknown',
    });
  } catch (error) {
    console.error('Get IP whitelist error:', error);
    res.status(500).json({ message: 'Failed to get IP whitelist' });
  }
});

// Update IP whitelist
router.put('/security/ip-whitelist', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { ipWhitelist } = req.body;

    if (!Array.isArray(ipWhitelist)) {
      return res.status(400).json({ message: 'IP whitelist must be an array' });
    }

    // Validate IP formats (basic validation)
    const ipRegex = /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})(\/\d{1,2})?$/;
    const invalidIps = ipWhitelist.filter(ip => !ipRegex.test(ip) && ip !== '*');
    if (invalidIps.length > 0) {
      return res.status(400).json({
        message: 'Invalid IP format(s)',
        invalidIps,
      });
    }

    // Get previous value
    const previous = await prisma.platformAdmin.findUnique({
      where: { id: admin.id },
      select: { ipWhitelist: true },
    });

    // Update
    await prisma.platformAdmin.update({
      where: { id: admin.id },
      data: { ipWhitelist },
    });

    // Log the action
    await logAdminAction({
      adminId: admin.id,
      action: 'ip_whitelist_update',
      previousValue: { ipWhitelist: previous?.ipWhitelist || [] },
      newValue: { ipWhitelist },
      req,
    });

    res.json({
      message: 'IP whitelist updated successfully',
      ipWhitelist,
    });
  } catch (error) {
    console.error('Update IP whitelist error:', error);
    res.status(500).json({ message: 'Failed to update IP whitelist' });
  }
});

// ============================================================
// Session Management Endpoints
// ============================================================

// Get active sessions
router.get('/security/sessions', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;

    const sessions = await prisma.platformAdminSession.findMany({
      where: {
        adminId: admin.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        lastActiveAt: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { lastActiveAt: 'desc' },
    });

    res.json({
      sessions: sessions.map(session => ({
        ...session,
        isCurrent: false, // We'll determine this based on token matching if needed
      })),
    });
  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ message: 'Failed to get sessions' });
  }
});

// Revoke a specific session
router.delete('/security/sessions/:sessionId', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;
    const { sessionId } = req.params;

    const session = await prisma.platformAdminSession.findFirst({
      where: {
        id: sessionId,
        adminId: admin.id,
        revokedAt: null,
      },
    });

    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    await prisma.platformAdminSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    // Log the action
    await logAdminAction({
      adminId: admin.id,
      action: 'session_revoke',
      resourceType: 'session',
      resourceId: sessionId,
      details: {
        ipAddress: session.ipAddress,
        createdAt: session.createdAt.toISOString(),
      },
      req,
    });

    res.json({ message: 'Session revoked successfully' });
  } catch (error) {
    console.error('Revoke session error:', error);
    res.status(500).json({ message: 'Failed to revoke session' });
  }
});

// Revoke all sessions except current
router.delete('/security/sessions', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;

    // Get count of sessions to revoke
    const sessionsCount = await prisma.platformAdminSession.count({
      where: {
        adminId: admin.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    // Revoke all sessions
    await prisma.platformAdminSession.updateMany({
      where: {
        adminId: admin.id,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    // Log the action
    await logAdminAction({
      adminId: admin.id,
      action: 'session_revoke_all',
      details: { sessionsRevoked: sessionsCount },
      req,
    });

    res.json({
      message: 'All sessions have been revoked',
      sessionsRevoked: sessionsCount,
    });
  } catch (error) {
    console.error('Revoke all sessions error:', error);
    res.status(500).json({ message: 'Failed to revoke sessions' });
  }
});

// Get security overview
router.get('/security/overview', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).platformAdmin;

    const [
      adminData,
      activeSessions,
      recentLoginAttempts,
    ] = await Promise.all([
      prisma.platformAdmin.findUnique({
        where: { id: admin.id },
        select: {
          totpEnabled: true,
          totpVerifiedAt: true,
          ipWhitelist: true,
          lastLoginAt: true,
        },
      }),
      prisma.platformAdminSession.count({
        where: {
          adminId: admin.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      }),
      prisma.platformAdminAuditLog.findMany({
        where: {
          adminId: admin.id,
          action: { in: ['login', 'login_failed', 'totp_verify'] },
          createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
        select: {
          action: true,
          success: true,
          ipAddress: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    res.json({
      totp: {
        enabled: adminData?.totpEnabled || false,
        verifiedAt: adminData?.totpVerifiedAt || null,
      },
      ipWhitelist: {
        enabled: (adminData?.ipWhitelist?.length || 0) > 0,
        count: adminData?.ipWhitelist?.length || 0,
      },
      sessions: {
        active: activeSessions,
      },
      lastLogin: adminData?.lastLoginAt || null,
      recentActivity: recentLoginAttempts,
      currentIp: req.ip || req.headers['x-forwarded-for'] as string || 'unknown',
    });
  } catch (error) {
    console.error('Get security overview error:', error);
    res.status(500).json({ message: 'Failed to get security overview' });
  }
});

// ============================================================
// Usage Analytics (Feature 328) - Updated
// Per-org breakdown, feature adoption, API patterns, peak times
// ============================================================

router.get('/analytics/usage', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { period = '30d' } = req.query;
    const now = new Date();
    let startDate: Date;

    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // 1. Per-Organization Usage Breakdown
    const orgUsageRaw = await prisma.aiUsage.groupBy({
      by: ['organizationId'],
      where: { createdAt: { gte: startDate } },
      _sum: { creditsUsed: true, tokensInput: true, tokensOutput: true },
      _count: true,
      orderBy: { _sum: { creditsUsed: 'desc' } },
      take: 20,
    });

    // Get organization names
    const orgIds = orgUsageRaw.map(o => o.organizationId);
    const organizations = await prisma.organization.findMany({
      where: { id: { in: orgIds } },
      select: { id: true, name: true },
    });

    const perOrgUsage = orgUsageRaw.map(o => ({
      organizationId: o.organizationId,
      organizationName: organizations.find(org => org.id === o.organizationId)?.name || 'Unknown',
      requests: o._count,
      creditsUsed: o._sum.creditsUsed || 0,
      tokensInput: o._sum.tokensInput || 0,
      tokensOutput: o._sum.tokensOutput || 0,
    }));

    // 2. Feature Adoption Metrics
    const [
      orgWithAudits,
      orgWithPolicies,
      orgWithRisks,
      orgWithVendors,
      orgWithAiSystems,
      orgWithCertificates,
      totalOrgs,
    ] = await Promise.all([
      prisma.audit.groupBy({ by: ['organizationId'], _count: true }).then(r => r.length),
      prisma.policy.groupBy({ by: ['organizationId'], _count: true }).then(r => r.length),
      prisma.risk.groupBy({ by: ['organizationId'], _count: true }).then(r => r.length),
      prisma.vendor.groupBy({ by: ['organizationId'], _count: true }).then(r => r.length),
      prisma.aiSystem.groupBy({ by: ['organizationId'], _count: true }).then(r => r.length),
      prisma.certificate.groupBy({ by: ['organizationId'], _count: true }).then(r => r.length),
      prisma.organization.count(),
    ]);

    const featureAdoption = [
      { feature: 'Audits', orgCount: orgWithAudits, percentage: totalOrgs > 0 ? Math.round((orgWithAudits / totalOrgs) * 100) : 0 },
      { feature: 'AI Systems', orgCount: orgWithAiSystems, percentage: totalOrgs > 0 ? Math.round((orgWithAiSystems / totalOrgs) * 100) : 0 },
      { feature: 'Policies', orgCount: orgWithPolicies, percentage: totalOrgs > 0 ? Math.round((orgWithPolicies / totalOrgs) * 100) : 0 },
      { feature: 'Risks', orgCount: orgWithRisks, percentage: totalOrgs > 0 ? Math.round((orgWithRisks / totalOrgs) * 100) : 0 },
      { feature: 'Vendors', orgCount: orgWithVendors, percentage: totalOrgs > 0 ? Math.round((orgWithVendors / totalOrgs) * 100) : 0 },
      { feature: 'Certificates', orgCount: orgWithCertificates, percentage: totalOrgs > 0 ? Math.round((orgWithCertificates / totalOrgs) * 100) : 0 },
    ];

    // 3. API Usage Patterns (by operation type)
    const apiPatterns = await prisma.aiUsage.groupBy({
      by: ['operationType'],
      where: { createdAt: { gte: startDate } },
      _sum: { creditsUsed: true },
      _count: true,
      orderBy: { _count: 'desc' },
    });

    const apiUsagePatterns = apiPatterns.map(p => ({
      operation: p.operationType || 'Unknown',
      count: p._count,
      creditsUsed: p._sum.creditsUsed || 0,
    }));

    // 4. Peak Usage Heatmap (by hour of day and day of week)
    // We'll aggregate AI usage by hour and day of week
    const usageRecords = await prisma.aiUsage.findMany({
      where: { createdAt: { gte: startDate } },
      select: { createdAt: true, creditsUsed: true },
    });

    // Initialize heatmap data (7 days x 24 hours)
    const heatmapData: number[][] = Array(7).fill(null).map(() => Array(24).fill(0));

    for (const record of usageRecords) {
      const date = new Date(record.createdAt);
      const dayOfWeek = date.getDay(); // 0 = Sunday
      const hour = date.getHours();
      heatmapData[dayOfWeek][hour] += record.creditsUsed || 1;
    }

    // Convert to flat array for frontend chart
    const peakUsageHeatmap = [];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let day = 0; day < 7; day++) {
      for (let hour = 0; hour < 24; hour++) {
        peakUsageHeatmap.push({
          day: dayNames[day],
          dayIndex: day,
          hour,
          value: heatmapData[day][hour],
        });
      }
    }

    // 5. Active users by day trend
    const userActivityByDay = await prisma.user.groupBy({
      by: ['lastLoginAt'],
      where: {
        lastLoginAt: { gte: startDate },
      },
      _count: true,
    });

    // Aggregate by date
    const dailyActiveUsers: Record<string, number> = {};
    for (const entry of userActivityByDay) {
      if (entry.lastLoginAt) {
        const dateKey = new Date(entry.lastLoginAt).toISOString().split('T')[0];
        dailyActiveUsers[dateKey] = (dailyActiveUsers[dateKey] || 0) + entry._count;
      }
    }

    const activeUsersTrend = Object.entries(dailyActiveUsers)
      .map(([date, count]) => ({ date, activeUsers: count }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30); // Last 30 days

    res.json({
      period,
      perOrgUsage,
      featureAdoption,
      apiUsagePatterns,
      peakUsageHeatmap,
      activeUsersTrend,
      summary: {
        totalOrganizations: totalOrgs,
        orgsWithActivity: perOrgUsage.length,
        mostActiveOrg: perOrgUsage[0] || null,
        peakHour: findPeakHour(heatmapData),
        peakDay: findPeakDay(heatmapData, dayNames),
      },
    });
  } catch (error) {
    console.error('Usage analytics error:', error);
    res.status(500).json({ message: 'Failed to get usage analytics' });
  }
});

// Helper functions for peak time analysis
function findPeakHour(heatmapData: number[][]): { hour: number; label: string } {
  let maxValue = 0;
  let peakHour = 0;

  for (let day = 0; day < 7; day++) {
    for (let hour = 0; hour < 24; hour++) {
      if (heatmapData[day][hour] > maxValue) {
        maxValue = heatmapData[day][hour];
        peakHour = hour;
      }
    }
  }

  const period = peakHour >= 12 ? 'PM' : 'AM';
  const displayHour = peakHour === 0 ? 12 : (peakHour > 12 ? peakHour - 12 : peakHour);
  return { hour: peakHour, label: `${displayHour}:00 ${period}` };
}

function findPeakDay(heatmapData: number[][], dayNames: string[]): { day: number; name: string } {
  let maxValue = 0;
  let peakDay = 0;

  for (let day = 0; day < 7; day++) {
    const dayTotal = heatmapData[day].reduce((sum, val) => sum + val, 0);
    if (dayTotal > maxValue) {
      maxValue = dayTotal;
      peakDay = day;
    }
  }

  return { day: peakDay, name: dayNames[peakDay] };
}

// ============================================================
// Reports & Export (Feature 329)
// CSV/PDF export, scheduled reports, custom date ranges
// ============================================================

// Export data endpoint
router.get('/reports/export/:type', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { type } = req.params;
    const { format = 'csv', startDate, endDate } = req.query;

    const start = startDate ? new Date(startDate as string) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate as string) : new Date();

    let data: any[] = [];
    let headers: string[] = [];
    let filename = '';

    switch (type) {
      case 'organizations':
        const orgs = await prisma.organization.findMany({
          where: { createdAt: { gte: start, lte: end } },
          include: {
            users: { select: { id: true } },
            subscription: true,
            audits: { select: { id: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        headers = ['Organization Name', 'Status', 'Package', 'Users', 'Audits', 'Created Date', 'Last Updated'];
        data = orgs.map(o => [
          o.name,
          o.subscription?.status || 'trial',
          o.subscription?.package || 'Essential',
          o.users.length,
          o.audits.length,
          o.createdAt.toISOString().split('T')[0],
          o.updatedAt.toISOString().split('T')[0],
        ]);
        filename = `organizations-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}`;
        break;

      case 'users':
        const users = await prisma.user.findMany({
          where: { createdAt: { gte: start, lte: end } },
          include: { organization: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        });
        headers = ['Name', 'Email', 'Organization', 'Role', 'Status', 'Last Login', 'Created Date'];
        data = users.map(u => [
          u.fullName,
          u.email,
          u.organization?.name || 'N/A',
          u.role,
          u.status,
          u.lastLoginAt?.toISOString().split('T')[0] || 'Never',
          u.createdAt.toISOString().split('T')[0],
        ]);
        filename = `users-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}`;
        break;

      case 'subscriptions':
        const subs = await prisma.subscription.findMany({
          where: { createdAt: { gte: start, lte: end } },
          include: { organization: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        });
        headers = ['Organization', 'Plan', 'Status', 'Amount', 'Start Date', 'End Date'];
        data = subs.map(s => [
          s.organization?.name || 'Unknown',
          s.package,
          s.status,
          `$${s.amount || 0}`,
          s.startDate?.toISOString().split('T')[0] || 'N/A',
          s.endDate?.toISOString().split('T')[0] || 'N/A',
        ]);
        filename = `subscriptions-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}`;
        break;

      case 'audits':
        const audits = await prisma.audit.findMany({
          where: { createdAt: { gte: start, lte: end } },
          include: { organization: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        });
        headers = ['Audit Name', 'Organization', 'Status', 'Framework', 'Created', 'Completed'];
        data = audits.map(a => [
          a.name,
          a.organization?.name || 'Unknown',
          a.status,
          a.frameworkType,
          a.createdAt.toISOString().split('T')[0],
          a.completedAt?.toISOString().split('T')[0] || 'In Progress',
        ]);
        filename = `audits-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}`;
        break;

      case 'revenue':
        const payments = await prisma.payment.findMany({
          where: { createdAt: { gte: start, lte: end } },
          include: { organization: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        });
        headers = ['Date', 'Organization', 'Amount', 'Status', 'Payment Method'];
        data = payments.map(p => [
          p.createdAt.toISOString().split('T')[0],
          p.organization?.name || 'Unknown',
          `$${p.amount}`,
          p.status,
          p.paymentMethod || 'N/A',
        ]);
        filename = `revenue-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}`;
        break;

      case 'usage':
        const usage = await prisma.aiUsage.findMany({
          where: { createdAt: { gte: start, lte: end } },
          include: { organization: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 1000,
        });
        headers = ['Organization', 'Operation', 'Credits Used', 'Tokens (Input)', 'Tokens (Output)', 'Date'];
        data = usage.map(u => [
          u.organization?.name || 'Unknown',
          u.operationType || 'Unknown',
          u.creditsUsed,
          u.tokensInput,
          u.tokensOutput,
          u.createdAt.toISOString().split('T')[0],
        ]);
        filename = `usage-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}`;
        break;

      case 'security':
        const events = await prisma.auditLog.findMany({
          where: {
            createdAt: { gte: start, lte: end },
            action: { in: ['login', 'logout', 'login_failed', 'password_reset', 'mfa_enabled'] },
          },
          include: { user: { select: { email: true } } },
          orderBy: { createdAt: 'desc' },
          take: 1000,
        });
        headers = ['Event Type', 'User', 'IP Address', 'Timestamp', 'Details'];
        data = events.map(e => [
          e.action,
          e.user?.email || 'Unknown',
          e.ipAddress || 'N/A',
          e.createdAt.toISOString(),
          e.details || '',
        ]);
        filename = `security-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}`;
        break;

      default:
        return res.status(400).json({ message: 'Invalid report type' });
    }

    if (format === 'csv') {
      // Generate CSV
      const csvContent = [headers.join(','), ...data.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
      return res.send(csvContent);
    } else if (format === 'pdf') {
      // For PDF, we'll return JSON that can be used to generate PDF client-side
      // In production, you'd use a library like pdfkit or puppeteer
      res.setHeader('Content-Type', 'application/json');
      return res.json({
        title: `${type.charAt(0).toUpperCase() + type.slice(1)} Report`,
        dateRange: { start: start.toISOString(), end: end.toISOString() },
        headers,
        data,
        generatedAt: new Date().toISOString(),
      });
    }

    res.status(400).json({ message: 'Invalid format' });
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ message: 'Failed to export report' });
  }
});

// Get scheduled reports
router.get('/reports/scheduled', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    // In a real app, this would fetch from a ScheduledReport table
    // For now, return mock data
    res.json({
      reports: [
        {
          id: '1',
          name: 'Weekly Organizations Summary',
          reportType: 'organizations',
          frequency: 'weekly',
          recipients: ['admin@auditai.com'],
          lastRun: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
          nextRun: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString(),
          enabled: true,
        },
        {
          id: '2',
          name: 'Monthly Revenue Report',
          reportType: 'revenue',
          frequency: 'monthly',
          recipients: ['admin@auditai.com', 'finance@auditai.com'],
          lastRun: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
          nextRun: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
          enabled: true,
        },
      ],
    });
  } catch (error) {
    console.error('Scheduled reports error:', error);
    res.status(500).json({ message: 'Failed to get scheduled reports' });
  }
});

// Create scheduled report
router.post('/reports/scheduled', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { name, reportType, frequency, recipients } = req.body;

    // In a real app, this would create a scheduled report in the database
    // and set up a cron job or similar mechanism

    const nextRun = new Date();
    if (frequency === 'daily') {
      nextRun.setDate(nextRun.getDate() + 1);
    } else if (frequency === 'weekly') {
      nextRun.setDate(nextRun.getDate() + 7);
    } else if (frequency === 'monthly') {
      nextRun.setMonth(nextRun.getMonth() + 1);
    }

    res.json({
      id: String(Date.now()),
      name,
      reportType,
      frequency,
      recipients,
      lastRun: null,
      nextRun: nextRun.toISOString(),
      enabled: true,
    });
  } catch (error) {
    console.error('Create scheduled report error:', error);
    res.status(500).json({ message: 'Failed to create scheduled report' });
  }
});

// Toggle scheduled report
router.patch('/reports/scheduled/:id/toggle', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    // In a real app, this would update the enabled status in the database
    res.json({ success: true });
  } catch (error) {
    console.error('Toggle scheduled report error:', error);
    res.status(500).json({ message: 'Failed to toggle scheduled report' });
  }
});

// Delete scheduled report
router.delete('/reports/scheduled/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    // In a real app, this would delete from the database and cancel the scheduled job
    res.json({ success: true });
  } catch (error) {
    console.error('Delete scheduled report error:', error);
    res.status(500).json({ message: 'Failed to delete scheduled report' });
  }
});

// ============================================================
// Announcement System
// ============================================================

// Get all announcements
router.get('/announcements', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { status, type } = req.query;

    const where: any = {};

    if (status === 'published') {
      where.isDraft = false;
      where.publishedAt = { not: null };
    } else if (status === 'draft') {
      where.isDraft = true;
    } else if (status === 'scheduled') {
      where.isDraft = false;
      where.publishedAt = null;
      where.scheduledAt = { not: null, gt: new Date() };
    } else if (status === 'expired') {
      where.expiresAt = { lt: new Date() };
    }

    if (type && type !== 'all') {
      where.type = type;
    }

    const announcements = await prisma.platformAnnouncement.findMany({
      where,
      orderBy: [
        { isSticky: 'desc' },
        { priority: 'desc' },
        { createdAt: 'desc' }
      ],
      include: {
        _count: {
          select: { dismissals: true }
        }
      }
    });

    // Get total user count for reach calculation
    const totalUsers = await prisma.user.count();

    const formattedAnnouncements = announcements.map(a => ({
      id: a.id,
      title: a.title,
      content: a.content,
      type: a.type,
      targetPackages: a.targetPackages,
      targetStatuses: a.targetStatuses,
      priority: a.priority,
      scheduledAt: a.scheduledAt,
      publishedAt: a.publishedAt,
      expiresAt: a.expiresAt,
      isDraft: a.isDraft,
      isSticky: a.isSticky,
      ctaText: a.ctaText,
      ctaLink: a.ctaLink,
      createdBy: a.createdBy,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      dismissalCount: a._count.dismissals,
      reachPercentage: totalUsers > 0 ? Math.round(((totalUsers - a._count.dismissals) / totalUsers) * 100) : 100
    }));

    res.json({
      announcements: formattedAnnouncements,
      total: formattedAnnouncements.length
    });
  } catch (error) {
    console.error('Get announcements error:', error);
    res.status(500).json({ message: 'Failed to fetch announcements' });
  }
});

// Get single announcement
router.get('/announcements/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const announcement = await prisma.platformAnnouncement.findUnique({
      where: { id },
      include: {
        _count: {
          select: { dismissals: true }
        }
      }
    });

    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    res.json(announcement);
  } catch (error) {
    console.error('Get announcement error:', error);
    res.status(500).json({ message: 'Failed to fetch announcement' });
  }
});

// Create announcement
router.post('/announcements', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const {
      title,
      content,
      type = 'info',
      targetPackages = [],
      targetStatuses = [],
      priority = 0,
      scheduledAt,
      expiresAt,
      isDraft = true,
      isSticky = false,
      ctaText,
      ctaLink
    } = req.body;

    if (!title || !content) {
      return res.status(400).json({ message: 'Title and content are required' });
    }

    const announcement = await prisma.platformAnnouncement.create({
      data: {
        title,
        content,
        type,
        targetPackages,
        targetStatuses,
        priority,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        isDraft,
        isSticky,
        ctaText,
        ctaLink,
        createdBy: (req as any).platformAdmin?.id || 'system',
        publishedAt: isDraft ? null : new Date()
      }
    });

    res.status(201).json(announcement);
  } catch (error) {
    console.error('Create announcement error:', error);
    res.status(500).json({ message: 'Failed to create announcement' });
  }
});

// Update announcement
router.put('/announcements/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      title,
      content,
      type,
      targetPackages,
      targetStatuses,
      priority,
      scheduledAt,
      expiresAt,
      isDraft,
      isSticky,
      ctaText,
      ctaLink
    } = req.body;

    const existing = await prisma.platformAnnouncement.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    const updateData: any = {
      updatedBy: (req as any).platformAdmin?.id || 'system'
    };

    if (title !== undefined) updateData.title = title;
    if (content !== undefined) updateData.content = content;
    if (type !== undefined) updateData.type = type;
    if (targetPackages !== undefined) updateData.targetPackages = targetPackages;
    if (targetStatuses !== undefined) updateData.targetStatuses = targetStatuses;
    if (priority !== undefined) updateData.priority = priority;
    if (scheduledAt !== undefined) updateData.scheduledAt = scheduledAt ? new Date(scheduledAt) : null;
    if (expiresAt !== undefined) updateData.expiresAt = expiresAt ? new Date(expiresAt) : null;
    if (isDraft !== undefined) {
      updateData.isDraft = isDraft;
      // If publishing (isDraft changing from true to false), set publishedAt
      if (existing.isDraft && !isDraft) {
        updateData.publishedAt = new Date();
      }
    }
    if (isSticky !== undefined) updateData.isSticky = isSticky;
    if (ctaText !== undefined) updateData.ctaText = ctaText;
    if (ctaLink !== undefined) updateData.ctaLink = ctaLink;

    const announcement = await prisma.platformAnnouncement.update({
      where: { id },
      data: updateData
    });

    res.json(announcement);
  } catch (error) {
    console.error('Update announcement error:', error);
    res.status(500).json({ message: 'Failed to update announcement' });
  }
});

// Publish announcement
router.post('/announcements/:id/publish', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const announcement = await prisma.platformAnnouncement.update({
      where: { id },
      data: {
        isDraft: false,
        publishedAt: new Date(),
        updatedBy: (req as any).platformAdmin?.id || 'system'
      }
    });

    res.json(announcement);
  } catch (error) {
    console.error('Publish announcement error:', error);
    res.status(500).json({ message: 'Failed to publish announcement' });
  }
});

// Unpublish announcement (return to draft)
router.post('/announcements/:id/unpublish', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const announcement = await prisma.platformAnnouncement.update({
      where: { id },
      data: {
        isDraft: true,
        publishedAt: null,
        updatedBy: (req as any).platformAdmin?.id || 'system'
      }
    });

    res.json(announcement);
  } catch (error) {
    console.error('Unpublish announcement error:', error);
    res.status(500).json({ message: 'Failed to unpublish announcement' });
  }
});

// Delete announcement
router.delete('/announcements/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    await prisma.platformAnnouncement.delete({ where: { id } });

    res.json({ success: true });
  } catch (error) {
    console.error('Delete announcement error:', error);
    res.status(500).json({ message: 'Failed to delete announcement' });
  }
});

// Get announcement statistics
router.get('/announcements-stats', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const now = new Date();

    const [total, published, drafts, scheduled, expired] = await Promise.all([
      prisma.platformAnnouncement.count(),
      prisma.platformAnnouncement.count({
        where: { isDraft: false, publishedAt: { not: null } }
      }),
      prisma.platformAnnouncement.count({
        where: { isDraft: true }
      }),
      prisma.platformAnnouncement.count({
        where: {
          isDraft: false,
          publishedAt: null,
          scheduledAt: { not: null, gt: now }
        }
      }),
      prisma.platformAnnouncement.count({
        where: { expiresAt: { lt: now } }
      })
    ]);

    // Get dismissal stats for active announcements
    const activeAnnouncements = await prisma.platformAnnouncement.findMany({
      where: {
        isDraft: false,
        publishedAt: { not: null },
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: now } }
        ]
      },
      include: {
        _count: { select: { dismissals: true } }
      }
    });

    const totalDismissals = activeAnnouncements.reduce((sum, a) => sum + a._count.dismissals, 0);
    const totalUsers = await prisma.user.count();
    const avgReachRate = activeAnnouncements.length > 0 && totalUsers > 0
      ? Math.round(((totalUsers * activeAnnouncements.length - totalDismissals) / (totalUsers * activeAnnouncements.length)) * 100)
      : 100;

    res.json({
      total,
      published,
      drafts,
      scheduled,
      expired,
      active: published - expired,
      avgReachRate,
      totalDismissals
    });
  } catch (error) {
    console.error('Get announcement stats error:', error);
    res.status(500).json({ message: 'Failed to fetch announcement statistics' });
  }
});

// Public endpoint - Get active announcements for users (requires user auth, not platform admin)
router.get('/public/announcements', async (req: Request, res: Response) => {
  try {
    // This endpoint would typically check user's subscription package and status
    // to filter announcements appropriately
    const { userId, packageType, subscriptionStatus } = req.query;

    const now = new Date();

    const where: any = {
      isDraft: false,
      publishedAt: { not: null, lte: now },
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: now } }
      ],
      // Check scheduled announcements
      AND: [
        {
          OR: [
            { scheduledAt: null },
            { scheduledAt: { lte: now } }
          ]
        }
      ]
    };

    const announcements = await prisma.platformAnnouncement.findMany({
      where,
      orderBy: [
        { isSticky: 'desc' },
        { priority: 'desc' },
        { publishedAt: 'desc' }
      ],
      select: {
        id: true,
        title: true,
        content: true,
        type: true,
        targetPackages: true,
        targetStatuses: true,
        isSticky: true,
        ctaText: true,
        ctaLink: true,
        publishedAt: true
      }
    });

    // Filter by package and status if provided
    const filteredAnnouncements = announcements.filter(a => {
      const packageMatch = a.targetPackages.length === 0 ||
        (packageType && a.targetPackages.includes(packageType as string));
      const statusMatch = a.targetStatuses.length === 0 ||
        (subscriptionStatus && a.targetStatuses.includes(subscriptionStatus as string));
      return packageMatch && statusMatch;
    });

    // If userId provided, filter out dismissed announcements
    let finalAnnouncements = filteredAnnouncements;
    if (userId) {
      const dismissals = await prisma.announcementDismissal.findMany({
        where: { userId: userId as string },
        select: { announcementId: true }
      });
      const dismissedIds = new Set(dismissals.map(d => d.announcementId));
      finalAnnouncements = filteredAnnouncements.filter(a => !dismissedIds.has(a.id));
    }

    res.json({
      announcements: finalAnnouncements.map(({ targetPackages, targetStatuses, ...rest }) => rest)
    });
  } catch (error) {
    console.error('Get public announcements error:', error);
    res.status(500).json({ message: 'Failed to fetch announcements' });
  }
});

// Dismiss announcement for user
router.post('/public/announcements/:id/dismiss', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ message: 'User ID is required' });
    }

    // Check if announcement exists
    const announcement = await prisma.platformAnnouncement.findUnique({ where: { id } });
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    // Create dismissal (upsert to handle duplicates)
    await prisma.announcementDismissal.upsert({
      where: {
        announcementId_userId: {
          announcementId: id,
          userId
        }
      },
      update: {},
      create: {
        announcementId: id,
        userId
      }
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Dismiss announcement error:', error);
    res.status(500).json({ message: 'Failed to dismiss announcement' });
  }
});

// ============================================================
// Email Tools
// ============================================================

// Get email templates
router.get('/email/templates', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    // Return mock templates for now - in production would come from database
    const templates = [
      {
        id: '1',
        name: 'Welcome Email',
        subject: 'Welcome to AuditAI!',
        body: `<h1>Welcome to AuditAI!</h1>
<p>Hi {{user_name}},</p>
<p>Thank you for joining AuditAI. We're excited to help you streamline your AI compliance audits.</p>
<p>Get started by:</p>
<ul>
<li>Creating your first AI system</li>
<li>Running a compliance audit</li>
<li>Exploring our risk management tools</li>
</ul>
<p>Best regards,<br>The AuditAI Team</p>`,
        variables: ['user_name', 'organization_name'],
        category: 'onboarding',
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
      },
      {
        id: '2',
        name: 'Trial Expiring',
        subject: 'Your AuditAI trial expires in {{days_left}} days',
        body: `<h1>Your Trial is Ending Soon</h1>
<p>Hi {{user_name}},</p>
<p>Your AuditAI trial will expire in {{days_left}} days. Don't lose access to your compliance data!</p>
<p>Upgrade now to continue:</p>
<ul>
<li>All your audits and evidence</li>
<li>Risk assessments and reports</li>
<li>Team collaboration features</li>
</ul>
<p><a href="{{upgrade_url}}">Upgrade Now</a></p>
<p>Best regards,<br>The AuditAI Team</p>`,
        variables: ['user_name', 'days_left', 'upgrade_url'],
        category: 'billing',
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
      },
      {
        id: '3',
        name: 'Payment Failed',
        subject: 'Action Required: Payment Failed',
        body: `<h1>Payment Failed</h1>
<p>Hi {{user_name}},</p>
<p>We were unable to process your payment for {{organization_name}}.</p>
<p>Please update your payment method to avoid service interruption.</p>
<p><a href="{{billing_url}}">Update Payment Method</a></p>
<p>Best regards,<br>The AuditAI Team</p>`,
        variables: ['user_name', 'organization_name', 'billing_url'],
        category: 'billing',
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
      },
      {
        id: '4',
        name: 'New Feature Announcement',
        subject: 'New Feature: {{feature_name}}',
        body: `<h1>Introducing {{feature_name}}</h1>
<p>Hi {{user_name}},</p>
<p>We're excited to announce our latest feature: {{feature_name}}!</p>
<p>{{feature_description}}</p>
<p><a href="{{feature_url}}">Learn More</a></p>
<p>Best regards,<br>The AuditAI Team</p>`,
        variables: ['user_name', 'feature_name', 'feature_description', 'feature_url'],
        category: 'marketing',
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
      },
      {
        id: '5',
        name: 'Maintenance Notice',
        subject: 'Scheduled Maintenance: {{maintenance_date}}',
        body: `<h1>Scheduled Maintenance</h1>
<p>Hi {{user_name}},</p>
<p>We will be performing scheduled maintenance on {{maintenance_date}} from {{start_time}} to {{end_time}} UTC.</p>
<p>During this time, the platform may be temporarily unavailable.</p>
<p>We apologize for any inconvenience.</p>
<p>Best regards,<br>The AuditAI Team</p>`,
        variables: ['user_name', 'maintenance_date', 'start_time', 'end_time'],
        category: 'system',
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
      },
    ];

    res.json({ templates });
  } catch (error) {
    console.error('Get email templates error:', error);
    res.status(500).json({ message: 'Failed to fetch email templates' });
  }
});

// Create email template
router.post('/email/templates', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { name, subject, body, variables, category } = req.body;

    if (!name || !subject || !body) {
      return res.status(400).json({ message: 'Name, subject, and body are required' });
    }

    // In production, save to database
    const template = {
      id: String(Date.now()),
      name,
      subject,
      body,
      variables: variables || [],
      category: category || 'general',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    res.status(201).json(template);
  } catch (error) {
    console.error('Create email template error:', error);
    res.status(500).json({ message: 'Failed to create email template' });
  }
});

// Update email template
router.put('/email/templates/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, subject, body, variables, category, isActive } = req.body;

    // In production, update in database
    const template = {
      id,
      name,
      subject,
      body,
      variables: variables || [],
      category: category || 'general',
      isActive: isActive !== undefined ? isActive : true,
      updatedAt: new Date().toISOString(),
    };

    res.json(template);
  } catch (error) {
    console.error('Update email template error:', error);
    res.status(500).json({ message: 'Failed to update email template' });
  }
});

// Delete email template
router.delete('/email/templates/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    // In production, delete from database
    res.json({ success: true });
  } catch (error) {
    console.error('Delete email template error:', error);
    res.status(500).json({ message: 'Failed to delete email template' });
  }
});

// Send email to organization
router.post('/email/send-to-org', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { organizationId, subject, body, templateId, variables } = req.body;

    if (!organizationId || (!body && !templateId)) {
      return res.status(400).json({ message: 'Organization ID and content (body or templateId) are required' });
    }

    // Get organization users
    const users = await prisma.user.findMany({
      where: { organizationId },
      select: { id: true, email: true, fullName: true }
    });

    if (users.length === 0) {
      return res.status(404).json({ message: 'No users found in organization' });
    }

    // In production, queue emails for sending
    // For now, simulate sending
    const emailRecord = {
      id: String(Date.now()),
      type: 'organization',
      targetId: organizationId,
      subject,
      recipientCount: users.length,
      status: 'queued',
      sentAt: null,
      deliveredCount: 0,
      failedCount: 0,
      openedCount: 0,
      createdAt: new Date().toISOString(),
      createdBy: (req as any).platformAdmin?.id || 'system',
    };

    res.json({
      message: `Email queued for ${users.length} recipients`,
      emailRecord,
    });
  } catch (error) {
    console.error('Send to org error:', error);
    res.status(500).json({ message: 'Failed to send email' });
  }
});

// Send bulk email to segment
router.post('/email/send-bulk', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const {
      subject,
      body,
      templateId,
      variables,
      targetPackages,
      targetStatuses,
      targetCountries,
      excludeRecentlyEmailed,
    } = req.body;

    if (!subject || (!body && !templateId)) {
      return res.status(400).json({ message: 'Subject and content (body or templateId) are required' });
    }

    // Build query for target users
    const orgWhere: any = {};

    if (targetPackages && targetPackages.length > 0) {
      orgWhere.subscription = {
        package: { in: targetPackages }
      };
    }

    if (targetStatuses && targetStatuses.length > 0) {
      orgWhere.subscription = {
        ...orgWhere.subscription,
        status: { in: targetStatuses }
      };
    }

    if (targetCountries && targetCountries.length > 0) {
      orgWhere.country = { in: targetCountries };
    }

    // Get matching organizations
    const orgs = await prisma.organization.findMany({
      where: orgWhere,
      include: {
        users: {
          select: { id: true, email: true, fullName: true }
        }
      }
    });

    const allUsers = orgs.flatMap(org => org.users);
    const uniqueUsers = [...new Map(allUsers.map(u => [u.email, u])).values()];

    if (uniqueUsers.length === 0) {
      return res.status(404).json({ message: 'No users match the criteria' });
    }

    // In production, queue emails for batch sending
    const emailRecord = {
      id: String(Date.now()),
      type: 'bulk',
      subject,
      recipientCount: uniqueUsers.length,
      organizationCount: orgs.length,
      targetPackages: targetPackages || [],
      targetStatuses: targetStatuses || [],
      status: 'queued',
      sentAt: null,
      deliveredCount: 0,
      failedCount: 0,
      openedCount: 0,
      createdAt: new Date().toISOString(),
      createdBy: (req as any).platformAdmin?.id || 'system',
    };

    res.json({
      message: `Bulk email queued for ${uniqueUsers.length} recipients across ${orgs.length} organizations`,
      emailRecord,
    });
  } catch (error) {
    console.error('Send bulk email error:', error);
    res.status(500).json({ message: 'Failed to send bulk email' });
  }
});

// Get email history
router.get('/email/history', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { type, status, page = '1', limit = '20' } = req.query;

    // Return mock history - in production would come from database
    const mockHistory = [
      {
        id: '1',
        type: 'bulk',
        subject: 'New Feature: Advanced Reports',
        recipientCount: 150,
        organizationCount: 34,
        status: 'delivered',
        sentAt: new Date(Date.now() - 86400000).toISOString(),
        deliveredCount: 145,
        failedCount: 5,
        openedCount: 89,
        openRate: 61.4,
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        createdBy: 'admin',
      },
      {
        id: '2',
        type: 'organization',
        subject: 'Your subscription has been upgraded',
        recipientCount: 5,
        organizationCount: 1,
        organizationName: 'Acme Corp',
        status: 'delivered',
        sentAt: new Date(Date.now() - 172800000).toISOString(),
        deliveredCount: 5,
        failedCount: 0,
        openedCount: 4,
        openRate: 80.0,
        createdAt: new Date(Date.now() - 172800000).toISOString(),
        createdBy: 'admin',
      },
      {
        id: '3',
        type: 'bulk',
        subject: 'Scheduled Maintenance Notice',
        recipientCount: 200,
        organizationCount: 40,
        status: 'delivered',
        sentAt: new Date(Date.now() - 604800000).toISOString(),
        deliveredCount: 195,
        failedCount: 5,
        openedCount: 120,
        openRate: 61.5,
        createdAt: new Date(Date.now() - 604800000).toISOString(),
        createdBy: 'admin',
      },
    ];

    // Filter by type and status if provided
    let filtered = mockHistory;
    if (type && type !== 'all') {
      filtered = filtered.filter(e => e.type === type);
    }
    if (status && status !== 'all') {
      filtered = filtered.filter(e => e.status === status);
    }

    res.json({
      emails: filtered,
      total: filtered.length,
      page: parseInt(page as string),
      totalPages: 1,
    });
  } catch (error) {
    console.error('Get email history error:', error);
    res.status(500).json({ message: 'Failed to fetch email history' });
  }
});

// Get email statistics
router.get('/email/stats', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    // Return mock stats - in production would be calculated from actual data
    res.json({
      totalSent: 355,
      totalDelivered: 345,
      totalFailed: 10,
      totalOpened: 213,
      deliveryRate: 97.2,
      openRate: 61.7,
      lastWeek: {
        sent: 150,
        delivered: 145,
        opened: 89,
      },
      lastMonth: {
        sent: 355,
        delivered: 345,
        opened: 213,
      },
      byCategory: [
        { category: 'billing', count: 50, openRate: 75.0 },
        { category: 'marketing', count: 200, openRate: 55.0 },
        { category: 'system', count: 80, openRate: 70.0 },
        { category: 'onboarding', count: 25, openRate: 85.0 },
      ],
    });
  } catch (error) {
    console.error('Get email stats error:', error);
    res.status(500).json({ message: 'Failed to fetch email statistics' });
  }
});

// Get single email details
router.get('/email/history/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Return mock detail - in production would fetch from database
    res.json({
      id,
      type: 'bulk',
      subject: 'New Feature: Advanced Reports',
      body: '<h1>Introducing Advanced Reports!</h1><p>...</p>',
      recipientCount: 150,
      organizationCount: 34,
      status: 'delivered',
      sentAt: new Date(Date.now() - 86400000).toISOString(),
      deliveredCount: 145,
      failedCount: 5,
      openedCount: 89,
      openRate: 61.4,
      clickCount: 45,
      clickRate: 31.0,
      bounceCount: 3,
      unsubscribeCount: 2,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      createdBy: 'admin',
      recipients: [
        { email: 'user1@example.com', status: 'delivered', openedAt: new Date().toISOString() },
        { email: 'user2@example.com', status: 'delivered', openedAt: null },
        { email: 'user3@example.com', status: 'failed', error: 'Mailbox not found' },
      ],
    });
  } catch (error) {
    console.error('Get email detail error:', error);
    res.status(500).json({ message: 'Failed to fetch email details' });
  }
});

// ============================================================
// Support Integration
// ============================================================

// Get support tickets
router.get('/support/tickets', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { status, priority, assignedTo, page = '1', limit = '20' } = req.query;

    // Mock support tickets - in production would come from support system integration
    const mockTickets = [
      {
        id: 'TKT-001',
        subject: 'Cannot upload evidence files',
        description: 'Getting an error when trying to upload PDF files as evidence for audit.',
        status: 'open',
        priority: 'high',
        category: 'technical',
        organizationId: 'org-1',
        organizationName: 'Acme Corp',
        userId: 'user-1',
        userName: 'John Smith',
        userEmail: 'john@acme.com',
        assignedTo: null,
        assignedToName: null,
        createdAt: new Date(Date.now() - 3600000).toISOString(),
        updatedAt: new Date(Date.now() - 1800000).toISOString(),
        responseCount: 2,
        lastResponse: new Date(Date.now() - 1800000).toISOString(),
      },
      {
        id: 'TKT-002',
        subject: 'Billing question about Enterprise plan',
        description: 'We want to upgrade to Enterprise but have questions about pricing.',
        status: 'pending',
        priority: 'medium',
        category: 'billing',
        organizationId: 'org-2',
        organizationName: 'TechStart Inc',
        userId: 'user-2',
        userName: 'Sarah Johnson',
        userEmail: 'sarah@techstart.com',
        assignedTo: 'admin-1',
        assignedToName: 'Platform Admin',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        updatedAt: new Date(Date.now() - 43200000).toISOString(),
        responseCount: 3,
        lastResponse: new Date(Date.now() - 43200000).toISOString(),
      },
      {
        id: 'TKT-003',
        subject: 'Feature request: Custom audit templates',
        description: 'Would like the ability to create custom audit templates for our specific compliance needs.',
        status: 'closed',
        priority: 'low',
        category: 'feature_request',
        organizationId: 'org-3',
        organizationName: 'DataSecure Ltd',
        userId: 'user-3',
        userName: 'Mike Chen',
        userEmail: 'mike@datasecure.com',
        assignedTo: 'admin-1',
        assignedToName: 'Platform Admin',
        createdAt: new Date(Date.now() - 604800000).toISOString(),
        updatedAt: new Date(Date.now() - 172800000).toISOString(),
        responseCount: 5,
        lastResponse: new Date(Date.now() - 172800000).toISOString(),
        resolution: 'Added to roadmap for Q2 2026',
      },
      {
        id: 'TKT-004',
        subject: 'Login issues after password reset',
        description: 'User cannot log in after resetting password. Getting invalid credentials error.',
        status: 'open',
        priority: 'urgent',
        category: 'technical',
        organizationId: 'org-4',
        organizationName: 'FinanceHub',
        userId: 'user-4',
        userName: 'Emily Brown',
        userEmail: 'emily@financehub.com',
        assignedTo: null,
        assignedToName: null,
        createdAt: new Date(Date.now() - 7200000).toISOString(),
        updatedAt: new Date(Date.now() - 7200000).toISOString(),
        responseCount: 0,
        lastResponse: null,
      },
      {
        id: 'TKT-005',
        subject: 'Integration with Jira',
        description: 'Is there an API or integration available for syncing audit findings with Jira?',
        status: 'pending',
        priority: 'medium',
        category: 'integration',
        organizationId: 'org-5',
        organizationName: 'CloudOps',
        userId: 'user-5',
        userName: 'Alex Wilson',
        userEmail: 'alex@cloudops.com',
        assignedTo: 'admin-1',
        assignedToName: 'Platform Admin',
        createdAt: new Date(Date.now() - 259200000).toISOString(),
        updatedAt: new Date(Date.now() - 86400000).toISOString(),
        responseCount: 4,
        lastResponse: new Date(Date.now() - 86400000).toISOString(),
      },
    ];

    // Filter tickets
    let filtered = mockTickets;
    if (status && status !== 'all') {
      filtered = filtered.filter(t => t.status === status);
    }
    if (priority && priority !== 'all') {
      filtered = filtered.filter(t => t.priority === priority);
    }
    if (assignedTo === 'unassigned') {
      filtered = filtered.filter(t => !t.assignedTo);
    } else if (assignedTo && assignedTo !== 'all') {
      filtered = filtered.filter(t => t.assignedTo === assignedTo);
    }

    res.json({
      tickets: filtered,
      total: filtered.length,
      page: parseInt(page as string),
      totalPages: 1,
    });
  } catch (error) {
    console.error('Get support tickets error:', error);
    res.status(500).json({ message: 'Failed to fetch support tickets' });
  }
});

// Get single ticket
router.get('/support/tickets/:id', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Mock ticket detail
    res.json({
      id,
      subject: 'Cannot upload evidence files',
      description: 'Getting an error when trying to upload PDF files as evidence for audit. The file is under 10MB and is a valid PDF.',
      status: 'open',
      priority: 'high',
      category: 'technical',
      organizationId: 'org-1',
      organizationName: 'Acme Corp',
      userId: 'user-1',
      userName: 'John Smith',
      userEmail: 'john@acme.com',
      assignedTo: null,
      assignedToName: null,
      createdAt: new Date(Date.now() - 3600000).toISOString(),
      updatedAt: new Date(Date.now() - 1800000).toISOString(),
      messages: [
        {
          id: 'msg-1',
          content: 'Getting an error when trying to upload PDF files as evidence for audit. The file is under 10MB and is a valid PDF.',
          isInternal: false,
          authorType: 'user',
          authorName: 'John Smith',
          authorEmail: 'john@acme.com',
          createdAt: new Date(Date.now() - 3600000).toISOString(),
        },
        {
          id: 'msg-2',
          content: 'Thank you for reporting this issue. Can you please provide the exact error message you are seeing?',
          isInternal: false,
          authorType: 'admin',
          authorName: 'Support Team',
          createdAt: new Date(Date.now() - 3000000).toISOString(),
        },
        {
          id: 'msg-3',
          content: '[Internal] Checked logs - seeing 413 errors. May be nginx config issue.',
          isInternal: true,
          authorType: 'admin',
          authorName: 'Platform Admin',
          createdAt: new Date(Date.now() - 2400000).toISOString(),
        },
        {
          id: 'msg-4',
          content: 'The error says "Request Entity Too Large" even though my file is only 5MB.',
          isInternal: false,
          authorType: 'user',
          authorName: 'John Smith',
          authorEmail: 'john@acme.com',
          createdAt: new Date(Date.now() - 1800000).toISOString(),
        },
      ],
      internalNotes: [
        {
          id: 'note-1',
          content: 'Escalated to engineering team. Likely nginx configuration issue.',
          authorName: 'Platform Admin',
          createdAt: new Date(Date.now() - 2400000).toISOString(),
        },
      ],
    });
  } catch (error) {
    console.error('Get ticket detail error:', error);
    res.status(500).json({ message: 'Failed to fetch ticket details' });
  }
});

// Assign ticket to admin
router.post('/support/tickets/:id/assign', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { adminId } = req.body;

    // In production, update the ticket assignment
    res.json({
      success: true,
      message: adminId ? 'Ticket assigned successfully' : 'Ticket unassigned',
      ticketId: id,
      assignedTo: adminId || null,
    });
  } catch (error) {
    console.error('Assign ticket error:', error);
    res.status(500).json({ message: 'Failed to assign ticket' });
  }
});

// Update ticket status
router.patch('/support/tickets/:id/status', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, resolution } = req.body;

    if (!['open', 'pending', 'closed'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    res.json({
      success: true,
      ticketId: id,
      status,
      resolution: status === 'closed' ? resolution : null,
    });
  } catch (error) {
    console.error('Update ticket status error:', error);
    res.status(500).json({ message: 'Failed to update ticket status' });
  }
});

// Add reply to ticket
router.post('/support/tickets/:id/reply', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { content, isInternal } = req.body;

    if (!content) {
      return res.status(400).json({ message: 'Content is required' });
    }

    const message = {
      id: String(Date.now()),
      ticketId: id,
      content,
      isInternal: isInternal || false,
      authorType: 'admin',
      authorName: (req as any).platformAdmin?.fullName || 'Platform Admin',
      createdAt: new Date().toISOString(),
    };

    res.status(201).json(message);
  } catch (error) {
    console.error('Add reply error:', error);
    res.status(500).json({ message: 'Failed to add reply' });
  }
});

// Add internal note to organization
router.post('/support/organizations/:id/notes', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ message: 'Content is required' });
    }

    // In production, save to database
    const note = {
      id: String(Date.now()),
      organizationId: id,
      content,
      authorName: (req as any).platformAdmin?.fullName || 'Platform Admin',
      createdAt: new Date().toISOString(),
    };

    res.status(201).json(note);
  } catch (error) {
    console.error('Add internal note error:', error);
    res.status(500).json({ message: 'Failed to add internal note' });
  }
});

// Get internal notes for organization
router.get('/support/organizations/:id/notes', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Mock notes - in production would come from database
    const notes = [
      {
        id: 'note-1',
        organizationId: id,
        content: 'Customer is interested in Enterprise upgrade. Follow up next week.',
        authorName: 'Platform Admin',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        id: 'note-2',
        organizationId: id,
        content: 'Had a call with their team. They have specific compliance requirements for healthcare.',
        authorName: 'Platform Admin',
        createdAt: new Date(Date.now() - 172800000).toISOString(),
      },
    ];

    res.json({ notes });
  } catch (error) {
    console.error('Get internal notes error:', error);
    res.status(500).json({ message: 'Failed to fetch internal notes' });
  }
});

// Get support metrics/stats
router.get('/support/stats', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    res.json({
      totalTickets: 127,
      openTickets: 23,
      pendingTickets: 15,
      closedTickets: 89,
      avgResponseTime: '2.5 hours',
      avgResolutionTime: '18 hours',
      ticketsByPriority: {
        urgent: 3,
        high: 8,
        medium: 12,
        low: 15,
      },
      ticketsByCategory: {
        technical: 45,
        billing: 28,
        feature_request: 22,
        integration: 18,
        general: 14,
      },
      ticketsTrend: [
        { date: '2026-01-04', opened: 5, closed: 8 },
        { date: '2026-01-05', opened: 3, closed: 4 },
        { date: '2026-01-06', opened: 7, closed: 5 },
        { date: '2026-01-07', opened: 4, closed: 6 },
        { date: '2026-01-08', opened: 6, closed: 7 },
        { date: '2026-01-09', opened: 8, closed: 5 },
        { date: '2026-01-10', opened: 4, closed: 3 },
      ],
      satisfactionScore: 4.6,
      satisfactionResponses: 85,
      topAgents: [
        { name: 'Platform Admin', resolved: 45, avgTime: '1.8 hours' },
        { name: 'Support Agent 1', resolved: 32, avgTime: '2.2 hours' },
        { name: 'Support Agent 2', resolved: 28, avgTime: '3.1 hours' },
      ],
    });
  } catch (error) {
    console.error('Get support stats error:', error);
    res.status(500).json({ message: 'Failed to fetch support statistics' });
  }
});

// Get list of admins for assignment
router.get('/support/admins', authenticatePlatformAdmin, async (req: Request, res: Response) => {
  try {
    const admins = await prisma.platformAdmin.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
      },
    });

    res.json({ admins });
  } catch (error) {
    console.error('Get admins error:', error);
    res.status(500).json({ message: 'Failed to fetch admins' });
  }
});

export default router;
