import express from 'express';
import { prisma } from '../utils/prisma';
import { authenticateToken, authorize } from '../middleware/auth';

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// PCI-DSS 4.0 - 12 Main Requirements
const PCI_DSS_MAIN_REQUIREMENTS = [
  { number: '1', title: 'Install and Maintain Network Security Controls', category: 'Build and Maintain a Secure Network' },
  { number: '2', title: 'Apply Secure Configurations to All System Components', category: 'Build and Maintain a Secure Network' },
  { number: '3', title: 'Protect Stored Account Data', category: 'Protect Account Data' },
  { number: '4', title: 'Protect Cardholder Data with Strong Cryptography During Transmission', category: 'Protect Account Data' },
  { number: '5', title: 'Protect All Systems and Networks from Malicious Software', category: 'Maintain a Vulnerability Management Program' },
  { number: '6', title: 'Develop and Maintain Secure Systems and Software', category: 'Maintain a Vulnerability Management Program' },
  { number: '7', title: 'Restrict Access to System Components and Cardholder Data by Business Need to Know', category: 'Implement Strong Access Control Measures' },
  { number: '8', title: 'Identify Users and Authenticate Access to System Components', category: 'Implement Strong Access Control Measures' },
  { number: '9', title: 'Restrict Physical Access to Cardholder Data', category: 'Implement Strong Access Control Measures' },
  { number: '10', title: 'Log and Monitor All Access to System Components and Cardholder Data', category: 'Regularly Monitor and Test Networks' },
  { number: '11', title: 'Test Security of Systems and Networks Regularly', category: 'Regularly Monitor and Test Networks' },
  { number: '12', title: 'Support Information Security with Organizational Policies and Programs', category: 'Maintain an Information Security Policy' }
];

// SAQ Types and their applicable requirements
const SAQ_APPLICABLE_REQUIREMENTS: Record<string, string[]> = {
  'saq_a': ['2', '6', '8', '9', '12'],
  'saq_a_ep': ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  'saq_b': ['3', '4', '7', '9', '12'],
  'saq_b_ip': ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  'saq_c': ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  'saq_c_vt': ['2', '3', '4', '6', '7', '8', '9', '12'],
  'saq_d_merchant': ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  'saq_d_service_provider': ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  'roc': ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
};

// ============================================================
// Dashboard
// ============================================================

// GET /api/pcidss/dashboard - Get PCI-DSS dashboard metrics
router.get('/dashboard', async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    // Get or create dashboard metrics
    let metrics = await prisma.pciDssDashboardMetrics.findUnique({
      where: { organizationId }
    });

    // Get current year assessment
    const currentYear = new Date().getFullYear();
    const currentAssessment = await prisma.pciDssAssessment.findFirst({
      where: { organizationId, assessmentYear: currentYear },
      include: {
        requirements: {
          include: {
            requirement: true
          }
        },
        cdeAssets: true,
        networkSegments: true,
        aocDocument: true
      }
    });

    if (!metrics) {
      // Calculate metrics from scratch
      const [cdeAssetCount, networkSegmentCount] = await Promise.all([
        prisma.pciDssCdeAsset.count({
          where: { assessment: { organizationId } }
        }),
        prisma.pciDssNetworkSegment.count({
          where: { assessment: { organizationId } }
        })
      ]);

      let complianceStats = {
        total: 0,
        compliant: 0,
        nonCompliant: 0,
        inProgress: 0,
        notApplicable: 0
      };

      if (currentAssessment) {
        complianceStats = {
          total: currentAssessment.requirements.length,
          compliant: currentAssessment.requirements.filter(r => r.status === 'compliant').length,
          nonCompliant: currentAssessment.requirements.filter(r => r.status === 'non_compliant').length,
          inProgress: currentAssessment.requirements.filter(r => r.status === 'in_progress').length,
          notApplicable: currentAssessment.requirements.filter(r => r.status === 'not_applicable').length
        };
      }

      const compliancePercentage = complianceStats.total > 0
        ? Math.round((complianceStats.compliant / (complianceStats.total - complianceStats.notApplicable)) * 100)
        : 0;

      // Calculate status by category
      const statusByCategory: Record<string, { total: number; compliant: number }> = {};
      if (currentAssessment) {
        for (const result of currentAssessment.requirements) {
          const category = result.requirement.category;
          if (!statusByCategory[category]) {
            statusByCategory[category] = { total: 0, compliant: 0 };
          }
          statusByCategory[category].total++;
          if (result.status === 'compliant') {
            statusByCategory[category].compliant++;
          }
        }
      }

      metrics = await prisma.pciDssDashboardMetrics.create({
        data: {
          organizationId,
          currentAssessmentYear: currentYear,
          totalRequirements: complianceStats.total,
          compliantRequirements: complianceStats.compliant,
          nonCompliantRequirements: complianceStats.nonCompliant,
          inProgressRequirements: complianceStats.inProgress,
          notApplicableRequirements: complianceStats.notApplicable,
          compliancePercentage,
          cdeAssetCount,
          networkSegmentCount,
          statusByCategory
        }
      });
    }

    // Get recent assessment activity
    const recentResults = currentAssessment ? await prisma.pciDssRequirementResult.findMany({
      where: { assessmentId: currentAssessment.id },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      include: {
        requirement: {
          select: { requirementNumber: true, title: true }
        }
      }
    }) : [];

    // Get compliance by main requirement
    const complianceByRequirement: Record<string, { status: string; lastAssessed: Date | null }> = {};
    if (currentAssessment) {
      for (const result of currentAssessment.requirements) {
        if (result.requirement.isMainRequirement) {
          complianceByRequirement[result.requirement.requirementNumber] = {
            status: result.status,
            lastAssessed: result.assessedAt
          };
        }
      }
    }

    res.json({
      metrics,
      currentAssessment: currentAssessment ? {
        id: currentAssessment.id,
        assessmentYear: currentAssessment.assessmentYear,
        saqType: currentAssessment.saqType,
        status: currentAssessment.status,
        startDate: currentAssessment.startDate,
        targetCompletionDate: currentAssessment.targetCompletionDate,
        qsaName: currentAssessment.qsaName,
        qsaCompany: currentAssessment.qsaCompany,
        hasAoc: !!currentAssessment.aocDocument
      } : null,
      recentResults,
      complianceByRequirement,
      mainRequirements: PCI_DSS_MAIN_REQUIREMENTS
    });
  } catch (error) {
    console.error('Error fetching PCI-DSS dashboard:', error);
    res.status(500).json({ error: 'Failed to fetch PCI-DSS dashboard' });
  }
});

// POST /api/pcidss/dashboard/refresh - Refresh dashboard metrics
router.post('/dashboard/refresh', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;
    const currentYear = new Date().getFullYear();

    const currentAssessment = await prisma.pciDssAssessment.findFirst({
      where: { organizationId, assessmentYear: currentYear },
      include: {
        requirements: {
          include: { requirement: true }
        }
      }
    });

    const [cdeAssetCount, networkSegmentCount] = await Promise.all([
      prisma.pciDssCdeAsset.count({ where: { assessment: { organizationId } } }),
      prisma.pciDssNetworkSegment.count({ where: { assessment: { organizationId } } })
    ]);

    let complianceStats = { total: 0, compliant: 0, nonCompliant: 0, inProgress: 0, notApplicable: 0 };
    const statusByCategory: Record<string, { total: number; compliant: number }> = {};

    if (currentAssessment) {
      complianceStats = {
        total: currentAssessment.requirements.length,
        compliant: currentAssessment.requirements.filter(r => r.status === 'compliant').length,
        nonCompliant: currentAssessment.requirements.filter(r => r.status === 'non_compliant').length,
        inProgress: currentAssessment.requirements.filter(r => r.status === 'in_progress').length,
        notApplicable: currentAssessment.requirements.filter(r => r.status === 'not_applicable').length
      };

      for (const result of currentAssessment.requirements) {
        const category = result.requirement.category;
        if (!statusByCategory[category]) {
          statusByCategory[category] = { total: 0, compliant: 0 };
        }
        statusByCategory[category].total++;
        if (result.status === 'compliant') {
          statusByCategory[category].compliant++;
        }
      }
    }

    const compliancePercentage = complianceStats.total > 0
      ? Math.round((complianceStats.compliant / Math.max(1, complianceStats.total - complianceStats.notApplicable)) * 100)
      : 0;

    const metrics = await prisma.pciDssDashboardMetrics.upsert({
      where: { organizationId },
      update: {
        currentAssessmentYear: currentYear,
        totalRequirements: complianceStats.total,
        compliantRequirements: complianceStats.compliant,
        nonCompliantRequirements: complianceStats.nonCompliant,
        inProgressRequirements: complianceStats.inProgress,
        notApplicableRequirements: complianceStats.notApplicable,
        compliancePercentage,
        cdeAssetCount,
        networkSegmentCount,
        statusByCategory,
        lastUpdatedAt: new Date()
      },
      create: {
        organizationId,
        currentAssessmentYear: currentYear,
        totalRequirements: complianceStats.total,
        compliantRequirements: complianceStats.compliant,
        nonCompliantRequirements: complianceStats.nonCompliant,
        inProgressRequirements: complianceStats.inProgress,
        notApplicableRequirements: complianceStats.notApplicable,
        compliancePercentage,
        cdeAssetCount,
        networkSegmentCount,
        statusByCategory
      }
    });

    res.json({ message: 'Dashboard metrics refreshed', metrics });
  } catch (error) {
    console.error('Error refreshing PCI-DSS dashboard:', error);
    res.status(500).json({ error: 'Failed to refresh PCI-DSS dashboard' });
  }
});

// ============================================================
// Assessments
// ============================================================

// GET /api/pcidss/assessments - List all assessments
router.get('/assessments', async (req, res) => {
  try {
    const user = (req as any).user;

    const assessments = await prisma.pciDssAssessment.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { assessmentYear: 'desc' },
      include: {
        _count: {
          select: {
            requirements: true,
            cdeAssets: true,
            networkSegments: true
          }
        },
        aocDocument: {
          select: { id: true, generatedAt: true }
        }
      }
    });

    res.json(assessments);
  } catch (error) {
    console.error('Error fetching assessments:', error);
    res.status(500).json({ error: 'Failed to fetch assessments' });
  }
});

// GET /api/pcidss/assessments/:id - Get a specific assessment
router.get('/assessments/:id', async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        requirements: {
          include: {
            requirement: true,
            evidence: true
          },
          orderBy: { requirement: { requirementNumber: 'asc' } }
        },
        cdeAssets: { orderBy: { createdAt: 'desc' } },
        networkSegments: { orderBy: { createdAt: 'desc' } },
        aocDocument: true
      }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    res.json(assessment);
  } catch (error) {
    console.error('Error fetching assessment:', error);
    res.status(500).json({ error: 'Failed to fetch assessment' });
  }
});

// POST /api/pcidss/assessments - Create a new assessment
router.post('/assessments', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      assessmentYear,
      saqType,
      startDate,
      targetCompletionDate,
      qsaName,
      qsaCompany,
      notes
    } = req.body;

    // Check for existing assessment for this year
    const existing = await prisma.pciDssAssessment.findFirst({
      where: { organizationId: user.organizationId, assessmentYear }
    });

    if (existing) {
      return res.status(400).json({ error: 'Assessment for this year already exists' });
    }

    // Create the assessment
    const assessment = await prisma.pciDssAssessment.create({
      data: {
        organizationId: user.organizationId,
        assessmentYear,
        saqType,
        startDate: new Date(startDate),
        targetCompletionDate: targetCompletionDate ? new Date(targetCompletionDate) : null,
        qsaName,
        qsaCompany,
        notes,
        status: 'draft'
      }
    });

    // Seed the main requirements for this assessment
    const applicableRequirements = SAQ_APPLICABLE_REQUIREMENTS[saqType] || [];

    // First, ensure requirements exist in the database
    for (const mainReq of PCI_DSS_MAIN_REQUIREMENTS) {
      const existingReq = await prisma.pciDssRequirement.findFirst({
        where: { requirementNumber: mainReq.number, version: '4.0' }
      });

      if (!existingReq) {
        await prisma.pciDssRequirement.create({
          data: {
            requirementNumber: mainReq.number,
            title: mainReq.title,
            description: mainReq.title,
            category: mainReq.category,
            isMainRequirement: true,
            applicableSaqTypes: Object.entries(SAQ_APPLICABLE_REQUIREMENTS)
              .filter(([_, reqs]) => reqs.includes(mainReq.number))
              .map(([type]) => type),
            version: '4.0'
          }
        });
      }
    }

    // Create requirement results for applicable requirements
    const requirements = await prisma.pciDssRequirement.findMany({
      where: { version: '4.0', isMainRequirement: true }
    });

    for (const req of requirements) {
      const isApplicable = applicableRequirements.includes(req.requirementNumber);

      await prisma.pciDssRequirementResult.create({
        data: {
          assessmentId: assessment.id,
          requirementId: req.id,
          status: isApplicable ? 'not_started' : 'not_applicable',
          notApplicableReason: !isApplicable ? `Not required for ${saqType} assessment` : null
        }
      });
    }

    // Fetch the assessment with requirements
    const fullAssessment = await prisma.pciDssAssessment.findUnique({
      where: { id: assessment.id },
      include: {
        requirements: {
          include: { requirement: true }
        }
      }
    });

    res.status(201).json(fullAssessment);
  } catch (error) {
    console.error('Error creating assessment:', error);
    res.status(500).json({ error: 'Failed to create assessment' });
  }
});

// PUT /api/pcidss/assessments/:id - Update an assessment
router.put('/assessments/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.pciDssAssessment.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const updates: any = { ...req.body };
    if (updates.startDate) updates.startDate = new Date(updates.startDate);
    if (updates.targetCompletionDate) updates.targetCompletionDate = new Date(updates.targetCompletionDate);
    if (updates.completedDate) updates.completedDate = new Date(updates.completedDate);

    const assessment = await prisma.pciDssAssessment.update({
      where: { id },
      data: updates
    });

    res.json(assessment);
  } catch (error) {
    console.error('Error updating assessment:', error);
    res.status(500).json({ error: 'Failed to update assessment' });
  }
});

// ============================================================
// Requirements
// ============================================================

// GET /api/pcidss/requirements - Get all requirements (master list)
router.get('/requirements', async (req, res) => {
  try {
    const { version, mainOnly } = req.query;

    const where: any = {};
    if (version) where.version = version;
    if (mainOnly === 'true') where.isMainRequirement = true;

    const requirements = await prisma.pciDssRequirement.findMany({
      where,
      orderBy: { requirementNumber: 'asc' },
      include: {
        childRequirements: {
          orderBy: { requirementNumber: 'asc' }
        }
      }
    });

    res.json(requirements);
  } catch (error) {
    console.error('Error fetching requirements:', error);
    res.status(500).json({ error: 'Failed to fetch requirements' });
  }
});

// GET /api/pcidss/assessments/:assessmentId/requirements - Get assessment requirements
router.get('/assessments/:assessmentId/requirements', async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId } = req.params;
    const { status, category } = req.query;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const where: any = { assessmentId };
    if (status) where.status = status;

    const results = await prisma.pciDssRequirementResult.findMany({
      where,
      include: {
        requirement: true,
        evidence: true
      },
      orderBy: { requirement: { requirementNumber: 'asc' } }
    });

    // Filter by category if specified
    const filtered = category
      ? results.filter(r => r.requirement.category === category)
      : results;

    res.json(filtered);
  } catch (error) {
    console.error('Error fetching assessment requirements:', error);
    res.status(500).json({ error: 'Failed to fetch assessment requirements' });
  }
});

// PUT /api/pcidss/assessments/:assessmentId/requirements/:requirementId - Update requirement result
router.put('/assessments/:assessmentId/requirements/:requirementId', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId, requirementId } = req.params;
    const {
      status,
      implementationNotes,
      evidenceDescription,
      compensatingControls,
      notApplicableReason
    } = req.body;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const result = await prisma.pciDssRequirementResult.update({
      where: { assessmentId_requirementId: { assessmentId, requirementId } },
      data: {
        status,
        implementationNotes,
        evidenceDescription,
        compensatingControls,
        notApplicableReason,
        assessedById: user.id,
        assessedAt: new Date()
      },
      include: {
        requirement: true,
        evidence: true
      }
    });

    res.json(result);
  } catch (error) {
    console.error('Error updating requirement result:', error);
    res.status(500).json({ error: 'Failed to update requirement result' });
  }
});

// ============================================================
// Evidence
// ============================================================

// POST /api/pcidss/requirements/:resultId/evidence - Add evidence
router.post('/requirements/:resultId/evidence', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { resultId } = req.params;
    const { title, description, evidenceType, fileName, fileUrl } = req.body;

    // Verify the result belongs to user's org
    const result = await prisma.pciDssRequirementResult.findFirst({
      where: {
        id: resultId,
        assessment: { organizationId: user.organizationId }
      }
    });

    if (!result) {
      return res.status(404).json({ error: 'Requirement result not found' });
    }

    const evidence = await prisma.pciDssEvidence.create({
      data: {
        requirementResultId: resultId,
        title,
        description,
        evidenceType,
        fileName,
        fileUrl,
        uploadedById: user.id
      }
    });

    res.status(201).json(evidence);
  } catch (error) {
    console.error('Error adding evidence:', error);
    res.status(500).json({ error: 'Failed to add evidence' });
  }
});

// DELETE /api/pcidss/evidence/:id - Delete evidence
router.delete('/evidence/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const evidence = await prisma.pciDssEvidence.findFirst({
      where: {
        id,
        requirementResult: {
          assessment: { organizationId: user.organizationId }
        }
      }
    });

    if (!evidence) {
      return res.status(404).json({ error: 'Evidence not found' });
    }

    await prisma.pciDssEvidence.delete({ where: { id } });

    res.json({ message: 'Evidence deleted' });
  } catch (error) {
    console.error('Error deleting evidence:', error);
    res.status(500).json({ error: 'Failed to delete evidence' });
  }
});

// ============================================================
// CDE Assets (Cardholder Data Environment)
// ============================================================

// GET /api/pcidss/assessments/:assessmentId/cde-assets - List CDE assets
router.get('/assessments/:assessmentId/cde-assets', async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId } = req.params;
    const { inScope, assetType } = req.query;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const where: any = { assessmentId };
    if (inScope !== undefined) where.inScope = inScope === 'true';
    if (assetType) where.assetType = assetType;

    const assets = await prisma.pciDssCdeAsset.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    res.json(assets);
  } catch (error) {
    console.error('Error fetching CDE assets:', error);
    res.status(500).json({ error: 'Failed to fetch CDE assets' });
  }
});

// POST /api/pcidss/assessments/:assessmentId/cde-assets - Create CDE asset
router.post('/assessments/:assessmentId/cde-assets', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId } = req.params;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const asset = await prisma.pciDssCdeAsset.create({
      data: {
        assessmentId,
        ...req.body,
        dataTypes: req.body.dataTypes || []
      }
    });

    res.status(201).json(asset);
  } catch (error) {
    console.error('Error creating CDE asset:', error);
    res.status(500).json({ error: 'Failed to create CDE asset' });
  }
});

// PUT /api/pcidss/cde-assets/:id - Update CDE asset
router.put('/cde-assets/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.pciDssCdeAsset.findFirst({
      where: {
        id,
        assessment: { organizationId: user.organizationId }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'CDE asset not found' });
    }

    const asset = await prisma.pciDssCdeAsset.update({
      where: { id },
      data: req.body
    });

    res.json(asset);
  } catch (error) {
    console.error('Error updating CDE asset:', error);
    res.status(500).json({ error: 'Failed to update CDE asset' });
  }
});

// DELETE /api/pcidss/cde-assets/:id - Delete CDE asset
router.delete('/cde-assets/:id', authorize('org_admin'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.pciDssCdeAsset.findFirst({
      where: {
        id,
        assessment: { organizationId: user.organizationId }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'CDE asset not found' });
    }

    await prisma.pciDssCdeAsset.delete({ where: { id } });

    res.json({ message: 'CDE asset deleted' });
  } catch (error) {
    console.error('Error deleting CDE asset:', error);
    res.status(500).json({ error: 'Failed to delete CDE asset' });
  }
});

// ============================================================
// Network Segmentation
// ============================================================

// GET /api/pcidss/assessments/:assessmentId/network-segments - List network segments
router.get('/assessments/:assessmentId/network-segments', async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId } = req.params;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const segments = await prisma.pciDssNetworkSegment.findMany({
      where: { assessmentId },
      orderBy: { createdAt: 'desc' }
    });

    res.json(segments);
  } catch (error) {
    console.error('Error fetching network segments:', error);
    res.status(500).json({ error: 'Failed to fetch network segments' });
  }
});

// POST /api/pcidss/assessments/:assessmentId/network-segments - Create network segment
router.post('/assessments/:assessmentId/network-segments', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId } = req.params;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const segment = await prisma.pciDssNetworkSegment.create({
      data: {
        assessmentId,
        ...req.body,
        connectedSegments: req.body.connectedSegments || [],
        firewallRules: req.body.firewallRules || [],
        penetrationTestDate: req.body.penetrationTestDate ? new Date(req.body.penetrationTestDate) : null
      }
    });

    res.status(201).json(segment);
  } catch (error) {
    console.error('Error creating network segment:', error);
    res.status(500).json({ error: 'Failed to create network segment' });
  }
});

// PUT /api/pcidss/network-segments/:id - Update network segment
router.put('/network-segments/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.pciDssNetworkSegment.findFirst({
      where: {
        id,
        assessment: { organizationId: user.organizationId }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Network segment not found' });
    }

    const updates: any = { ...req.body };
    if (updates.penetrationTestDate) updates.penetrationTestDate = new Date(updates.penetrationTestDate);

    const segment = await prisma.pciDssNetworkSegment.update({
      where: { id },
      data: updates
    });

    res.json(segment);
  } catch (error) {
    console.error('Error updating network segment:', error);
    res.status(500).json({ error: 'Failed to update network segment' });
  }
});

// DELETE /api/pcidss/network-segments/:id - Delete network segment
router.delete('/network-segments/:id', authorize('org_admin'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.pciDssNetworkSegment.findFirst({
      where: {
        id,
        assessment: { organizationId: user.organizationId }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Network segment not found' });
    }

    await prisma.pciDssNetworkSegment.delete({ where: { id } });

    res.json({ message: 'Network segment deleted' });
  } catch (error) {
    console.error('Error deleting network segment:', error);
    res.status(500).json({ error: 'Failed to delete network segment' });
  }
});

// ============================================================
// AOC Generation (Attestation of Compliance)
// ============================================================

// GET /api/pcidss/assessments/:assessmentId/aoc - Get AOC document
router.get('/assessments/:assessmentId/aoc', async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId } = req.params;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId },
      include: { aocDocument: true }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    if (!assessment.aocDocument) {
      return res.status(404).json({ error: 'AOC document not found' });
    }

    res.json(assessment.aocDocument);
  } catch (error) {
    console.error('Error fetching AOC:', error);
    res.status(500).json({ error: 'Failed to fetch AOC' });
  }
});

// POST /api/pcidss/assessments/:assessmentId/aoc - Create/Update AOC
router.post('/assessments/:assessmentId/aoc', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId } = req.params;
    const {
      merchantName,
      merchantDba,
      merchantAddress,
      merchantUrl,
      merchantContact,
      merchantEmail,
      merchantPhone,
      acquirerName,
      paymentBrands,
      transactionVolume,
      businessDescription,
      serviceProviders
    } = req.body;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const aoc = await prisma.pciDssAoc.upsert({
      where: { assessmentId },
      update: {
        merchantName,
        merchantDba,
        merchantAddress,
        merchantUrl,
        merchantContact,
        merchantEmail,
        merchantPhone,
        acquirerName,
        paymentBrands: paymentBrands || [],
        transactionVolume,
        businessDescription,
        serviceProviders: serviceProviders || []
      },
      create: {
        assessmentId,
        merchantName,
        merchantDba,
        merchantAddress,
        merchantUrl,
        merchantContact,
        merchantEmail,
        merchantPhone,
        acquirerName,
        paymentBrands: paymentBrands || [],
        transactionVolume,
        businessDescription,
        serviceProviders: serviceProviders || []
      }
    });

    res.status(201).json(aoc);
  } catch (error) {
    console.error('Error creating/updating AOC:', error);
    res.status(500).json({ error: 'Failed to create/update AOC' });
  }
});

// POST /api/pcidss/assessments/:assessmentId/aoc/sign - Sign AOC
router.post('/assessments/:assessmentId/aoc/sign', authorize('org_admin'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { assessmentId } = req.params;
    const { executiveSignature } = req.body;

    const assessment = await prisma.pciDssAssessment.findFirst({
      where: { id: assessmentId, organizationId: user.organizationId },
      include: { aocDocument: true }
    });

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    if (!assessment.aocDocument) {
      return res.status(400).json({ error: 'AOC document must be created first' });
    }

    const aoc = await prisma.pciDssAoc.update({
      where: { assessmentId },
      data: {
        executiveSignature,
        signatureDate: new Date(),
        generatedAt: new Date()
      }
    });

    // Update assessment status
    await prisma.pciDssAssessment.update({
      where: { id: assessmentId },
      data: {
        status: 'completed',
        completedDate: new Date()
      }
    });

    res.json(aoc);
  } catch (error) {
    console.error('Error signing AOC:', error);
    res.status(500).json({ error: 'Failed to sign AOC' });
  }
});

// ============================================================
// SAQ Wizard
// ============================================================

// GET /api/pcidss/saq-wizard - Get SAQ type recommendation
router.get('/saq-wizard', async (req, res) => {
  try {
    // Return questionnaire for determining SAQ type
    const questions = [
      {
        id: 'card_present',
        question: 'Do you accept card-present (face-to-face) payments?',
        type: 'boolean'
      },
      {
        id: 'card_not_present',
        question: 'Do you accept card-not-present (e-commerce, mail order, telephone order) payments?',
        type: 'boolean'
      },
      {
        id: 'stores_card_data',
        question: 'Do you store cardholder data electronically?',
        type: 'boolean'
      },
      {
        id: 'processes_card_data',
        question: 'Do you process cardholder data on your systems?',
        type: 'boolean'
      },
      {
        id: 'ecommerce_redirect',
        question: 'For e-commerce, do you fully redirect customers to a third-party payment processor?',
        type: 'boolean'
      },
      {
        id: 'iframe_embed',
        question: 'Do you use an iframe to embed payment forms from a third-party?',
        type: 'boolean'
      },
      {
        id: 'standalone_terminal',
        question: 'Do you use standalone dial-out payment terminals?',
        type: 'boolean'
      },
      {
        id: 'ip_connected_terminal',
        question: 'Do you use IP-connected payment terminals?',
        type: 'boolean'
      },
      {
        id: 'virtual_terminal',
        question: 'Do you use a web-based virtual terminal for manual key entry?',
        type: 'boolean'
      },
      {
        id: 'service_provider',
        question: 'Are you a service provider that stores, processes, or transmits cardholder data on behalf of other entities?',
        type: 'boolean'
      }
    ];

    const saqTypes = [
      {
        type: 'saq_a',
        name: 'SAQ A',
        description: 'Card-not-present merchants (e-commerce/mail/telephone order) that fully outsource all cardholder data functions',
        applicableWhen: 'No electronic storage, processing, or transmission of cardholder data'
      },
      {
        type: 'saq_a_ep',
        name: 'SAQ A-EP',
        description: 'E-commerce merchants who partially outsource payment processing (website controls redirect)',
        applicableWhen: 'Website controls redirect to payment processor but no direct card data handling'
      },
      {
        type: 'saq_b',
        name: 'SAQ B',
        description: 'Merchants using imprint machines or standalone dial-out terminals only',
        applicableWhen: 'No electronic cardholder data storage, dial-out terminals only'
      },
      {
        type: 'saq_b_ip',
        name: 'SAQ B-IP',
        description: 'Merchants using IP-connected point-of-interaction terminals',
        applicableWhen: 'IP-connected terminals with no electronic cardholder data storage'
      },
      {
        type: 'saq_c',
        name: 'SAQ C',
        description: 'Merchants with payment application systems connected to the Internet',
        applicableWhen: 'Payment application connected to Internet, no electronic cardholder data storage'
      },
      {
        type: 'saq_c_vt',
        name: 'SAQ C-VT',
        description: 'Merchants using web-based virtual terminals',
        applicableWhen: 'Virtual terminal on isolated computer, no electronic cardholder data storage'
      },
      {
        type: 'saq_d_merchant',
        name: 'SAQ D - Merchant',
        description: 'All other merchants not included in above SAQ types',
        applicableWhen: 'Does not meet criteria for other SAQ types'
      },
      {
        type: 'saq_d_service_provider',
        name: 'SAQ D - Service Provider',
        description: 'Service providers handling cardholder data',
        applicableWhen: 'Service provider storing, processing, or transmitting cardholder data'
      },
      {
        type: 'roc',
        name: 'Report on Compliance (ROC)',
        description: 'Full PCI DSS assessment required for Level 1 merchants/service providers',
        applicableWhen: 'High transaction volume or required by acquirer'
      }
    ];

    res.json({ questions, saqTypes });
  } catch (error) {
    console.error('Error fetching SAQ wizard:', error);
    res.status(500).json({ error: 'Failed to fetch SAQ wizard' });
  }
});

// POST /api/pcidss/saq-wizard/recommend - Get SAQ recommendation based on answers
router.post('/saq-wizard/recommend', async (req, res) => {
  try {
    const answers = req.body;

    let recommendation = 'saq_d_merchant';
    let reasoning: string[] = [];

    // Service provider check
    if (answers.service_provider) {
      recommendation = 'saq_d_service_provider';
      reasoning.push('You are a service provider handling cardholder data');
      return res.json({ recommendation, reasoning, confidence: 'high' });
    }

    // Stores or processes card data
    if (answers.stores_card_data) {
      recommendation = 'saq_d_merchant';
      reasoning.push('You store cardholder data electronically');
      return res.json({ recommendation, reasoning, confidence: 'high' });
    }

    // E-commerce only with full redirect
    if (answers.card_not_present && !answers.card_present && answers.ecommerce_redirect) {
      recommendation = 'saq_a';
      reasoning.push('E-commerce only with full redirect to third-party');
      return res.json({ recommendation, reasoning, confidence: 'high' });
    }

    // E-commerce with iframe
    if (answers.card_not_present && !answers.card_present && answers.iframe_embed) {
      recommendation = 'saq_a_ep';
      reasoning.push('E-commerce with embedded iframe payment form');
      return res.json({ recommendation, reasoning, confidence: 'high' });
    }

    // Standalone dial-out terminals
    if (answers.standalone_terminal && !answers.ip_connected_terminal && !answers.card_not_present) {
      recommendation = 'saq_b';
      reasoning.push('Using standalone dial-out terminals only');
      return res.json({ recommendation, reasoning, confidence: 'high' });
    }

    // IP-connected terminals
    if (answers.ip_connected_terminal && !answers.processes_card_data) {
      recommendation = 'saq_b_ip';
      reasoning.push('Using IP-connected payment terminals');
      return res.json({ recommendation, reasoning, confidence: 'medium' });
    }

    // Virtual terminal
    if (answers.virtual_terminal && !answers.stores_card_data && !answers.processes_card_data) {
      recommendation = 'saq_c_vt';
      reasoning.push('Using web-based virtual terminal');
      return res.json({ recommendation, reasoning, confidence: 'medium' });
    }

    // Payment application connected to internet
    if (answers.processes_card_data && !answers.stores_card_data) {
      recommendation = 'saq_c';
      reasoning.push('Payment application connected to Internet');
      return res.json({ recommendation, reasoning, confidence: 'medium' });
    }

    // Default to SAQ D
    reasoning.push('Does not meet criteria for simplified SAQ types');
    res.json({ recommendation, reasoning, confidence: 'low' });
  } catch (error) {
    console.error('Error getting SAQ recommendation:', error);
    res.status(500).json({ error: 'Failed to get SAQ recommendation' });
  }
});

export default router;
