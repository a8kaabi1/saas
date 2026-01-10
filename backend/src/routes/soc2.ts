import express from 'express';
import { prisma } from '../utils/prisma';
import { authenticateToken, authorize } from '../middleware/auth';

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// ============================================================
// Dashboard & Summary
// ============================================================

// GET /api/soc2/dashboard - Get SOC 2 dashboard metrics
router.get('/dashboard', async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    // Get or create dashboard metrics
    let metrics = await prisma.soc2DashboardMetrics.findUnique({
      where: { organizationId }
    });

    if (!metrics) {
      // Calculate metrics from scratch
      const [
        totalControls,
        implementedControls,
        testedControls,
        deficientControls,
        openGaps,
        criticalGaps,
        recentEvidence,
        recentTests
      ] = await Promise.all([
        prisma.soc2Control.count({ where: { organizationId, isActive: true } }),
        prisma.soc2Control.count({ where: { organizationId, isActive: true, status: { in: ['implemented', 'tested'] } } }),
        prisma.soc2Control.count({ where: { organizationId, isActive: true, status: 'tested' } }),
        prisma.soc2Control.count({ where: { organizationId, isActive: true, status: 'deficient' } }),
        prisma.soc2Gap.count({ where: { soc2Control: { organizationId }, status: 'open' } }),
        prisma.soc2Gap.count({ where: { soc2Control: { organizationId }, status: 'open', severity: 'high' } }),
        prisma.soc2EvidenceRecord.count({
          where: {
            soc2Control: { organizationId },
            collectedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
          }
        }),
        prisma.soc2TestExecution.count({
          where: {
            soc2Control: { organizationId },
            testedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
          }
        })
      ]);

      // Calculate compliance score
      const complianceScore = totalControls > 0
        ? ((implementedControls + testedControls) / (totalControls * 2)) * 100
        : 0;

      // Get controls by category
      const controlsByCategory = await prisma.soc2Control.groupBy({
        by: ['trustServiceCategory'],
        where: { organizationId, isActive: true },
        _count: { id: true }
      });

      // Get gaps by category
      const gapsByCategory = await prisma.soc2Gap.groupBy({
        by: ['severity'],
        where: { soc2Control: { organizationId }, status: 'open' },
        _count: { id: true }
      });

      // Get test results summary
      const testResultsSummary = await prisma.soc2TestExecution.groupBy({
        by: ['result'],
        where: { soc2Control: { organizationId } },
        _count: { id: true }
      });

      metrics = await prisma.soc2DashboardMetrics.create({
        data: {
          organizationId,
          totalControls,
          implementedControls,
          testedControls,
          deficientControls,
          openGaps,
          criticalGaps,
          evidenceCollected30d: recentEvidence,
          testsCompleted30d: recentTests,
          complianceScore,
          controlsByCategory: controlsByCategory.reduce((acc: any, item) => {
            acc[item.trustServiceCategory] = item._count.id;
            return acc;
          }, {}),
          gapsByCategory: gapsByCategory.reduce((acc: any, item) => {
            acc[item.severity] = item._count.id;
            return acc;
          }, {}),
          testResultsSummary: testResultsSummary.reduce((acc: any, item) => {
            acc[item.result] = item._count.id;
            return acc;
          }, {})
        }
      });
    }

    // Get upcoming tests due
    const upcomingTests = await prisma.soc2Control.findMany({
      where: {
        organizationId,
        isActive: true,
        nextTestDueAt: {
          lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // Next 30 days
        }
      },
      orderBy: { nextTestDueAt: 'asc' },
      take: 5,
      select: {
        id: true,
        criteriaCode: true,
        title: true,
        nextTestDueAt: true,
        lastTestResult: true
      }
    });

    // Get recent activity
    const recentActivity = await prisma.soc2TestExecution.findMany({
      where: { soc2Control: { organizationId } },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        soc2Control: {
          select: { criteriaCode: true, title: true }
        }
      }
    });

    res.json({
      metrics,
      upcomingTests,
      recentActivity
    });
  } catch (error) {
    console.error('Error fetching SOC 2 dashboard:', error);
    res.status(500).json({ error: 'Failed to fetch SOC 2 dashboard' });
  }
});

// POST /api/soc2/dashboard/refresh - Refresh dashboard metrics
router.post('/dashboard/refresh', authorize(['org_admin', 'audit_manager']), async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    // Recalculate all metrics
    const [
      totalControls,
      implementedControls,
      testedControls,
      deficientControls,
      openGaps,
      criticalGaps,
      recentEvidence,
      recentTests
    ] = await Promise.all([
      prisma.soc2Control.count({ where: { organizationId, isActive: true } }),
      prisma.soc2Control.count({ where: { organizationId, isActive: true, status: { in: ['implemented', 'tested'] } } }),
      prisma.soc2Control.count({ where: { organizationId, isActive: true, status: 'tested' } }),
      prisma.soc2Control.count({ where: { organizationId, isActive: true, status: 'deficient' } }),
      prisma.soc2Gap.count({ where: { soc2Control: { organizationId }, status: 'open' } }),
      prisma.soc2Gap.count({ where: { soc2Control: { organizationId }, status: 'open', severity: 'high' } }),
      prisma.soc2EvidenceRecord.count({
        where: {
          soc2Control: { organizationId },
          collectedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      }),
      prisma.soc2TestExecution.count({
        where: {
          soc2Control: { organizationId },
          testedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      })
    ]);

    const complianceScore = totalControls > 0
      ? ((implementedControls + testedControls) / (totalControls * 2)) * 100
      : 0;

    const controlsByCategory = await prisma.soc2Control.groupBy({
      by: ['trustServiceCategory'],
      where: { organizationId, isActive: true },
      _count: { id: true }
    });

    const gapsByCategory = await prisma.soc2Gap.groupBy({
      by: ['severity'],
      where: { soc2Control: { organizationId }, status: 'open' },
      _count: { id: true }
    });

    const testResultsSummary = await prisma.soc2TestExecution.groupBy({
      by: ['result'],
      where: { soc2Control: { organizationId } },
      _count: { id: true }
    });

    const metrics = await prisma.soc2DashboardMetrics.upsert({
      where: { organizationId },
      update: {
        totalControls,
        implementedControls,
        testedControls,
        deficientControls,
        openGaps,
        criticalGaps,
        evidenceCollected30d: recentEvidence,
        testsCompleted30d: recentTests,
        complianceScore,
        controlsByCategory: controlsByCategory.reduce((acc: any, item) => {
          acc[item.trustServiceCategory] = item._count.id;
          return acc;
        }, {}),
        gapsByCategory: gapsByCategory.reduce((acc: any, item) => {
          acc[item.severity] = item._count.id;
          return acc;
        }, {}),
        testResultsSummary: testResultsSummary.reduce((acc: any, item) => {
          acc[item.result] = item._count.id;
          return acc;
        }, {}),
        lastUpdatedAt: new Date()
      },
      create: {
        organizationId,
        totalControls,
        implementedControls,
        testedControls,
        deficientControls,
        openGaps,
        criticalGaps,
        evidenceCollected30d: recentEvidence,
        testsCompleted30d: recentTests,
        complianceScore,
        controlsByCategory: controlsByCategory.reduce((acc: any, item) => {
          acc[item.trustServiceCategory] = item._count.id;
          return acc;
        }, {}),
        gapsByCategory: gapsByCategory.reduce((acc: any, item) => {
          acc[item.severity] = item._count.id;
          return acc;
        }, {}),
        testResultsSummary: testResultsSummary.reduce((acc: any, item) => {
          acc[item.result] = item._count.id;
          return acc;
        }, {})
      }
    });

    res.json({ message: 'Dashboard metrics refreshed', metrics });
  } catch (error) {
    console.error('Error refreshing SOC 2 dashboard:', error);
    res.status(500).json({ error: 'Failed to refresh SOC 2 dashboard' });
  }
});

// ============================================================
// Controls Management
// ============================================================

// GET /api/soc2/controls - List all SOC 2 controls
router.get('/controls', async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;
    const { category, status, search } = req.query;

    const where: any = { organizationId, isActive: true };

    if (category) {
      where.trustServiceCategory = category;
    }
    if (status) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { title: { contains: search as string, mode: 'insensitive' } },
        { criteriaCode: { contains: search as string, mode: 'insensitive' } },
        { controlId: { contains: search as string, mode: 'insensitive' } }
      ];
    }

    const controls = await prisma.soc2Control.findMany({
      where,
      orderBy: [{ trustServiceCategory: 'asc' }, { criteriaCode: 'asc' }],
      include: {
        _count: {
          select: {
            evidenceRecords: true,
            testResults: true,
            gaps: { where: { status: 'open' } }
          }
        }
      }
    });

    res.json(controls);
  } catch (error) {
    console.error('Error fetching SOC 2 controls:', error);
    res.status(500).json({ error: 'Failed to fetch SOC 2 controls' });
  }
});

// GET /api/soc2/controls/:id - Get a specific control
router.get('/controls/:id', async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const control = await prisma.soc2Control.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        evidenceRecords: {
          orderBy: { collectedAt: 'desc' },
          take: 20
        },
        testResults: {
          orderBy: { testedAt: 'desc' },
          take: 10
        },
        gaps: {
          where: { status: { in: ['open', 'in_progress'] } },
          orderBy: { severity: 'desc' }
        }
      }
    });

    if (!control) {
      return res.status(404).json({ error: 'Control not found' });
    }

    res.json(control);
  } catch (error) {
    console.error('Error fetching SOC 2 control:', error);
    res.status(500).json({ error: 'Failed to fetch SOC 2 control' });
  }
});

// POST /api/soc2/controls - Create a new control
router.post('/controls', authorize(['org_admin', 'audit_manager']), async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      trustServiceCategory,
      criteriaCode,
      controlId,
      title,
      description,
      objectives,
      testProcedures,
      evidenceRequirements,
      evidenceFrequency,
      riskLevel,
      ownerId
    } = req.body;

    const control = await prisma.soc2Control.create({
      data: {
        organizationId: user.organizationId,
        trustServiceCategory,
        criteriaCode,
        controlId,
        title,
        description,
        objectives: objectives || [],
        testProcedures: testProcedures || [],
        evidenceRequirements: evidenceRequirements || [],
        evidenceFrequency: evidenceFrequency || 'monthly',
        riskLevel: riskLevel || 'medium',
        ownerId
      }
    });

    res.status(201).json(control);
  } catch (error) {
    console.error('Error creating SOC 2 control:', error);
    res.status(500).json({ error: 'Failed to create SOC 2 control' });
  }
});

// PUT /api/soc2/controls/:id - Update a control
router.put('/controls/:id', authorize(['org_admin', 'audit_manager']), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.soc2Control.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Control not found' });
    }

    const control = await prisma.soc2Control.update({
      where: { id },
      data: req.body
    });

    res.json(control);
  } catch (error) {
    console.error('Error updating SOC 2 control:', error);
    res.status(500).json({ error: 'Failed to update SOC 2 control' });
  }
});

// DELETE /api/soc2/controls/:id - Soft delete a control
router.delete('/controls/:id', authorize(['org_admin']), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const control = await prisma.soc2Control.updateMany({
      where: { id, organizationId: user.organizationId },
      data: { isActive: false }
    });

    if (control.count === 0) {
      return res.status(404).json({ error: 'Control not found' });
    }

    res.json({ message: 'Control deleted successfully' });
  } catch (error) {
    console.error('Error deleting SOC 2 control:', error);
    res.status(500).json({ error: 'Failed to delete SOC 2 control' });
  }
});

// POST /api/soc2/controls/seed - Seed default SOC 2 controls
router.post('/controls/seed', authorize(['org_admin']), async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    // Check if controls already exist
    const existingCount = await prisma.soc2Control.count({
      where: { organizationId }
    });

    if (existingCount > 0) {
      return res.status(400).json({ error: 'Controls already exist for this organization' });
    }

    // Default SOC 2 Trust Service Criteria controls
    const defaultControls = [
      // Security (CC - Common Criteria)
      { category: 'security', code: 'CC1.1', id: 'CC1.1-001', title: 'COSO Control Environment', description: 'The entity demonstrates a commitment to integrity and ethical values.' },
      { category: 'security', code: 'CC1.2', id: 'CC1.2-001', title: 'Board Independence', description: 'The board of directors demonstrates independence from management and exercises oversight.' },
      { category: 'security', code: 'CC1.3', id: 'CC1.3-001', title: 'Management Structure', description: 'Management establishes structures, reporting lines, and authorities.' },
      { category: 'security', code: 'CC1.4', id: 'CC1.4-001', title: 'Competency Commitment', description: 'The entity demonstrates a commitment to attract, develop, and retain competent individuals.' },
      { category: 'security', code: 'CC1.5', id: 'CC1.5-001', title: 'Accountability', description: 'The entity holds individuals accountable for their internal control responsibilities.' },
      { category: 'security', code: 'CC2.1', id: 'CC2.1-001', title: 'Internal Communication', description: 'The entity obtains or generates and uses relevant quality information.' },
      { category: 'security', code: 'CC2.2', id: 'CC2.2-001', title: 'External Communication', description: 'The entity internally communicates information necessary to support internal control.' },
      { category: 'security', code: 'CC2.3', id: 'CC2.3-001', title: 'External Parties', description: 'The entity communicates with external parties regarding matters affecting internal control.' },
      { category: 'security', code: 'CC3.1', id: 'CC3.1-001', title: 'Objectives Specification', description: 'The entity specifies objectives with sufficient clarity.' },
      { category: 'security', code: 'CC3.2', id: 'CC3.2-001', title: 'Risk Identification', description: 'The entity identifies risks to the achievement of its objectives.' },
      { category: 'security', code: 'CC3.3', id: 'CC3.3-001', title: 'Fraud Risk', description: 'The entity considers the potential for fraud in assessing risks.' },
      { category: 'security', code: 'CC3.4', id: 'CC3.4-001', title: 'Change Assessment', description: 'The entity identifies and assesses changes that could significantly impact internal control.' },
      { category: 'security', code: 'CC4.1', id: 'CC4.1-001', title: 'Control Selection', description: 'The entity selects and develops control activities that contribute to mitigation of risks.' },
      { category: 'security', code: 'CC4.2', id: 'CC4.2-001', title: 'Technology Controls', description: 'The entity selects and develops general control activities over technology.' },
      { category: 'security', code: 'CC5.1', id: 'CC5.1-001', title: 'Access Controls', description: 'The entity selects and develops control activities through policies.' },
      { category: 'security', code: 'CC5.2', id: 'CC5.2-001', title: 'Logical Access', description: 'Logical access security controls are implemented.' },
      { category: 'security', code: 'CC5.3', id: 'CC5.3-001', title: 'Physical Access', description: 'Physical access to facilities is restricted and monitored.' },
      { category: 'security', code: 'CC6.1', id: 'CC6.1-001', title: 'Logical Access Security', description: 'The entity implements logical access security software.' },
      { category: 'security', code: 'CC6.2', id: 'CC6.2-001', title: 'New Access Registration', description: 'New users are registered and authorized before system access is granted.' },
      { category: 'security', code: 'CC6.3', id: 'CC6.3-001', title: 'Access Removal', description: 'User access is removed when no longer required.' },
      { category: 'security', code: 'CC6.4', id: 'CC6.4-001', title: 'Access Review', description: 'User access is reviewed periodically.' },
      { category: 'security', code: 'CC6.5', id: 'CC6.5-001', title: 'Physical Security', description: 'Physical security measures are implemented for system components.' },
      { category: 'security', code: 'CC6.6', id: 'CC6.6-001', title: 'Transmission Security', description: 'Data transmitted outside the system boundary is protected.' },
      { category: 'security', code: 'CC6.7', id: 'CC6.7-001', title: 'Data Disposal', description: 'The entity restricts the transmission, movement, and removal of data.' },
      { category: 'security', code: 'CC6.8', id: 'CC6.8-001', title: 'Malware Protection', description: 'The entity implements controls to prevent or detect malware.' },
      { category: 'security', code: 'CC7.1', id: 'CC7.1-001', title: 'Security Monitoring', description: 'The entity monitors system components for anomalies.' },
      { category: 'security', code: 'CC7.2', id: 'CC7.2-001', title: 'Incident Detection', description: 'The entity detects security incidents.' },
      { category: 'security', code: 'CC7.3', id: 'CC7.3-001', title: 'Incident Response', description: 'The entity responds to identified security incidents.' },
      { category: 'security', code: 'CC7.4', id: 'CC7.4-001', title: 'Incident Recovery', description: 'The entity recovers from security incidents.' },
      { category: 'security', code: 'CC7.5', id: 'CC7.5-001', title: 'Incident Communication', description: 'The entity communicates information regarding security incidents.' },
      { category: 'security', code: 'CC8.1', id: 'CC8.1-001', title: 'Change Management', description: 'The entity authorizes, designs, develops, configures, documents, tests, approves, and implements changes.' },
      { category: 'security', code: 'CC9.1', id: 'CC9.1-001', title: 'Risk Mitigation', description: 'The entity identifies, selects, and develops risk mitigation activities.' },
      { category: 'security', code: 'CC9.2', id: 'CC9.2-001', title: 'Vendor Management', description: 'The entity assesses and manages risks associated with vendors and partners.' },

      // Availability
      { category: 'availability', code: 'A1.1', id: 'A1.1-001', title: 'Availability Commitment', description: 'The entity maintains availability commitments and requirements.' },
      { category: 'availability', code: 'A1.2', id: 'A1.2-001', title: 'Environmental Protection', description: 'The entity authorizes, designs, develops, and implements environmental protections.' },
      { category: 'availability', code: 'A1.3', id: 'A1.3-001', title: 'Recovery Testing', description: 'The entity tests recovery plan procedures.' },

      // Processing Integrity
      { category: 'processing_integrity', code: 'PI1.1', id: 'PI1.1-001', title: 'Processing Objectives', description: 'The entity obtains and documents processing objectives.' },
      { category: 'processing_integrity', code: 'PI1.2', id: 'PI1.2-001', title: 'Input Validation', description: 'The entity implements policies for authorization of inputs.' },
      { category: 'processing_integrity', code: 'PI1.3', id: 'PI1.3-001', title: 'Processing Accuracy', description: 'The entity implements policies for processing accuracy.' },
      { category: 'processing_integrity', code: 'PI1.4', id: 'PI1.4-001', title: 'Output Delivery', description: 'The entity implements policies to ensure outputs are complete and accurate.' },
      { category: 'processing_integrity', code: 'PI1.5', id: 'PI1.5-001', title: 'Error Handling', description: 'The entity implements procedures for handling detected processing errors.' },

      // Confidentiality
      { category: 'confidentiality', code: 'C1.1', id: 'C1.1-001', title: 'Confidential Information', description: 'The entity identifies and maintains confidential information.' },
      { category: 'confidentiality', code: 'C1.2', id: 'C1.2-001', title: 'Confidentiality Disposal', description: 'The entity disposes of confidential information in accordance with policies.' },

      // Privacy
      { category: 'privacy', code: 'P1.1', id: 'P1.1-001', title: 'Privacy Notice', description: 'The entity provides notice to data subjects about its privacy practices.' },
      { category: 'privacy', code: 'P2.1', id: 'P2.1-001', title: 'Privacy Choice', description: 'The entity communicates choices available regarding personal information.' },
      { category: 'privacy', code: 'P3.1', id: 'P3.1-001', title: 'Data Collection', description: 'Personal information is collected consistent with policies.' },
      { category: 'privacy', code: 'P3.2', id: 'P3.2-001', title: 'Consent Management', description: 'The entity obtains and documents consent for personal data processing.' },
      { category: 'privacy', code: 'P4.1', id: 'P4.1-001', title: 'Data Use', description: 'The entity limits the use of personal information.' },
      { category: 'privacy', code: 'P4.2', id: 'P4.2-001', title: 'Data Retention', description: 'The entity retains personal information consistent with policies.' },
      { category: 'privacy', code: 'P4.3', id: 'P4.3-001', title: 'Data Disposal Privacy', description: 'The entity securely disposes of personal information.' },
      { category: 'privacy', code: 'P5.1', id: 'P5.1-001', title: 'Data Access', description: 'The entity grants access to personal information upon request.' },
      { category: 'privacy', code: 'P5.2', id: 'P5.2-001', title: 'Data Correction', description: 'The entity corrects personal information upon request.' },
      { category: 'privacy', code: 'P6.1', id: 'P6.1-001', title: 'Third Party Disclosure', description: 'The entity discloses personal information to third parties consistent with policies.' },
      { category: 'privacy', code: 'P6.2', id: 'P6.2-001', title: 'Third Party Processing', description: 'The entity discloses personal information for third-party processing.' },
      { category: 'privacy', code: 'P7.1', id: 'P7.1-001', title: 'Data Quality', description: 'The entity collects and maintains accurate personal information.' },
      { category: 'privacy', code: 'P8.1', id: 'P8.1-001', title: 'Privacy Complaints', description: 'The entity implements a process for receiving privacy complaints.' }
    ];

    const createdControls = await prisma.soc2Control.createMany({
      data: defaultControls.map(control => ({
        organizationId,
        trustServiceCategory: control.category as any,
        criteriaCode: control.code,
        controlId: control.id,
        title: control.title,
        description: control.description,
        objectives: [],
        testProcedures: [],
        evidenceRequirements: [],
        evidenceFrequency: 'monthly',
        status: 'not_implemented',
        riskLevel: 'medium'
      }))
    });

    res.status(201).json({
      message: `Created ${createdControls.count} SOC 2 controls`,
      count: createdControls.count
    });
  } catch (error) {
    console.error('Error seeding SOC 2 controls:', error);
    res.status(500).json({ error: 'Failed to seed SOC 2 controls' });
  }
});

// ============================================================
// Evidence Collection
// ============================================================

// GET /api/soc2/controls/:controlId/evidence - Get evidence for a control
router.get('/controls/:controlId/evidence', async (req, res) => {
  try {
    const user = (req as any).user;
    const { controlId } = req.params;

    // Verify control belongs to user's org
    const control = await prisma.soc2Control.findFirst({
      where: { id: controlId, organizationId: user.organizationId }
    });

    if (!control) {
      return res.status(404).json({ error: 'Control not found' });
    }

    const evidence = await prisma.soc2EvidenceRecord.findMany({
      where: { soc2ControlId: controlId },
      orderBy: { collectedAt: 'desc' }
    });

    res.json(evidence);
  } catch (error) {
    console.error('Error fetching evidence:', error);
    res.status(500).json({ error: 'Failed to fetch evidence' });
  }
});

// POST /api/soc2/controls/:controlId/evidence - Add evidence for a control
router.post('/controls/:controlId/evidence', async (req, res) => {
  try {
    const user = (req as any).user;
    const { controlId } = req.params;
    const {
      title,
      description,
      evidenceType,
      collectionMethod,
      frequency,
      validFrom,
      validUntil,
      storageKey,
      fileSize,
      metadata,
      isAutomated,
      automationSource
    } = req.body;

    // Verify control belongs to user's org
    const control = await prisma.soc2Control.findFirst({
      where: { id: controlId, organizationId: user.organizationId }
    });

    if (!control) {
      return res.status(404).json({ error: 'Control not found' });
    }

    const evidence = await prisma.soc2EvidenceRecord.create({
      data: {
        soc2ControlId: controlId,
        title,
        description,
        evidenceType: evidenceType || 'document',
        collectionMethod: collectionMethod || 'manual',
        frequency: frequency || 'monthly',
        collectedAt: new Date(),
        validFrom: validFrom ? new Date(validFrom) : new Date(),
        validUntil: validUntil ? new Date(validUntil) : null,
        storageKey,
        fileSize,
        metadata: metadata || {},
        isAutomated: isAutomated || false,
        automationSource,
        collectedById: user.id
      }
    });

    res.status(201).json(evidence);
  } catch (error) {
    console.error('Error creating evidence:', error);
    res.status(500).json({ error: 'Failed to create evidence' });
  }
});

// ============================================================
// Test Executions
// ============================================================

// GET /api/soc2/controls/:controlId/tests - Get tests for a control
router.get('/controls/:controlId/tests', async (req, res) => {
  try {
    const user = (req as any).user;
    const { controlId } = req.params;

    const control = await prisma.soc2Control.findFirst({
      where: { id: controlId, organizationId: user.organizationId }
    });

    if (!control) {
      return res.status(404).json({ error: 'Control not found' });
    }

    const tests = await prisma.soc2TestExecution.findMany({
      where: { soc2ControlId: controlId },
      orderBy: { testedAt: 'desc' }
    });

    res.json(tests);
  } catch (error) {
    console.error('Error fetching tests:', error);
    res.status(500).json({ error: 'Failed to fetch tests' });
  }
});

// POST /api/soc2/controls/:controlId/tests - Add a test execution
router.post('/controls/:controlId/tests', authorize(['org_admin', 'audit_manager']), async (req, res) => {
  try {
    const user = (req as any).user;
    const { controlId } = req.params;
    const {
      testName,
      testProcedure,
      testType,
      result,
      sampleSize,
      populationSize,
      exceptionCount,
      findings,
      recommendations,
      evidenceRefs
    } = req.body;

    const control = await prisma.soc2Control.findFirst({
      where: { id: controlId, organizationId: user.organizationId }
    });

    if (!control) {
      return res.status(404).json({ error: 'Control not found' });
    }

    const test = await prisma.soc2TestExecution.create({
      data: {
        soc2ControlId: controlId,
        testName,
        testProcedure,
        testType: testType || 'inspection',
        result,
        sampleSize,
        populationSize,
        exceptionCount: exceptionCount || 0,
        findings,
        recommendations,
        evidenceRefs: evidenceRefs || [],
        testedById: user.id,
        testedAt: new Date()
      }
    });

    // Update control status based on test result
    let newStatus = control.status;
    if (result === 'passed') {
      newStatus = 'tested';
    } else if (result === 'failed') {
      newStatus = 'deficient';
    }

    await prisma.soc2Control.update({
      where: { id: controlId },
      data: {
        lastTestedAt: new Date(),
        lastTestResult: result,
        status: newStatus,
        // Set next test due date based on frequency
        nextTestDueAt: getNextTestDate(control.evidenceFrequency)
      }
    });

    // Create gap if test failed
    if (result === 'failed' || result === 'exception_noted') {
      await prisma.soc2Gap.create({
        data: {
          soc2ControlId: controlId,
          title: `Test failure: ${testName}`,
          description: findings || 'Test execution revealed control deficiency',
          gapType: 'operating_effectiveness',
          severity: result === 'failed' ? 'high' : 'medium',
          linkedTestId: test.id,
          status: 'open'
        }
      });
    }

    res.status(201).json(test);
  } catch (error) {
    console.error('Error creating test:', error);
    res.status(500).json({ error: 'Failed to create test' });
  }
});

// ============================================================
// Gap Analysis
// ============================================================

// GET /api/soc2/gaps - Get all gaps
router.get('/gaps', async (req, res) => {
  try {
    const user = (req as any).user;
    const { status, severity } = req.query;

    const where: any = { soc2Control: { organizationId: user.organizationId } };

    if (status) {
      where.status = status;
    }
    if (severity) {
      where.severity = severity;
    }

    const gaps = await prisma.soc2Gap.findMany({
      where,
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
      include: {
        soc2Control: {
          select: {
            criteriaCode: true,
            title: true,
            trustServiceCategory: true
          }
        }
      }
    });

    res.json(gaps);
  } catch (error) {
    console.error('Error fetching gaps:', error);
    res.status(500).json({ error: 'Failed to fetch gaps' });
  }
});

// GET /api/soc2/gaps/:id - Get a specific gap
router.get('/gaps/:id', async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const gap = await prisma.soc2Gap.findFirst({
      where: {
        id,
        soc2Control: { organizationId: user.organizationId }
      },
      include: {
        soc2Control: true
      }
    });

    if (!gap) {
      return res.status(404).json({ error: 'Gap not found' });
    }

    res.json(gap);
  } catch (error) {
    console.error('Error fetching gap:', error);
    res.status(500).json({ error: 'Failed to fetch gap' });
  }
});

// POST /api/soc2/gaps - Create a gap manually
router.post('/gaps', authorize(['org_admin', 'audit_manager']), async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      soc2ControlId,
      title,
      description,
      gapType,
      severity,
      impact,
      rootCause,
      remediationPlan,
      assignedToId,
      dueDate
    } = req.body;

    // Verify control belongs to user's org
    const control = await prisma.soc2Control.findFirst({
      where: { id: soc2ControlId, organizationId: user.organizationId }
    });

    if (!control) {
      return res.status(404).json({ error: 'Control not found' });
    }

    const gap = await prisma.soc2Gap.create({
      data: {
        soc2ControlId,
        title,
        description,
        gapType: gapType || 'operating_effectiveness',
        severity: severity || 'medium',
        impact,
        rootCause,
        remediationPlan,
        assignedToId,
        dueDate: dueDate ? new Date(dueDate) : null,
        status: 'open'
      }
    });

    res.status(201).json(gap);
  } catch (error) {
    console.error('Error creating gap:', error);
    res.status(500).json({ error: 'Failed to create gap' });
  }
});

// PUT /api/soc2/gaps/:id - Update a gap
router.put('/gaps/:id', authorize(['org_admin', 'audit_manager']), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.soc2Gap.findFirst({
      where: {
        id,
        soc2Control: { organizationId: user.organizationId }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Gap not found' });
    }

    const updates: any = { ...req.body };

    // Handle status transitions
    if (req.body.status === 'remediated' && existing.status !== 'remediated') {
      updates.remediatedAt = new Date();
    }
    if (req.body.status === 'closed' && existing.status !== 'closed') {
      updates.verifiedAt = new Date();
      updates.verifiedById = user.id;
    }

    const gap = await prisma.soc2Gap.update({
      where: { id },
      data: updates
    });

    res.json(gap);
  } catch (error) {
    console.error('Error updating gap:', error);
    res.status(500).json({ error: 'Failed to update gap' });
  }
});

// ============================================================
// Audit Periods
// ============================================================

// GET /api/soc2/audit-periods - Get all audit periods
router.get('/audit-periods', async (req, res) => {
  try {
    const user = (req as any).user;

    const periods = await prisma.soc2AuditPeriod.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { periodEnd: 'desc' }
    });

    res.json(periods);
  } catch (error) {
    console.error('Error fetching audit periods:', error);
    res.status(500).json({ error: 'Failed to fetch audit periods' });
  }
});

// POST /api/soc2/audit-periods - Create an audit period
router.post('/audit-periods', authorize(['org_admin', 'audit_manager']), async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      name,
      description,
      periodStart,
      periodEnd,
      auditType,
      auditorFirm,
      leadAuditor,
      trustCategories,
      scopeDescription,
      systemsInScope
    } = req.body;

    const period = await prisma.soc2AuditPeriod.create({
      data: {
        organizationId: user.organizationId,
        name,
        description,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodEnd),
        auditType: auditType || 'type2',
        auditorFirm,
        leadAuditor,
        trustCategories: trustCategories || ['security'],
        scopeDescription,
        systemsInScope: systemsInScope || [],
        status: 'planning'
      }
    });

    res.status(201).json(period);
  } catch (error) {
    console.error('Error creating audit period:', error);
    res.status(500).json({ error: 'Failed to create audit period' });
  }
});

// PUT /api/soc2/audit-periods/:id - Update an audit period
router.put('/audit-periods/:id', authorize(['org_admin', 'audit_manager']), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.soc2AuditPeriod.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Audit period not found' });
    }

    const period = await prisma.soc2AuditPeriod.update({
      where: { id },
      data: req.body
    });

    res.json(period);
  } catch (error) {
    console.error('Error updating audit period:', error);
    res.status(500).json({ error: 'Failed to update audit period' });
  }
});

// ============================================================
// Report Generation
// ============================================================

// GET /api/soc2/reports/summary - Get SOC 2 compliance summary report
router.get('/reports/summary', async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    // Get organization info
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, industry: true, country: true }
    });

    // Get all controls with stats
    const controls = await prisma.soc2Control.findMany({
      where: { organizationId, isActive: true },
      include: {
        _count: {
          select: {
            evidenceRecords: true,
            testResults: true,
            gaps: { where: { status: 'open' } }
          }
        }
      }
    });

    // Get gaps summary
    const gapsSummary = await prisma.soc2Gap.groupBy({
      by: ['severity', 'status'],
      where: { soc2Control: { organizationId } },
      _count: { id: true }
    });

    // Get test results summary
    const testsSummary = await prisma.soc2TestExecution.groupBy({
      by: ['result'],
      where: { soc2Control: { organizationId } },
      _count: { id: true }
    });

    // Get recent audit periods
    const auditPeriods = await prisma.soc2AuditPeriod.findMany({
      where: { organizationId },
      orderBy: { periodEnd: 'desc' },
      take: 3
    });

    // Calculate compliance metrics by category
    const categoryMetrics: Record<string, any> = {};
    const categories = ['security', 'availability', 'processing_integrity', 'confidentiality', 'privacy'];

    for (const category of categories) {
      const categoryControls = controls.filter(c => c.trustServiceCategory === category);
      const total = categoryControls.length;
      const implemented = categoryControls.filter(c => ['implemented', 'tested'].includes(c.status)).length;
      const tested = categoryControls.filter(c => c.status === 'tested').length;
      const deficient = categoryControls.filter(c => c.status === 'deficient').length;
      const openGaps = categoryControls.reduce((sum, c) => sum + c._count.gaps, 0);

      categoryMetrics[category] = {
        total,
        implemented,
        tested,
        deficient,
        openGaps,
        complianceRate: total > 0 ? ((implemented / total) * 100).toFixed(1) : 0
      };
    }

    // Overall metrics
    const totalControls = controls.length;
    const implementedControls = controls.filter(c => ['implemented', 'tested'].includes(c.status)).length;
    const testedControls = controls.filter(c => c.status === 'tested').length;
    const deficientControls = controls.filter(c => c.status === 'deficient').length;
    const totalOpenGaps = controls.reduce((sum, c) => sum + c._count.gaps, 0);

    res.json({
      organization,
      generatedAt: new Date().toISOString(),
      overallMetrics: {
        totalControls,
        implementedControls,
        testedControls,
        deficientControls,
        totalOpenGaps,
        overallComplianceRate: totalControls > 0 ? ((implementedControls / totalControls) * 100).toFixed(1) : 0
      },
      categoryMetrics,
      gapsSummary: gapsSummary.reduce((acc: any, item) => {
        if (!acc[item.severity]) acc[item.severity] = {};
        acc[item.severity][item.status] = item._count.id;
        return acc;
      }, {}),
      testsSummary: testsSummary.reduce((acc: any, item) => {
        acc[item.result] = item._count.id;
        return acc;
      }, {}),
      auditPeriods,
      controls: controls.map(c => ({
        id: c.id,
        criteriaCode: c.criteriaCode,
        title: c.title,
        category: c.trustServiceCategory,
        status: c.status,
        lastTestedAt: c.lastTestedAt,
        lastTestResult: c.lastTestResult,
        evidenceCount: c._count.evidenceRecords,
        openGaps: c._count.gaps
      }))
    });
  } catch (error) {
    console.error('Error generating SOC 2 report:', error);
    res.status(500).json({ error: 'Failed to generate SOC 2 report' });
  }
});

// Helper function to calculate next test date
function getNextTestDate(frequency: string): Date {
  const now = new Date();
  switch (frequency) {
    case 'continuous':
    case 'daily':
      return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    case 'weekly':
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    case 'monthly':
      return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    case 'quarterly':
      return new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
    case 'annually':
      return new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    default:
      return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  }
}

export default router;
