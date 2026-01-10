import express from 'express';
import { prisma } from '../utils/prisma';
import { authenticateToken, authorize } from '../middleware/auth';

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// ISO 27001:2022 Annex A Controls (93 controls organized in 4 themes)
const ISO_27001_2022_CONTROLS = [
  // 5. Organizational controls (37 controls)
  { number: '5.1', title: 'Policies for information security', domain: 'Organizational', category: 'Governance' },
  { number: '5.2', title: 'Information security roles and responsibilities', domain: 'Organizational', category: 'Governance' },
  { number: '5.3', title: 'Segregation of duties', domain: 'Organizational', category: 'Governance' },
  { number: '5.4', title: 'Management responsibilities', domain: 'Organizational', category: 'Governance' },
  { number: '5.5', title: 'Contact with authorities', domain: 'Organizational', category: 'Governance' },
  { number: '5.6', title: 'Contact with special interest groups', domain: 'Organizational', category: 'Governance' },
  { number: '5.7', title: 'Threat intelligence', domain: 'Organizational', category: 'Threat Management' },
  { number: '5.8', title: 'Information security in project management', domain: 'Organizational', category: 'Governance' },
  { number: '5.9', title: 'Inventory of information and other associated assets', domain: 'Organizational', category: 'Asset Management' },
  { number: '5.10', title: 'Acceptable use of information and other associated assets', domain: 'Organizational', category: 'Asset Management' },
  { number: '5.11', title: 'Return of assets', domain: 'Organizational', category: 'Asset Management' },
  { number: '5.12', title: 'Classification of information', domain: 'Organizational', category: 'Information Classification' },
  { number: '5.13', title: 'Labelling of information', domain: 'Organizational', category: 'Information Classification' },
  { number: '5.14', title: 'Information transfer', domain: 'Organizational', category: 'Information Classification' },
  { number: '5.15', title: 'Access control', domain: 'Organizational', category: 'Access Control' },
  { number: '5.16', title: 'Identity management', domain: 'Organizational', category: 'Access Control' },
  { number: '5.17', title: 'Authentication information', domain: 'Organizational', category: 'Access Control' },
  { number: '5.18', title: 'Access rights', domain: 'Organizational', category: 'Access Control' },
  { number: '5.19', title: 'Information security in supplier relationships', domain: 'Organizational', category: 'Supplier Relationships' },
  { number: '5.20', title: 'Addressing information security within supplier agreements', domain: 'Organizational', category: 'Supplier Relationships' },
  { number: '5.21', title: 'Managing information security in the ICT supply chain', domain: 'Organizational', category: 'Supplier Relationships' },
  { number: '5.22', title: 'Monitoring, review and change management of supplier services', domain: 'Organizational', category: 'Supplier Relationships' },
  { number: '5.23', title: 'Information security for use of cloud services', domain: 'Organizational', category: 'Cloud Security' },
  { number: '5.24', title: 'Information security incident management planning and preparation', domain: 'Organizational', category: 'Incident Management' },
  { number: '5.25', title: 'Assessment and decision on information security events', domain: 'Organizational', category: 'Incident Management' },
  { number: '5.26', title: 'Response to information security incidents', domain: 'Organizational', category: 'Incident Management' },
  { number: '5.27', title: 'Learning from information security incidents', domain: 'Organizational', category: 'Incident Management' },
  { number: '5.28', title: 'Collection of evidence', domain: 'Organizational', category: 'Incident Management' },
  { number: '5.29', title: 'Information security during disruption', domain: 'Organizational', category: 'Business Continuity' },
  { number: '5.30', title: 'ICT readiness for business continuity', domain: 'Organizational', category: 'Business Continuity' },
  { number: '5.31', title: 'Legal, statutory, regulatory and contractual requirements', domain: 'Organizational', category: 'Compliance' },
  { number: '5.32', title: 'Intellectual property rights', domain: 'Organizational', category: 'Compliance' },
  { number: '5.33', title: 'Protection of records', domain: 'Organizational', category: 'Compliance' },
  { number: '5.34', title: 'Privacy and protection of PII', domain: 'Organizational', category: 'Compliance' },
  { number: '5.35', title: 'Independent review of information security', domain: 'Organizational', category: 'Compliance' },
  { number: '5.36', title: 'Compliance with policies, rules and standards for information security', domain: 'Organizational', category: 'Compliance' },
  { number: '5.37', title: 'Documented operating procedures', domain: 'Organizational', category: 'Operations' },

  // 6. People controls (8 controls)
  { number: '6.1', title: 'Screening', domain: 'People', category: 'Human Resources' },
  { number: '6.2', title: 'Terms and conditions of employment', domain: 'People', category: 'Human Resources' },
  { number: '6.3', title: 'Information security awareness, education and training', domain: 'People', category: 'Awareness' },
  { number: '6.4', title: 'Disciplinary process', domain: 'People', category: 'Human Resources' },
  { number: '6.5', title: 'Responsibilities after termination or change of employment', domain: 'People', category: 'Human Resources' },
  { number: '6.6', title: 'Confidentiality or non-disclosure agreements', domain: 'People', category: 'Human Resources' },
  { number: '6.7', title: 'Remote working', domain: 'People', category: 'Remote Work' },
  { number: '6.8', title: 'Information security event reporting', domain: 'People', category: 'Incident Reporting' },

  // 7. Physical controls (14 controls)
  { number: '7.1', title: 'Physical security perimeters', domain: 'Physical', category: 'Perimeter Security' },
  { number: '7.2', title: 'Physical entry', domain: 'Physical', category: 'Perimeter Security' },
  { number: '7.3', title: 'Securing offices, rooms and facilities', domain: 'Physical', category: 'Facility Security' },
  { number: '7.4', title: 'Physical security monitoring', domain: 'Physical', category: 'Monitoring' },
  { number: '7.5', title: 'Protecting against physical and environmental threats', domain: 'Physical', category: 'Environmental' },
  { number: '7.6', title: 'Working in secure areas', domain: 'Physical', category: 'Facility Security' },
  { number: '7.7', title: 'Clear desk and clear screen', domain: 'Physical', category: 'Facility Security' },
  { number: '7.8', title: 'Equipment siting and protection', domain: 'Physical', category: 'Equipment' },
  { number: '7.9', title: 'Security of assets off-premises', domain: 'Physical', category: 'Equipment' },
  { number: '7.10', title: 'Storage media', domain: 'Physical', category: 'Media' },
  { number: '7.11', title: 'Supporting utilities', domain: 'Physical', category: 'Infrastructure' },
  { number: '7.12', title: 'Cabling security', domain: 'Physical', category: 'Infrastructure' },
  { number: '7.13', title: 'Equipment maintenance', domain: 'Physical', category: 'Equipment' },
  { number: '7.14', title: 'Secure disposal or re-use of equipment', domain: 'Physical', category: 'Equipment' },

  // 8. Technological controls (34 controls)
  { number: '8.1', title: 'User endpoint devices', domain: 'Technological', category: 'Endpoint Security' },
  { number: '8.2', title: 'Privileged access rights', domain: 'Technological', category: 'Access Control' },
  { number: '8.3', title: 'Information access restriction', domain: 'Technological', category: 'Access Control' },
  { number: '8.4', title: 'Access to source code', domain: 'Technological', category: 'Access Control' },
  { number: '8.5', title: 'Secure authentication', domain: 'Technological', category: 'Authentication' },
  { number: '8.6', title: 'Capacity management', domain: 'Technological', category: 'Operations' },
  { number: '8.7', title: 'Protection against malware', domain: 'Technological', category: 'Malware Protection' },
  { number: '8.8', title: 'Management of technical vulnerabilities', domain: 'Technological', category: 'Vulnerability Management' },
  { number: '8.9', title: 'Configuration management', domain: 'Technological', category: 'Configuration' },
  { number: '8.10', title: 'Information deletion', domain: 'Technological', category: 'Data Protection' },
  { number: '8.11', title: 'Data masking', domain: 'Technological', category: 'Data Protection' },
  { number: '8.12', title: 'Data leakage prevention', domain: 'Technological', category: 'Data Protection' },
  { number: '8.13', title: 'Information backup', domain: 'Technological', category: 'Backup' },
  { number: '8.14', title: 'Redundancy of information processing facilities', domain: 'Technological', category: 'Redundancy' },
  { number: '8.15', title: 'Logging', domain: 'Technological', category: 'Logging & Monitoring' },
  { number: '8.16', title: 'Monitoring activities', domain: 'Technological', category: 'Logging & Monitoring' },
  { number: '8.17', title: 'Clock synchronization', domain: 'Technological', category: 'Logging & Monitoring' },
  { number: '8.18', title: 'Use of privileged utility programs', domain: 'Technological', category: 'System Security' },
  { number: '8.19', title: 'Installation of software on operational systems', domain: 'Technological', category: 'System Security' },
  { number: '8.20', title: 'Networks security', domain: 'Technological', category: 'Network Security' },
  { number: '8.21', title: 'Security of network services', domain: 'Technological', category: 'Network Security' },
  { number: '8.22', title: 'Segregation of networks', domain: 'Technological', category: 'Network Security' },
  { number: '8.23', title: 'Web filtering', domain: 'Technological', category: 'Network Security' },
  { number: '8.24', title: 'Use of cryptography', domain: 'Technological', category: 'Cryptography' },
  { number: '8.25', title: 'Secure development life cycle', domain: 'Technological', category: 'Secure Development' },
  { number: '8.26', title: 'Application security requirements', domain: 'Technological', category: 'Secure Development' },
  { number: '8.27', title: 'Secure system architecture and engineering principles', domain: 'Technological', category: 'Secure Development' },
  { number: '8.28', title: 'Secure coding', domain: 'Technological', category: 'Secure Development' },
  { number: '8.29', title: 'Security testing in development and acceptance', domain: 'Technological', category: 'Secure Development' },
  { number: '8.30', title: 'Outsourced development', domain: 'Technological', category: 'Secure Development' },
  { number: '8.31', title: 'Separation of development, test and production environments', domain: 'Technological', category: 'Secure Development' },
  { number: '8.32', title: 'Change management', domain: 'Technological', category: 'Change Management' },
  { number: '8.33', title: 'Test information', domain: 'Technological', category: 'Testing' },
  { number: '8.34', title: 'Protection of information systems during audit testing', domain: 'Technological', category: 'Audit' }
];

// ============================================================
// Dashboard
// ============================================================

// GET /api/iso27001/dashboard - Get ISO 27001 dashboard metrics
router.get('/dashboard', async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    // Get or create dashboard metrics
    let metrics = await prisma.iso27001DashboardMetrics.findUnique({
      where: { organizationId }
    });

    if (!metrics) {
      // Initialize controls first if needed
      await seedControlsIfNeeded();

      const totalControls = await prisma.iso27001Control.count();

      // Calculate metrics from scratch
      const implementations = await prisma.iso27001ControlImplementation.groupBy({
        by: ['status'],
        where: { organizationId },
        _count: { id: true }
      });

      const statusCounts: Record<string, number> = {};
      for (const impl of implementations) {
        statusCounts[impl.status] = impl._count.id;
      }

      const [
        controlsDueForReview,
        upcomingAudits,
        openFindings,
        overdueFindings
      ] = await Promise.all([
        prisma.iso27001ControlImplementation.count({
          where: {
            organizationId,
            nextReviewDate: { lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }
          }
        }),
        prisma.iso27001InternalAudit.count({
          where: {
            organizationId,
            status: 'scheduled',
            scheduledStartDate: { gte: new Date() }
          }
        }),
        prisma.iso27001AuditFinding.count({
          where: {
            audit: { organizationId },
            status: 'open'
          }
        }),
        prisma.iso27001AuditFinding.count({
          where: {
            audit: { organizationId },
            status: 'open',
            dueDate: { lt: new Date() }
          }
        })
      ]);

      const fullyImplemented = statusCounts.fully_implemented || 0;
      const partiallyImplemented = statusCounts.partially_implemented || 0;
      const notImplemented = statusCounts.not_implemented || 0;
      const notApplicable = statusCounts.not_applicable || 0;
      const implementedControls = fullyImplemented + partiallyImplemented;
      const applicableControls = totalControls - notApplicable;
      const implementationPct = applicableControls > 0 ? Math.round((fullyImplemented / applicableControls) * 100) : 0;

      metrics = await prisma.iso27001DashboardMetrics.create({
        data: {
          organizationId,
          totalControls,
          fullyImplemented,
          partiallyImplemented,
          notImplemented,
          notApplicable,
          implementationPct,
          avgEffectivenessScore: 0,
          controlsDueForReview,
          upcomingAudits,
          openFindings,
          overdueFindings,
          certificationReadiness: 0,
          statusByDomain: {}
        }
      });
    }

    // Get ISMS scope
    const ismsScope = await prisma.iso27001IsmsScope.findUnique({
      where: { organizationId }
    });

    // Get SoA status
    const soa = await prisma.iso27001Soa.findUnique({
      where: { organizationId }
    });

    // Get certification readiness
    const readiness = await prisma.iso27001CertificationReadiness.findUnique({
      where: { organizationId }
    });

    // Get recent audit findings
    const recentFindings = await prisma.iso27001AuditFinding.findMany({
      where: {
        audit: { organizationId },
        status: 'open'
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        audit: { select: { title: true } },
        control: { select: { controlNumber: true, title: true } }
      }
    });

    // Get upcoming audits
    const audits = await prisma.iso27001InternalAudit.findMany({
      where: {
        organizationId,
        status: { in: ['scheduled', 'in_progress'] }
      },
      orderBy: { scheduledStartDate: 'asc' },
      take: 5
    });

    res.json({
      metrics,
      ismsScope,
      soa: soa ? { id: soa.id, status: soa.status, approvedAt: soa.approvedAt } : null,
      certificationReadiness: readiness,
      recentFindings,
      upcomingAudits: audits,
      controlDomains: ['Organizational', 'People', 'Physical', 'Technological']
    });
  } catch (error) {
    console.error('Error fetching ISO 27001 dashboard:', error);
    res.status(500).json({ error: 'Failed to fetch ISO 27001 dashboard' });
  }
});

// POST /api/iso27001/dashboard/refresh - Refresh dashboard metrics
router.post('/dashboard/refresh', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    await seedControlsIfNeeded();
    const totalControls = await prisma.iso27001Control.count();

    const implementations = await prisma.iso27001ControlImplementation.groupBy({
      by: ['status'],
      where: { organizationId },
      _count: { id: true }
    });

    const statusCounts: Record<string, number> = {};
    for (const impl of implementations) {
      statusCounts[impl.status] = impl._count.id;
    }

    // Get status by domain
    const implsByDomain = await prisma.$queryRaw<Array<{ domain: string; status: string; count: bigint }>>`
      SELECT c.domain, i.status, COUNT(*)::int as count
      FROM iso_27001_control_implementations i
      JOIN iso_27001_controls c ON i.control_id = c.id
      WHERE i.organization_id = ${organizationId}
      GROUP BY c.domain, i.status
    `;

    const statusByDomain: Record<string, Record<string, number>> = {};
    for (const row of implsByDomain) {
      if (!statusByDomain[row.domain]) statusByDomain[row.domain] = {};
      statusByDomain[row.domain][row.status] = Number(row.count);
    }

    // Get effectiveness score average
    const avgEffectiveness = await prisma.iso27001ControlImplementation.aggregate({
      where: { organizationId, effectivenessScore: { not: null } },
      _avg: { effectivenessScore: true }
    });

    const [
      controlsDueForReview,
      upcomingAudits,
      openFindings,
      overdueFindings
    ] = await Promise.all([
      prisma.iso27001ControlImplementation.count({
        where: {
          organizationId,
          nextReviewDate: { lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }
        }
      }),
      prisma.iso27001InternalAudit.count({
        where: {
          organizationId,
          status: 'scheduled'
        }
      }),
      prisma.iso27001AuditFinding.count({
        where: {
          audit: { organizationId },
          status: 'open'
        }
      }),
      prisma.iso27001AuditFinding.count({
        where: {
          audit: { organizationId },
          status: 'open',
          dueDate: { lt: new Date() }
        }
      })
    ]);

    const fullyImplemented = statusCounts.fully_implemented || 0;
    const partiallyImplemented = statusCounts.partially_implemented || 0;
    const notImplemented = statusCounts.not_implemented || 0;
    const notApplicable = statusCounts.not_applicable || 0;
    const applicableControls = totalControls - notApplicable;
    const implementationPct = applicableControls > 0 ? Math.round((fullyImplemented / applicableControls) * 100) : 0;

    // Calculate certification readiness
    const certificationReadiness = calculateCertificationReadiness(
      implementationPct,
      avgEffectiveness._avg.effectivenessScore || 0,
      openFindings,
      overdueFindings
    );

    const metrics = await prisma.iso27001DashboardMetrics.upsert({
      where: { organizationId },
      update: {
        totalControls,
        fullyImplemented,
        partiallyImplemented,
        notImplemented,
        notApplicable,
        implementationPct,
        avgEffectivenessScore: avgEffectiveness._avg.effectivenessScore || 0,
        controlsDueForReview,
        upcomingAudits,
        openFindings,
        overdueFindings,
        certificationReadiness,
        statusByDomain,
        lastUpdatedAt: new Date()
      },
      create: {
        organizationId,
        totalControls,
        fullyImplemented,
        partiallyImplemented,
        notImplemented,
        notApplicable,
        implementationPct,
        avgEffectivenessScore: avgEffectiveness._avg.effectivenessScore || 0,
        controlsDueForReview,
        upcomingAudits,
        openFindings,
        overdueFindings,
        certificationReadiness,
        statusByDomain
      }
    });

    res.json({ message: 'Dashboard metrics refreshed', metrics });
  } catch (error) {
    console.error('Error refreshing ISO 27001 dashboard:', error);
    res.status(500).json({ error: 'Failed to refresh ISO 27001 dashboard' });
  }
});

// ============================================================
// Controls
// ============================================================

// GET /api/iso27001/controls - Get all Annex A controls
router.get('/controls', async (req, res) => {
  try {
    const { domain, category } = req.query;

    await seedControlsIfNeeded();

    const where: any = {};
    if (domain) where.domain = domain;
    if (category) where.category = category;

    const controls = await prisma.iso27001Control.findMany({
      where,
      orderBy: { controlNumber: 'asc' }
    });

    res.json(controls);
  } catch (error) {
    console.error('Error fetching controls:', error);
    res.status(500).json({ error: 'Failed to fetch controls' });
  }
});

// GET /api/iso27001/implementations - Get organization's control implementations
router.get('/implementations', async (req, res) => {
  try {
    const user = (req as any).user;
    const { status, domain } = req.query;

    const where: any = { organizationId: user.organizationId };
    if (status) where.status = status;

    let controls = await prisma.iso27001Control.findMany({
      orderBy: { controlNumber: 'asc' },
      where: domain ? { domain: domain as string } : undefined,
      include: {
        implementations: {
          where: { organizationId: user.organizationId }
        }
      }
    });

    // Merge control with implementation status
    const result = controls.map(control => ({
      ...control,
      implementation: control.implementations[0] || null
    }));

    res.json(result);
  } catch (error) {
    console.error('Error fetching implementations:', error);
    res.status(500).json({ error: 'Failed to fetch implementations' });
  }
});

// PUT /api/iso27001/implementations/:controlId - Update control implementation
router.put('/implementations/:controlId', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { controlId } = req.params;
    const {
      status,
      implementationDetails,
      evidenceDescription,
      evidenceUrls,
      responsiblePersonId,
      responsibleDepartment,
      effectivenessScore,
      nextReviewDate,
      riskIfNotImplemented,
      compensatingControls,
      notes
    } = req.body;

    const control = await prisma.iso27001Control.findUnique({
      where: { id: controlId }
    });

    if (!control) {
      return res.status(404).json({ error: 'Control not found' });
    }

    const implementation = await prisma.iso27001ControlImplementation.upsert({
      where: {
        organizationId_controlId: {
          organizationId: user.organizationId,
          controlId
        }
      },
      update: {
        status,
        implementationDetails,
        evidenceDescription,
        evidenceUrls: evidenceUrls || [],
        responsiblePersonId,
        responsibleDepartment,
        effectivenessScore,
        nextReviewDate: nextReviewDate ? new Date(nextReviewDate) : null,
        riskIfNotImplemented,
        compensatingControls,
        notes,
        lastReviewedAt: new Date(),
        lastReviewedById: user.id
      },
      create: {
        organizationId: user.organizationId,
        controlId,
        status,
        implementationDetails,
        evidenceDescription,
        evidenceUrls: evidenceUrls || [],
        responsiblePersonId,
        responsibleDepartment,
        effectivenessScore,
        nextReviewDate: nextReviewDate ? new Date(nextReviewDate) : null,
        riskIfNotImplemented,
        compensatingControls,
        notes,
        lastReviewedAt: new Date(),
        lastReviewedById: user.id
      },
      include: {
        control: true
      }
    });

    res.json(implementation);
  } catch (error) {
    console.error('Error updating implementation:', error);
    res.status(500).json({ error: 'Failed to update implementation' });
  }
});

// ============================================================
// Statement of Applicability (SoA)
// ============================================================

// GET /api/iso27001/soa - Get Statement of Applicability
router.get('/soa', async (req, res) => {
  try {
    const user = (req as any).user;

    let soa = await prisma.iso27001Soa.findUnique({
      where: { organizationId: user.organizationId },
      include: {
        entries: {
          include: {
            control: true
          },
          orderBy: { control: { controlNumber: 'asc' } }
        }
      }
    });

    if (!soa) {
      return res.json({ soa: null, message: 'No SoA created yet' });
    }

    res.json(soa);
  } catch (error) {
    console.error('Error fetching SoA:', error);
    res.status(500).json({ error: 'Failed to fetch SoA' });
  }
});

// POST /api/iso27001/soa - Create/Initialize Statement of Applicability
router.post('/soa', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { notes } = req.body;

    // Check if already exists
    const existing = await prisma.iso27001Soa.findUnique({
      where: { organizationId: user.organizationId }
    });

    if (existing) {
      return res.status(400).json({ error: 'SoA already exists. Use PUT to update.' });
    }

    // Get all controls
    await seedControlsIfNeeded();
    const controls = await prisma.iso27001Control.findMany();

    // Get existing implementations
    const implementations = await prisma.iso27001ControlImplementation.findMany({
      where: { organizationId: user.organizationId }
    });
    const implMap = new Map(implementations.map(i => [i.controlId, i]));

    // Create SoA with entries for all controls
    const soa = await prisma.iso27001Soa.create({
      data: {
        organizationId: user.organizationId,
        notes,
        status: 'draft',
        entries: {
          create: controls.map(control => {
            const impl = implMap.get(control.id);
            return {
              controlId: control.id,
              applicability: impl?.status === 'not_applicable' ? 'not_applicable' : 'applicable',
              implementationStatus: impl?.status || 'not_implemented',
              justification: impl?.notes || null
            };
          })
        }
      },
      include: {
        entries: {
          include: { control: true },
          orderBy: { control: { controlNumber: 'asc' } }
        }
      }
    });

    res.status(201).json(soa);
  } catch (error) {
    console.error('Error creating SoA:', error);
    res.status(500).json({ error: 'Failed to create SoA' });
  }
});

// PUT /api/iso27001/soa/entries/:entryId - Update SoA entry
router.put('/soa/entries/:entryId', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { entryId } = req.params;
    const {
      applicability,
      justification,
      inclusionReason,
      exclusionReason,
      implementationStatus,
      implementedBy
    } = req.body;

    const entry = await prisma.iso27001SoaEntry.findFirst({
      where: {
        id: entryId,
        soa: { organizationId: user.organizationId }
      }
    });

    if (!entry) {
      return res.status(404).json({ error: 'SoA entry not found' });
    }

    const updated = await prisma.iso27001SoaEntry.update({
      where: { id: entryId },
      data: {
        applicability,
        justification,
        inclusionReason,
        exclusionReason,
        implementationStatus,
        implementedBy
      },
      include: { control: true }
    });

    res.json(updated);
  } catch (error) {
    console.error('Error updating SoA entry:', error);
    res.status(500).json({ error: 'Failed to update SoA entry' });
  }
});

// POST /api/iso27001/soa/approve - Approve Statement of Applicability
router.post('/soa/approve', authorize('org_admin'), async (req, res) => {
  try {
    const user = (req as any).user;

    const soa = await prisma.iso27001Soa.findUnique({
      where: { organizationId: user.organizationId }
    });

    if (!soa) {
      return res.status(404).json({ error: 'SoA not found' });
    }

    const updated = await prisma.iso27001Soa.update({
      where: { id: soa.id },
      data: {
        status: 'approved',
        approvedById: user.id,
        approvedAt: new Date()
      }
    });

    // Update certification readiness
    await updateCertificationReadiness(user.organizationId);

    res.json(updated);
  } catch (error) {
    console.error('Error approving SoA:', error);
    res.status(500).json({ error: 'Failed to approve SoA' });
  }
});

// ============================================================
// ISMS Scope
// ============================================================

// GET /api/iso27001/scope - Get ISMS scope
router.get('/scope', async (req, res) => {
  try {
    const user = (req as any).user;

    const scope = await prisma.iso27001IsmsScope.findUnique({
      where: { organizationId: user.organizationId }
    });

    res.json(scope);
  } catch (error) {
    console.error('Error fetching ISMS scope:', error);
    res.status(500).json({ error: 'Failed to fetch ISMS scope' });
  }
});

// POST /api/iso27001/scope - Create/Update ISMS scope
router.post('/scope', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      scopeStatement,
      boundaries,
      exclusions,
      interestedParties,
      businessProcesses,
      locations,
      assets
    } = req.body;

    const scope = await prisma.iso27001IsmsScope.upsert({
      where: { organizationId: user.organizationId },
      update: {
        scopeStatement,
        boundaries,
        exclusions,
        interestedParties: interestedParties || [],
        businessProcesses: businessProcesses || [],
        locations: locations || [],
        assets: assets || []
      },
      create: {
        organizationId: user.organizationId,
        scopeStatement,
        boundaries,
        exclusions,
        interestedParties: interestedParties || [],
        businessProcesses: businessProcesses || [],
        locations: locations || [],
        assets: assets || []
      }
    });

    res.json(scope);
  } catch (error) {
    console.error('Error saving ISMS scope:', error);
    res.status(500).json({ error: 'Failed to save ISMS scope' });
  }
});

// ============================================================
// Internal Audits
// ============================================================

// GET /api/iso27001/audits - List all internal audits
router.get('/audits', async (req, res) => {
  try {
    const user = (req as any).user;
    const { status } = req.query;

    const where: any = { organizationId: user.organizationId };
    if (status) where.status = status;

    const audits = await prisma.iso27001InternalAudit.findMany({
      where,
      orderBy: { scheduledStartDate: 'desc' },
      include: {
        _count: { select: { findings: true } }
      }
    });

    res.json(audits);
  } catch (error) {
    console.error('Error fetching audits:', error);
    res.status(500).json({ error: 'Failed to fetch audits' });
  }
});

// GET /api/iso27001/audits/:id - Get a specific audit
router.get('/audits/:id', async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const audit = await prisma.iso27001InternalAudit.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        findings: {
          include: {
            control: { select: { controlNumber: true, title: true } }
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!audit) {
      return res.status(404).json({ error: 'Audit not found' });
    }

    res.json(audit);
  } catch (error) {
    console.error('Error fetching audit:', error);
    res.status(500).json({ error: 'Failed to fetch audit' });
  }
});

// POST /api/iso27001/audits - Create a new audit
router.post('/audits', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      title,
      description,
      auditType,
      scope,
      scheduledStartDate,
      scheduledEndDate,
      leadAuditorId,
      leadAuditorName,
      auditTeam,
      auditCriteria,
      auditPlan
    } = req.body;

    // Generate audit number
    const count = await prisma.iso27001InternalAudit.count({
      where: { organizationId: user.organizationId }
    });
    const auditNumber = `IA-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

    const audit = await prisma.iso27001InternalAudit.create({
      data: {
        organizationId: user.organizationId,
        auditNumber,
        title,
        description,
        auditType: auditType || 'internal',
        scope,
        scheduledStartDate: new Date(scheduledStartDate),
        scheduledEndDate: scheduledEndDate ? new Date(scheduledEndDate) : null,
        leadAuditorId,
        leadAuditorName,
        auditTeam: auditTeam || [],
        auditCriteria,
        auditPlan,
        createdById: user.id,
        status: 'scheduled'
      }
    });

    res.status(201).json(audit);
  } catch (error) {
    console.error('Error creating audit:', error);
    res.status(500).json({ error: 'Failed to create audit' });
  }
});

// PUT /api/iso27001/audits/:id - Update an audit
router.put('/audits/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.iso27001InternalAudit.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Audit not found' });
    }

    const updates: any = { ...req.body };
    if (updates.scheduledStartDate) updates.scheduledStartDate = new Date(updates.scheduledStartDate);
    if (updates.scheduledEndDate) updates.scheduledEndDate = new Date(updates.scheduledEndDate);
    if (updates.actualStartDate) updates.actualStartDate = new Date(updates.actualStartDate);
    if (updates.actualEndDate) updates.actualEndDate = new Date(updates.actualEndDate);

    const audit = await prisma.iso27001InternalAudit.update({
      where: { id },
      data: updates
    });

    res.json(audit);
  } catch (error) {
    console.error('Error updating audit:', error);
    res.status(500).json({ error: 'Failed to update audit' });
  }
});

// POST /api/iso27001/audits/:id/findings - Add finding to audit
router.post('/audits/:auditId/findings', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { auditId } = req.params;
    const {
      controlId,
      title,
      description,
      findingType,
      severity,
      evidence,
      rootCause,
      correctiveAction,
      preventiveAction,
      responsiblePersonId,
      dueDate
    } = req.body;

    const audit = await prisma.iso27001InternalAudit.findFirst({
      where: { id: auditId, organizationId: user.organizationId }
    });

    if (!audit) {
      return res.status(404).json({ error: 'Audit not found' });
    }

    // Generate finding number
    const count = await prisma.iso27001AuditFinding.count({
      where: { auditId }
    });
    const findingNumber = `${audit.auditNumber}-F${String(count + 1).padStart(2, '0')}`;

    const finding = await prisma.iso27001AuditFinding.create({
      data: {
        auditId,
        controlId,
        findingNumber,
        title,
        description,
        findingType,
        severity: severity || 'medium',
        evidence,
        rootCause,
        correctiveAction,
        preventiveAction,
        responsiblePersonId,
        dueDate: dueDate ? new Date(dueDate) : null,
        status: 'open'
      },
      include: {
        control: { select: { controlNumber: true, title: true } }
      }
    });

    res.status(201).json(finding);
  } catch (error) {
    console.error('Error creating finding:', error);
    res.status(500).json({ error: 'Failed to create finding' });
  }
});

// PUT /api/iso27001/findings/:id - Update finding
router.put('/findings/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.iso27001AuditFinding.findFirst({
      where: {
        id,
        audit: { organizationId: user.organizationId }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Finding not found' });
    }

    const updates: any = { ...req.body };
    if (updates.dueDate) updates.dueDate = new Date(updates.dueDate);

    // Handle status changes
    if (updates.status === 'closed' && existing.status !== 'closed') {
      updates.closedAt = new Date();
      updates.closedById = user.id;
    }

    const finding = await prisma.iso27001AuditFinding.update({
      where: { id },
      data: updates,
      include: {
        control: { select: { controlNumber: true, title: true } }
      }
    });

    res.json(finding);
  } catch (error) {
    console.error('Error updating finding:', error);
    res.status(500).json({ error: 'Failed to update finding' });
  }
});

// ============================================================
// Certification Readiness
// ============================================================

// GET /api/iso27001/readiness - Get certification readiness score
router.get('/readiness', async (req, res) => {
  try {
    const user = (req as any).user;

    let readiness = await prisma.iso27001CertificationReadiness.findUnique({
      where: { organizationId: user.organizationId }
    });

    if (!readiness) {
      readiness = await calculateAndSaveCertificationReadiness(user.organizationId);
    }

    res.json(readiness);
  } catch (error) {
    console.error('Error fetching readiness:', error);
    res.status(500).json({ error: 'Failed to fetch certification readiness' });
  }
});

// POST /api/iso27001/readiness/calculate - Recalculate certification readiness
router.post('/readiness/calculate', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const readiness = await calculateAndSaveCertificationReadiness(user.organizationId);
    res.json(readiness);
  } catch (error) {
    console.error('Error calculating readiness:', error);
    res.status(500).json({ error: 'Failed to calculate certification readiness' });
  }
});

// ============================================================
// Helper Functions
// ============================================================

async function seedControlsIfNeeded() {
  const count = await prisma.iso27001Control.count();
  if (count === 0) {
    for (const control of ISO_27001_2022_CONTROLS) {
      await prisma.iso27001Control.create({
        data: {
          controlNumber: control.number,
          title: control.title,
          description: control.title,
          category: control.category,
          domain: control.domain,
          version: '2022'
        }
      });
    }
  }
}

function calculateCertificationReadiness(
  implementationPct: number,
  avgEffectiveness: number,
  openFindings: number,
  overdueFindings: number
): number {
  // Weighted scoring
  let score = 0;
  score += implementationPct * 0.5; // 50% weight on implementation
  score += (avgEffectiveness / 5) * 100 * 0.3; // 30% weight on effectiveness
  score -= openFindings * 2; // Penalty for open findings
  score -= overdueFindings * 5; // Higher penalty for overdue

  return Math.max(0, Math.min(100, Math.round(score)));
}

async function calculateAndSaveCertificationReadiness(organizationId: string) {
  const totalControls = await prisma.iso27001Control.count();

  const [
    fullyImplemented,
    hasDocumentation,
    hasEvidence,
    soa,
    completedAudit,
    openNonConformities,
    overdueActions
  ] = await Promise.all([
    prisma.iso27001ControlImplementation.count({
      where: { organizationId, status: 'fully_implemented' }
    }),
    prisma.iso27001ControlImplementation.count({
      where: { organizationId, implementationDetails: { not: null } }
    }),
    prisma.iso27001ControlImplementation.count({
      where: { organizationId, evidenceDescription: { not: null } }
    }),
    prisma.iso27001Soa.findUnique({ where: { organizationId } }),
    prisma.iso27001InternalAudit.findFirst({
      where: { organizationId, status: 'completed' }
    }),
    prisma.iso27001AuditFinding.count({
      where: {
        audit: { organizationId },
        status: 'open',
        findingType: { in: ['non_conformity_major', 'non_conformity_minor'] }
      }
    }),
    prisma.iso27001AuditFinding.count({
      where: {
        audit: { organizationId },
        status: 'open',
        dueDate: { lt: new Date() }
      }
    })
  ]);

  const controlsImplementedPct = totalControls > 0 ? (fullyImplemented / totalControls) * 100 : 0;
  const documentationScore = totalControls > 0 ? (hasDocumentation / totalControls) * 100 : 0;
  const evidenceScore = totalControls > 0 ? (hasEvidence / totalControls) * 100 : 0;

  // Calculate overall score
  let overallScore = 0;
  overallScore += controlsImplementedPct * 0.3;
  overallScore += documentationScore * 0.2;
  overallScore += evidenceScore * 0.2;
  overallScore += (soa?.status === 'approved' ? 10 : 0);
  overallScore += (completedAudit ? 10 : 0);
  overallScore -= openNonConformities * 3;
  overallScore -= overdueActions * 5;

  overallScore = Math.max(0, Math.min(100, overallScore));

  const gaps: string[] = [];
  const recommendations: string[] = [];

  if (controlsImplementedPct < 80) {
    gaps.push('Control implementation below 80%');
    recommendations.push('Focus on implementing remaining controls');
  }
  if (!soa || soa.status !== 'approved') {
    gaps.push('Statement of Applicability not approved');
    recommendations.push('Complete and approve the SoA');
  }
  if (!completedAudit) {
    gaps.push('No internal audit completed');
    recommendations.push('Schedule and complete an internal audit');
  }
  if (openNonConformities > 0) {
    gaps.push(`${openNonConformities} open non-conformities`);
    recommendations.push('Close all non-conformities before certification');
  }

  const readiness = await prisma.iso27001CertificationReadiness.upsert({
    where: { organizationId },
    update: {
      overallScore,
      controlsImplementedPct,
      documentationScore,
      evidenceScore,
      managementReviewDone: false, // Would need actual tracking
      internalAuditDone: !!completedAudit,
      riskAssessmentDone: false, // Would need actual tracking
      soaApproved: soa?.status === 'approved',
      openNonConformities,
      overdueActions,
      gaps,
      recommendations,
      lastCalculatedAt: new Date()
    },
    create: {
      organizationId,
      overallScore,
      controlsImplementedPct,
      documentationScore,
      evidenceScore,
      managementReviewDone: false,
      internalAuditDone: !!completedAudit,
      riskAssessmentDone: false,
      soaApproved: soa?.status === 'approved',
      openNonConformities,
      overdueActions,
      gaps,
      recommendations
    }
  });

  return readiness;
}

async function updateCertificationReadiness(organizationId: string) {
  await calculateAndSaveCertificationReadiness(organizationId);
}

export default router;
