import { Router, Request, Response } from 'express';
import { authenticateToken } from '../middleware/auth';
import evidenceClassificationService from '../services/evidenceClassificationService';
import prisma from '../utils/prisma';

const router = Router();

// Apply authentication to all routes
router.use(authenticateToken);

/**
 * POST /api/evidence-classification/classify/:evidenceId
 * Classify a single evidence file
 */
router.post('/classify/:evidenceId', async (req: Request, res: Response) => {
  try {
    const { evidenceId } = req.params;
    const user = (req as any).user;

    // Verify evidence belongs to user's organization
    const evidence = await prisma.evidenceFile.findFirst({
      where: {
        id: evidenceId,
        organizationId: user.organizationId,
      },
    });

    if (!evidence) {
      return res.status(404).json({ error: 'Evidence not found' });
    }

    const result = await evidenceClassificationService.classifyEvidence(evidenceId);
    res.json(result);
  } catch (error: any) {
    console.error('[EvidenceClassification] Classification error:', error);
    res.status(500).json({ error: error.message || 'Failed to classify evidence' });
  }
});

/**
 * POST /api/evidence-classification/classify-audit/:auditId
 * Classify all unclassified evidence for an audit
 */
router.post('/classify-audit/:auditId', async (req: Request, res: Response) => {
  try {
    const { auditId } = req.params;
    const user = (req as any).user;

    // Verify audit belongs to user's organization
    const audit = await prisma.audit.findFirst({
      where: {
        id: auditId,
        organizationId: user.organizationId,
      },
    });

    if (!audit) {
      return res.status(404).json({ error: 'Audit not found' });
    }

    const result = await evidenceClassificationService.classifyAuditEvidence(auditId);
    res.json(result);
  } catch (error: any) {
    console.error('[EvidenceClassification] Batch classification error:', error);
    res.status(500).json({ error: error.message || 'Failed to classify evidence' });
  }
});

/**
 * POST /api/evidence-classification/auto-tag/:evidenceId
 * Auto-tag evidence to controls
 */
router.post('/auto-tag/:evidenceId', async (req: Request, res: Response) => {
  try {
    const { evidenceId } = req.params;
    const user = (req as any).user;

    // Verify evidence belongs to user's organization
    const evidence = await prisma.evidenceFile.findFirst({
      where: {
        id: evidenceId,
        organizationId: user.organizationId,
      },
    });

    if (!evidence) {
      return res.status(404).json({ error: 'Evidence not found' });
    }

    // Classify first if not already classified
    if (!evidence.documentType) {
      await evidenceClassificationService.classifyEvidence(evidenceId);
    }

    const result = await evidenceClassificationService.autoTagToControls(evidenceId);
    res.json(result);
  } catch (error: any) {
    console.error('[EvidenceClassification] Auto-tag error:', error);
    res.status(500).json({ error: error.message || 'Failed to auto-tag evidence' });
  }
});

/**
 * POST /api/evidence-classification/check-duplicate/:evidenceId
 * Check if evidence is a duplicate
 */
router.post('/check-duplicate/:evidenceId', async (req: Request, res: Response) => {
  try {
    const { evidenceId } = req.params;
    const user = (req as any).user;

    // Verify evidence belongs to user's organization
    const evidence = await prisma.evidenceFile.findFirst({
      where: {
        id: evidenceId,
        organizationId: user.organizationId,
      },
    });

    if (!evidence) {
      return res.status(404).json({ error: 'Evidence not found' });
    }

    const result = await evidenceClassificationService.checkForDuplicates(evidenceId);
    res.json(result);
  } catch (error: any) {
    console.error('[EvidenceClassification] Duplicate check error:', error);
    res.status(500).json({ error: error.message || 'Failed to check for duplicates' });
  }
});

/**
 * GET /api/evidence-classification/gap-analysis/:auditId
 * Get evidence gap analysis for an audit
 */
router.get('/gap-analysis/:auditId', async (req: Request, res: Response) => {
  try {
    const { auditId } = req.params;
    const user = (req as any).user;

    // Verify audit belongs to user's organization
    const audit = await prisma.audit.findFirst({
      where: {
        id: auditId,
        organizationId: user.organizationId,
      },
    });

    if (!audit) {
      return res.status(404).json({ error: 'Audit not found' });
    }

    const result = await evidenceClassificationService.analyzeGaps(auditId);
    res.json(result);
  } catch (error: any) {
    console.error('[EvidenceClassification] Gap analysis error:', error);
    res.status(500).json({ error: error.message || 'Failed to analyze gaps' });
  }
});

/**
 * GET /api/evidence-classification/summary/:auditId
 * Get classification summary for an audit
 */
router.get('/summary/:auditId', async (req: Request, res: Response) => {
  try {
    const { auditId } = req.params;
    const user = (req as any).user;

    // Verify audit belongs to user's organization
    const audit = await prisma.audit.findFirst({
      where: {
        id: auditId,
        organizationId: user.organizationId,
      },
    });

    if (!audit) {
      return res.status(404).json({ error: 'Audit not found' });
    }

    const result = await evidenceClassificationService.getClassificationSummary(auditId);
    res.json(result);
  } catch (error: any) {
    console.error('[EvidenceClassification] Summary error:', error);
    res.status(500).json({ error: error.message || 'Failed to get summary' });
  }
});

/**
 * GET /api/evidence-classification/:evidenceId
 * Get classification details for a specific evidence file
 */
router.get('/:evidenceId', async (req: Request, res: Response) => {
  try {
    const { evidenceId } = req.params;
    const user = (req as any).user;

    const evidence = await prisma.evidenceFile.findFirst({
      where: {
        id: evidenceId,
        organizationId: user.organizationId,
      },
      select: {
        id: true,
        fileName: true,
        fileType: true,
        documentType: true,
        classificationConfidence: true,
        classifiedAt: true,
        autoTaggedControls: true,
        extractedKeywords: true,
        isDuplicate: true,
        duplicateOfId: true,
        classificationMetadata: true,
        controlLinks: {
          include: {
            control: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!evidence) {
      return res.status(404).json({ error: 'Evidence not found' });
    }

    res.json(evidence);
  } catch (error: any) {
    console.error('[EvidenceClassification] Get details error:', error);
    res.status(500).json({ error: error.message || 'Failed to get classification details' });
  }
});

export default router;
