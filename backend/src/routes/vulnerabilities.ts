import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken, authorize } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// All routes require authentication
router.use(authenticateToken);

// Default SLA configurations by severity (in days)
const DEFAULT_SLAS = {
  critical: 7,
  high: 30,
  medium: 90,
  low: 180,
  informational: 365
};

// Helper to calculate SLA deadline
function calculateSlaDeadline(severity: string, detectedAt: Date): Date {
  const days = DEFAULT_SLAS[severity as keyof typeof DEFAULT_SLAS] || 90;
  const deadline = new Date(detectedAt);
  deadline.setDate(deadline.getDate() + days);
  return deadline;
}

// Helper to calculate SLA status
function calculateSlaStatus(deadline: Date | null): { status: string; daysRemaining: number | null } {
  if (!deadline) return { status: 'unknown', daysRemaining: null };

  const now = new Date();
  const daysRemaining = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) return { status: 'overdue', daysRemaining };
  if (daysRemaining <= 7) return { status: 'at_risk', daysRemaining };
  return { status: 'on_track', daysRemaining };
}

// GET /api/vulnerabilities/dashboard - Get vulnerability dashboard metrics
router.get('/dashboard', authorize(['org_admin', 'audit_manager', 'contributor']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;

    // Try to get cached metrics first
    let metrics = await prisma.vulnerabilityDashboardMetrics.findUnique({
      where: { organizationId }
    });

    if (!metrics) {
      // Calculate metrics
      const [
        totalVulnerabilities,
        openVulnerabilities,
        criticalOpen,
        highOpen,
        mediumOpen,
        lowOpen,
        remediatedLast30d,
        newLast30d,
        overdueSla,
        atRiskSla,
        riskAcceptedCount
      ] = await Promise.all([
        prisma.vulnerability.count({ where: { organizationId } }),
        prisma.vulnerability.count({ where: { organizationId, status: 'open' } }),
        prisma.vulnerability.count({ where: { organizationId, status: 'open', severity: 'critical' } }),
        prisma.vulnerability.count({ where: { organizationId, status: 'open', severity: 'high' } }),
        prisma.vulnerability.count({ where: { organizationId, status: 'open', severity: 'medium' } }),
        prisma.vulnerability.count({ where: { organizationId, status: 'open', severity: 'low' } }),
        prisma.vulnerability.count({
          where: {
            organizationId,
            status: 'remediated',
            remediatedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
          }
        }),
        prisma.vulnerability.count({
          where: {
            organizationId,
            createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
          }
        }),
        prisma.vulnerability.count({ where: { organizationId, slaStatus: 'overdue' } }),
        prisma.vulnerability.count({ where: { organizationId, slaStatus: 'at_risk' } }),
        prisma.vulnerability.count({ where: { organizationId, status: 'risk_accepted' } })
      ]);

      const vulnsBySeverity = await prisma.vulnerability.groupBy({
        by: ['severity'],
        where: { organizationId },
        _count: true
      });

      const vulnsBySource = await prisma.vulnerability.groupBy({
        by: ['source'],
        where: { organizationId },
        _count: true
      });

      metrics = await prisma.vulnerabilityDashboardMetrics.create({
        data: {
          organizationId,
          totalVulnerabilities,
          openVulnerabilities,
          criticalOpen,
          highOpen,
          mediumOpen,
          lowOpen,
          remediatedLast30d,
          newLast30d,
          overdueSla,
          atRiskSla,
          riskAcceptedCount,
          vulnsBySeverity: Object.fromEntries(vulnsBySeverity.map(v => [v.severity, v._count])),
          vulnsBySource: Object.fromEntries(vulnsBySource.map(v => [v.source, v._count]))
        }
      });
    }

    // Get recent vulnerabilities
    const recentVulnerabilities = await prisma.vulnerability.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        cveId: true,
        title: true,
        severity: true,
        status: true,
        slaStatus: true,
        slaDaysRemaining: true,
        affectedAsset: true,
        detectedAt: true
      }
    });

    // Get SLA breaches
    const slaBreaches = await prisma.vulnerability.findMany({
      where: {
        organizationId,
        status: 'open',
        slaStatus: { in: ['overdue', 'at_risk'] }
      },
      orderBy: { slaDeadline: 'asc' },
      take: 10,
      select: {
        id: true,
        cveId: true,
        title: true,
        severity: true,
        slaDeadline: true,
        slaDaysRemaining: true,
        slaStatus: true
      }
    });

    res.json({
      data: {
        metrics,
        recentVulnerabilities,
        slaBreaches
      }
    });
  } catch (error) {
    console.error('Error fetching vulnerability dashboard:', error);
    res.status(500).json({ error: 'Failed to fetch vulnerability dashboard' });
  }
});

// POST /api/vulnerabilities/dashboard/refresh - Refresh dashboard metrics
router.post('/dashboard/refresh', authorize(['org_admin', 'audit_manager']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;

    // Calculate fresh metrics
    const [
      totalVulnerabilities,
      openVulnerabilities,
      criticalOpen,
      highOpen,
      mediumOpen,
      lowOpen,
      remediatedLast30d,
      newLast30d,
      overdueSla,
      atRiskSla,
      riskAcceptedCount
    ] = await Promise.all([
      prisma.vulnerability.count({ where: { organizationId } }),
      prisma.vulnerability.count({ where: { organizationId, status: 'open' } }),
      prisma.vulnerability.count({ where: { organizationId, status: 'open', severity: 'critical' } }),
      prisma.vulnerability.count({ where: { organizationId, status: 'open', severity: 'high' } }),
      prisma.vulnerability.count({ where: { organizationId, status: 'open', severity: 'medium' } }),
      prisma.vulnerability.count({ where: { organizationId, status: 'open', severity: 'low' } }),
      prisma.vulnerability.count({
        where: {
          organizationId,
          status: 'remediated',
          remediatedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      }),
      prisma.vulnerability.count({
        where: {
          organizationId,
          createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      }),
      prisma.vulnerability.count({ where: { organizationId, slaStatus: 'overdue' } }),
      prisma.vulnerability.count({ where: { organizationId, slaStatus: 'at_risk' } }),
      prisma.vulnerability.count({ where: { organizationId, status: 'risk_accepted' } })
    ]);

    const vulnsBySeverity = await prisma.vulnerability.groupBy({
      by: ['severity'],
      where: { organizationId },
      _count: true
    });

    const vulnsBySource = await prisma.vulnerability.groupBy({
      by: ['source'],
      where: { organizationId },
      _count: true
    });

    const metrics = await prisma.vulnerabilityDashboardMetrics.upsert({
      where: { organizationId },
      update: {
        totalVulnerabilities,
        openVulnerabilities,
        criticalOpen,
        highOpen,
        mediumOpen,
        lowOpen,
        remediatedLast30d,
        newLast30d,
        overdueSla,
        atRiskSla,
        riskAcceptedCount,
        vulnsBySeverity: Object.fromEntries(vulnsBySeverity.map(v => [v.severity, v._count])),
        vulnsBySource: Object.fromEntries(vulnsBySource.map(v => [v.source, v._count])),
        lastUpdatedAt: new Date()
      },
      create: {
        organizationId,
        totalVulnerabilities,
        openVulnerabilities,
        criticalOpen,
        highOpen,
        mediumOpen,
        lowOpen,
        remediatedLast30d,
        newLast30d,
        overdueSla,
        atRiskSla,
        riskAcceptedCount,
        vulnsBySeverity: Object.fromEntries(vulnsBySeverity.map(v => [v.severity, v._count])),
        vulnsBySource: Object.fromEntries(vulnsBySource.map(v => [v.source, v._count]))
      }
    });

    res.json({ data: metrics });
  } catch (error) {
    console.error('Error refreshing vulnerability dashboard:', error);
    res.status(500).json({ error: 'Failed to refresh vulnerability dashboard' });
  }
});

// ============================================================
// Vulnerabilities CRUD
// ============================================================

// GET /api/vulnerabilities - List all vulnerabilities
router.get('/', authorize(['org_admin', 'audit_manager', 'contributor', 'viewer']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const { status, severity, source, slaStatus, search } = req.query;

    const where: any = { organizationId };

    if (status && status !== 'all') where.status = status;
    if (severity && severity !== 'all') where.severity = severity;
    if (source && source !== 'all') where.source = source;
    if (slaStatus && slaStatus !== 'all') where.slaStatus = slaStatus;
    if (search) {
      where.OR = [
        { title: { contains: search as string, mode: 'insensitive' } },
        { cveId: { contains: search as string, mode: 'insensitive' } },
        { affectedAsset: { contains: search as string, mode: 'insensitive' } }
      ];
    }

    const vulnerabilities = await prisma.vulnerability.findMany({
      where,
      orderBy: [{ severity: 'asc' }, { createdAt: 'desc' }],
      include: {
        assignedTo: { select: { id: true, fullName: true, email: true } }
      }
    });

    res.json({ data: vulnerabilities });
  } catch (error) {
    console.error('Error fetching vulnerabilities:', error);
    res.status(500).json({ error: 'Failed to fetch vulnerabilities' });
  }
});

// GET /api/vulnerabilities/:id - Get a specific vulnerability
router.get('/:id', authorize(['org_admin', 'audit_manager', 'contributor', 'viewer']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const { id } = req.params;

    const vulnerability = await prisma.vulnerability.findFirst({
      where: { id, organizationId },
      include: {
        assignedTo: { select: { id: true, fullName: true, email: true } },
        activities: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { performedBy: { select: { id: true, fullName: true } } }
        },
        remediations: {
          orderBy: { createdAt: 'desc' },
          include: {
            assignedTo: { select: { id: true, fullName: true } },
            verifiedBy: { select: { id: true, fullName: true } }
          }
        },
        riskAcceptances: {
          orderBy: { createdAt: 'desc' },
          include: {
            acceptedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } }
          }
        }
      }
    });

    if (!vulnerability) {
      return res.status(404).json({ error: 'Vulnerability not found' });
    }

    res.json({ data: vulnerability });
  } catch (error) {
    console.error('Error fetching vulnerability:', error);
    res.status(500).json({ error: 'Failed to fetch vulnerability' });
  }
});

// POST /api/vulnerabilities - Create a vulnerability
router.post('/', authorize(['org_admin', 'audit_manager']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const userId = (req as any).user.id;
    const {
      cveId,
      title,
      description,
      severity,
      cvssScore,
      cvssVector,
      source,
      affectedAsset,
      affectedComponent,
      affectedVersion,
      fixedVersion,
      exploitAvailable,
      exploitedInWild,
      patchAvailable,
      assignedToId
    } = req.body;

    const detectedAt = new Date();
    const slaDeadline = calculateSlaDeadline(severity, detectedAt);
    const { status: slaStatus, daysRemaining } = calculateSlaStatus(slaDeadline);

    const vulnerability = await prisma.vulnerability.create({
      data: {
        organizationId,
        cveId,
        title,
        description,
        severity,
        cvssScore,
        cvssVector,
        source: source || 'manual',
        affectedAsset,
        affectedComponent,
        affectedVersion,
        fixedVersion,
        exploitAvailable: exploitAvailable || false,
        exploitedInWild: exploitedInWild || false,
        patchAvailable: patchAvailable || false,
        slaDeadline,
        slaDaysRemaining: daysRemaining,
        slaStatus,
        assignedToId,
        detectedAt
      }
    });

    // Log activity
    await prisma.vulnerabilityActivity.create({
      data: {
        vulnerabilityId: vulnerability.id,
        activityType: 'created',
        description: 'Vulnerability created',
        newStatus: 'open',
        performedById: userId
      }
    });

    res.status(201).json({ data: vulnerability });
  } catch (error) {
    console.error('Error creating vulnerability:', error);
    res.status(500).json({ error: 'Failed to create vulnerability' });
  }
});

// PUT /api/vulnerabilities/:id - Update a vulnerability
router.put('/:id', authorize(['org_admin', 'audit_manager']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const userId = (req as any).user.id;
    const { id } = req.params;

    const existing = await prisma.vulnerability.findFirst({
      where: { id, organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Vulnerability not found' });
    }

    const { status, ...updateData } = req.body;
    const previousStatus = existing.status;

    // If status changes to remediated, set remediatedAt
    if (status && status !== previousStatus) {
      if (status === 'remediated') {
        updateData.remediatedAt = new Date();
      }
      updateData.status = status;
    }

    const vulnerability = await prisma.vulnerability.update({
      where: { id },
      data: updateData
    });

    // Log status change
    if (status && status !== previousStatus) {
      await prisma.vulnerabilityActivity.create({
        data: {
          vulnerabilityId: id,
          activityType: 'status_change',
          description: `Status changed from ${previousStatus} to ${status}`,
          previousStatus,
          newStatus: status,
          performedById: userId
        }
      });
    }

    res.json({ data: vulnerability });
  } catch (error) {
    console.error('Error updating vulnerability:', error);
    res.status(500).json({ error: 'Failed to update vulnerability' });
  }
});

// ============================================================
// Remediation Workflows
// ============================================================

// POST /api/vulnerabilities/:id/remediations - Create remediation record
router.post('/:id/remediations', authorize(['org_admin', 'audit_manager', 'contributor']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const userId = (req as any).user.id;
    const { id } = req.params;

    const vulnerability = await prisma.vulnerability.findFirst({
      where: { id, organizationId }
    });

    if (!vulnerability) {
      return res.status(404).json({ error: 'Vulnerability not found' });
    }

    const { remediationType, description, steps, estimatedEffort, assignedToId, notes } = req.body;

    const remediation = await prisma.vulnerabilityRemediation.create({
      data: {
        vulnerabilityId: id,
        remediationType,
        description,
        steps: steps || [],
        estimatedEffort,
        assignedToId,
        notes
      }
    });

    // Update vulnerability status to in_progress if still open
    if (vulnerability.status === 'open') {
      await prisma.vulnerability.update({
        where: { id },
        data: { status: 'in_progress' }
      });

      await prisma.vulnerabilityActivity.create({
        data: {
          vulnerabilityId: id,
          activityType: 'remediation_started',
          description: 'Remediation work started',
          previousStatus: 'open',
          newStatus: 'in_progress',
          performedById: userId
        }
      });
    }

    res.status(201).json({ data: remediation });
  } catch (error) {
    console.error('Error creating remediation:', error);
    res.status(500).json({ error: 'Failed to create remediation' });
  }
});

// PUT /api/vulnerabilities/:id/remediations/:remediationId - Update remediation
router.put('/:id/remediations/:remediationId', authorize(['org_admin', 'audit_manager', 'contributor']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const userId = (req as any).user.id;
    const { id, remediationId } = req.params;

    const vulnerability = await prisma.vulnerability.findFirst({
      where: { id, organizationId }
    });

    if (!vulnerability) {
      return res.status(404).json({ error: 'Vulnerability not found' });
    }

    const { status, ...updateData } = req.body;

    // Handle status changes
    if (status === 'in_progress' && !updateData.startedAt) {
      updateData.startedAt = new Date();
    }
    if (status === 'completed' && !updateData.completedAt) {
      updateData.completedAt = new Date();
    }
    if (status === 'verified') {
      updateData.verifiedAt = new Date();
      updateData.verifiedById = userId;

      // Mark vulnerability as remediated
      await prisma.vulnerability.update({
        where: { id },
        data: { status: 'remediated', remediatedAt: new Date() }
      });

      await prisma.vulnerabilityActivity.create({
        data: {
          vulnerabilityId: id,
          activityType: 'remediation_verified',
          description: 'Remediation verified and vulnerability marked as remediated',
          previousStatus: vulnerability.status,
          newStatus: 'remediated',
          performedById: userId
        }
      });
    }

    const remediation = await prisma.vulnerabilityRemediation.update({
      where: { id: remediationId },
      data: { ...updateData, status }
    });

    res.json({ data: remediation });
  } catch (error) {
    console.error('Error updating remediation:', error);
    res.status(500).json({ error: 'Failed to update remediation' });
  }
});

// ============================================================
// Risk Acceptance Workflow
// ============================================================

// POST /api/vulnerabilities/:id/risk-acceptance - Request risk acceptance
router.post('/:id/risk-acceptance', authorize(['org_admin', 'audit_manager']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const userId = (req as any).user.id;
    const { id } = req.params;

    const vulnerability = await prisma.vulnerability.findFirst({
      where: { id, organizationId }
    });

    if (!vulnerability) {
      return res.status(404).json({ error: 'Vulnerability not found' });
    }

    const { justification, mitigatingControls, businessImpact, expiresAt } = req.body;

    const riskAcceptance = await prisma.vulnerabilityRiskAcceptance.create({
      data: {
        vulnerabilityId: id,
        justification,
        mitigatingControls,
        businessImpact,
        acceptedById: userId,
        expiresAt: new Date(expiresAt),
        status: 'pending'
      }
    });

    await prisma.vulnerabilityActivity.create({
      data: {
        vulnerabilityId: id,
        activityType: 'risk_acceptance_requested',
        description: 'Risk acceptance requested',
        performedById: userId
      }
    });

    res.status(201).json({ data: riskAcceptance });
  } catch (error) {
    console.error('Error creating risk acceptance:', error);
    res.status(500).json({ error: 'Failed to create risk acceptance' });
  }
});

// PUT /api/vulnerabilities/:id/risk-acceptance/:acceptanceId/approve - Approve/Reject risk acceptance
router.put('/:id/risk-acceptance/:acceptanceId/approve', authorize(['org_admin']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const userId = (req as any).user.id;
    const { id, acceptanceId } = req.params;
    const { approved, rejectionReason } = req.body;

    const vulnerability = await prisma.vulnerability.findFirst({
      where: { id, organizationId }
    });

    if (!vulnerability) {
      return res.status(404).json({ error: 'Vulnerability not found' });
    }

    const riskAcceptance = await prisma.vulnerabilityRiskAcceptance.update({
      where: { id: acceptanceId },
      data: {
        status: approved ? 'approved' : 'rejected',
        approvedById: userId,
        approvedAt: new Date(),
        rejectionReason: approved ? null : rejectionReason
      }
    });

    if (approved) {
      await prisma.vulnerability.update({
        where: { id },
        data: { status: 'risk_accepted' }
      });

      await prisma.vulnerabilityActivity.create({
        data: {
          vulnerabilityId: id,
          activityType: 'risk_acceptance_approved',
          description: 'Risk acceptance approved',
          previousStatus: vulnerability.status,
          newStatus: 'risk_accepted',
          performedById: userId
        }
      });
    } else {
      await prisma.vulnerabilityActivity.create({
        data: {
          vulnerabilityId: id,
          activityType: 'risk_acceptance_rejected',
          description: `Risk acceptance rejected: ${rejectionReason}`,
          performedById: userId
        }
      });
    }

    res.json({ data: riskAcceptance });
  } catch (error) {
    console.error('Error processing risk acceptance:', error);
    res.status(500).json({ error: 'Failed to process risk acceptance' });
  }
});

// ============================================================
// Scanner Integration
// ============================================================

// GET /api/vulnerabilities/scanners - List configured scanners
router.get('/scanners', authorize(['org_admin', 'audit_manager']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;

    const scanners = await prisma.vulnerabilityScanner.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ data: scanners });
  } catch (error) {
    console.error('Error fetching scanners:', error);
    res.status(500).json({ error: 'Failed to fetch scanners' });
  }
});

// POST /api/vulnerabilities/scanners - Add a scanner configuration
router.post('/scanners', authorize(['org_admin']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const { name, type, connectionConfig, syncFrequency } = req.body;

    const scanner = await prisma.vulnerabilityScanner.create({
      data: {
        organizationId,
        name,
        type,
        connectionConfig: connectionConfig || {},
        syncFrequency
      }
    });

    res.status(201).json({ data: scanner });
  } catch (error) {
    console.error('Error creating scanner:', error);
    res.status(500).json({ error: 'Failed to create scanner' });
  }
});

// POST /api/vulnerabilities/scanners/:scannerId/import - Import vulnerabilities from scanner
router.post('/scanners/:scannerId/import', authorize(['org_admin', 'audit_manager']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const userId = (req as any).user.id;
    const { scannerId } = req.params;
    const { vulnerabilities } = req.body;

    const scanner = await prisma.vulnerabilityScanner.findFirst({
      where: { id: scannerId, organizationId }
    });

    if (!scanner) {
      return res.status(404).json({ error: 'Scanner not found' });
    }

    const imported = [];
    const scanId = `scan-${Date.now()}`;

    for (const vuln of vulnerabilities) {
      const detectedAt = new Date(vuln.detectedAt || Date.now());
      const slaDeadline = calculateSlaDeadline(vuln.severity, detectedAt);
      const { status: slaStatus, daysRemaining } = calculateSlaStatus(slaDeadline);

      // Check if vulnerability already exists
      const existing = await prisma.vulnerability.findFirst({
        where: {
          organizationId,
          cveId: vuln.cveId,
          affectedAsset: vuln.affectedAsset
        }
      });

      if (existing) {
        // Update existing vulnerability
        await prisma.vulnerability.update({
          where: { id: existing.id },
          data: {
            cvssScore: vuln.cvssScore,
            cvssVector: vuln.cvssVector,
            exploitAvailable: vuln.exploitAvailable,
            exploitedInWild: vuln.exploitedInWild,
            patchAvailable: vuln.patchAvailable,
            updatedAt: new Date()
          }
        });

        await prisma.vulnerabilityScanResult.create({
          data: {
            scannerId,
            vulnerabilityId: existing.id,
            scanId,
            rawData: vuln
          }
        });
      } else {
        // Create new vulnerability
        const newVuln = await prisma.vulnerability.create({
          data: {
            organizationId,
            cveId: vuln.cveId,
            title: vuln.title,
            description: vuln.description,
            severity: vuln.severity,
            cvssScore: vuln.cvssScore,
            cvssVector: vuln.cvssVector,
            source: scanner.type,
            sourceId: vuln.sourceId,
            affectedAsset: vuln.affectedAsset,
            affectedComponent: vuln.affectedComponent,
            affectedVersion: vuln.affectedVersion,
            fixedVersion: vuln.fixedVersion,
            exploitAvailable: vuln.exploitAvailable || false,
            exploitedInWild: vuln.exploitedInWild || false,
            patchAvailable: vuln.patchAvailable || false,
            slaDeadline,
            slaDaysRemaining: daysRemaining,
            slaStatus,
            detectedAt
          }
        });

        await prisma.vulnerabilityScanResult.create({
          data: {
            scannerId,
            vulnerabilityId: newVuln.id,
            scanId,
            rawData: vuln
          }
        });

        await prisma.vulnerabilityActivity.create({
          data: {
            vulnerabilityId: newVuln.id,
            activityType: 'imported',
            description: `Imported from ${scanner.name}`,
            newStatus: 'open',
            performedById: userId
          }
        });

        imported.push(newVuln);
      }
    }

    // Update scanner last sync time
    await prisma.vulnerabilityScanner.update({
      where: { id: scannerId },
      data: { lastSyncAt: new Date() }
    });

    res.json({ data: { imported: imported.length, scanId } });
  } catch (error) {
    console.error('Error importing vulnerabilities:', error);
    res.status(500).json({ error: 'Failed to import vulnerabilities' });
  }
});

// ============================================================
// SLA Configuration
// ============================================================

// GET /api/vulnerabilities/sla-config - Get SLA configurations
router.get('/sla-config', authorize(['org_admin', 'audit_manager']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;

    const configs = await prisma.vulnerabilitySlaConfig.findMany({
      where: { organizationId },
      orderBy: { severity: 'asc' }
    });

    // Return defaults if no custom config
    if (configs.length === 0) {
      const defaults = Object.entries(DEFAULT_SLAS).map(([severity, days]) => ({
        severity,
        remediationDays: days,
        escalationDays: Math.floor(days * 0.75),
        notifyOnBreach: true
      }));
      return res.json({ data: defaults, isDefault: true });
    }

    res.json({ data: configs, isDefault: false });
  } catch (error) {
    console.error('Error fetching SLA config:', error);
    res.status(500).json({ error: 'Failed to fetch SLA config' });
  }
});

// PUT /api/vulnerabilities/sla-config - Update SLA configurations
router.put('/sla-config', authorize(['org_admin']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const { configs } = req.body;

    for (const config of configs) {
      await prisma.vulnerabilitySlaConfig.upsert({
        where: {
          organizationId_severity: {
            organizationId,
            severity: config.severity
          }
        },
        update: {
          remediationDays: config.remediationDays,
          escalationDays: config.escalationDays,
          notifyOnBreach: config.notifyOnBreach
        },
        create: {
          organizationId,
          severity: config.severity,
          remediationDays: config.remediationDays,
          escalationDays: config.escalationDays,
          notifyOnBreach: config.notifyOnBreach
        }
      });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error updating SLA config:', error);
    res.status(500).json({ error: 'Failed to update SLA config' });
  }
});

// ============================================================
// Trend Analytics
// ============================================================

// GET /api/vulnerabilities/trends - Get vulnerability trends
router.get('/trends', authorize(['org_admin', 'audit_manager', 'contributor', 'viewer']), async (req: Request, res: Response) => {
  try {
    const organizationId = (req as any).user.organizationId;
    const { days = 30 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days as string));

    // Get daily counts for the period
    const dailyNew = await prisma.$queryRaw`
      SELECT DATE(created_at) as date, COUNT(*)::int as count
      FROM vulnerabilities
      WHERE organization_id = ${organizationId}
        AND created_at >= ${startDate}
      GROUP BY DATE(created_at)
      ORDER BY date
    `;

    const dailyRemediated = await prisma.$queryRaw`
      SELECT DATE(remediated_at) as date, COUNT(*)::int as count
      FROM vulnerabilities
      WHERE organization_id = ${organizationId}
        AND remediated_at >= ${startDate}
      GROUP BY DATE(remediated_at)
      ORDER BY date
    `;

    // Get severity distribution over time
    const severityTrend = await prisma.$queryRaw`
      SELECT DATE(created_at) as date, severity, COUNT(*)::int as count
      FROM vulnerabilities
      WHERE organization_id = ${organizationId}
        AND created_at >= ${startDate}
      GROUP BY DATE(created_at), severity
      ORDER BY date
    `;

    // Calculate MTTR (Mean Time To Remediate)
    const mttrResult = await prisma.$queryRaw`
      SELECT AVG(EXTRACT(EPOCH FROM (remediated_at - detected_at)) / 86400)::float as avg_days
      FROM vulnerabilities
      WHERE organization_id = ${organizationId}
        AND status = 'remediated'
        AND remediated_at >= ${startDate}
    `;

    res.json({
      data: {
        dailyNew,
        dailyRemediated,
        severityTrend,
        mttr: (mttrResult as any)[0]?.avg_days || 0
      }
    });
  } catch (error) {
    console.error('Error fetching trends:', error);
    res.status(500).json({ error: 'Failed to fetch trends' });
  }
});

export default router;
