import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { remediationService } from '../services/remediationService';
import { RemediationStatus, RemediationPriority } from '@prisma/client';

const router = Router();

// GET /api/remediation - Get remediation plans for the organization
router.get('/', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { status, priority, auditId, riskId, includeCompleted } = req.query;

    const plans = await remediationService.getPlans(req.user.organizationId, {
      status: status as RemediationStatus | undefined,
      priority: priority as RemediationPriority | undefined,
      auditId: auditId as string | undefined,
      riskId: riskId as string | undefined,
      includeCompleted: includeCompleted === 'true',
    });

    res.json({ plans });
  } catch (error) {
    console.error('Get remediation plans error:', error);
    res.status(500).json({ message: 'Failed to get remediation plans' });
  }
});

// GET /api/remediation/summary - Get remediation summary for dashboard
router.get('/summary', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const summary = await remediationService.getSummary(req.user.organizationId);
    res.json(summary);
  } catch (error) {
    console.error('Get remediation summary error:', error);
    res.status(500).json({ message: 'Failed to get remediation summary' });
  }
});

// GET /api/remediation/effectiveness - Get effectiveness metrics
router.get('/effectiveness', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { days = '90' } = req.query;
    const metrics = await remediationService.getEffectivenessMetrics(
      req.user.organizationId,
      parseInt(days as string)
    );

    res.json(metrics);
  } catch (error) {
    console.error('Get effectiveness metrics error:', error);
    res.status(500).json({ message: 'Failed to get effectiveness metrics' });
  }
});

// GET /api/remediation/:id - Get a single remediation plan
router.get('/:id', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { id } = req.params;
    const plan = await remediationService.getPlan(id, req.user.organizationId);

    if (!plan) {
      return res.status(404).json({ message: 'Remediation plan not found' });
    }

    res.json({ plan });
  } catch (error) {
    console.error('Get remediation plan error:', error);
    res.status(500).json({ message: 'Failed to get remediation plan' });
  }
});

// POST /api/remediation/generate/audit/:auditId - Generate remediation for an audit
router.post('/generate/audit/:auditId', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { auditId } = req.params;

    await remediationService.generateForAudit(auditId, req.user.organizationId);

    const plans = await remediationService.getPlans(req.user.organizationId, {
      auditId,
      status: 'proposed',
    });

    res.json({ message: 'Remediation plans generated', plans });
  } catch (error) {
    console.error('Generate remediation error:', error);
    res.status(500).json({ message: 'Failed to generate remediation plans' });
  }
});

// POST /api/remediation/generate/risk/:riskId - Generate remediation for a risk
router.post('/generate/risk/:riskId', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { riskId } = req.params;

    await remediationService.generateForRisk(riskId, req.user.organizationId);

    const plans = await remediationService.getPlans(req.user.organizationId, {
      riskId,
      status: 'proposed',
    });

    res.json({ message: 'Remediation plan generated', plans });
  } catch (error) {
    console.error('Generate remediation error:', error);
    res.status(500).json({ message: 'Failed to generate remediation plan' });
  }
});

// POST /api/remediation/generate/prediction/:predictionId - Generate remediation for a prediction
router.post('/generate/prediction/:predictionId', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { predictionId } = req.params;

    await remediationService.generateForPrediction(predictionId, req.user.organizationId);

    res.json({ message: 'Remediation plan generated from prediction' });
  } catch (error) {
    console.error('Generate remediation error:', error);
    res.status(500).json({ message: 'Failed to generate remediation plan' });
  }
});

// POST /api/remediation/:id/accept - Accept a remediation plan
router.post('/:id/accept', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { id } = req.params;

    // Verify ownership
    const existing = await remediationService.getPlan(id, req.user.organizationId);
    if (!existing) {
      return res.status(404).json({ message: 'Remediation plan not found' });
    }

    const plan = await remediationService.acceptPlan(id, req.user.id);
    res.json({ plan });
  } catch (error) {
    console.error('Accept remediation error:', error);
    res.status(500).json({ message: 'Failed to accept remediation plan' });
  }
});

// POST /api/remediation/:id/start - Start working on a plan
router.post('/:id/start', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { id } = req.params;
    const { assigneeId } = req.body;

    // Verify ownership
    const existing = await remediationService.getPlan(id, req.user.organizationId);
    if (!existing) {
      return res.status(404).json({ message: 'Remediation plan not found' });
    }

    const plan = await remediationService.startPlan(id, assigneeId || req.user.id);
    res.json({ plan });
  } catch (error) {
    console.error('Start remediation error:', error);
    res.status(500).json({ message: 'Failed to start remediation plan' });
  }
});

// POST /api/remediation/:id/complete - Complete a remediation plan
router.post('/:id/complete', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { id } = req.params;
    const { effectivenessScore, effectivenessNotes } = req.body;

    // Verify ownership
    const existing = await remediationService.getPlan(id, req.user.organizationId);
    if (!existing) {
      return res.status(404).json({ message: 'Remediation plan not found' });
    }

    const plan = await remediationService.completePlan(
      id,
      req.user.id,
      effectivenessScore,
      effectivenessNotes
    );
    res.json({ plan });
  } catch (error) {
    console.error('Complete remediation error:', error);
    res.status(500).json({ message: 'Failed to complete remediation plan' });
  }
});

// POST /api/remediation/:id/reject - Reject a remediation plan
router.post('/:id/reject', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { id } = req.params;

    // Verify ownership
    const existing = await remediationService.getPlan(id, req.user.organizationId);
    if (!existing) {
      return res.status(404).json({ message: 'Remediation plan not found' });
    }

    const plan = await remediationService.rejectPlan(id);
    res.json({ plan });
  } catch (error) {
    console.error('Reject remediation error:', error);
    res.status(500).json({ message: 'Failed to reject remediation plan' });
  }
});

// POST /api/remediation/:id/defer - Defer a remediation plan
router.post('/:id/defer', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { id } = req.params;
    const { dueDate } = req.body;

    // Verify ownership
    const existing = await remediationService.getPlan(id, req.user.organizationId);
    if (!existing) {
      return res.status(404).json({ message: 'Remediation plan not found' });
    }

    const plan = await remediationService.deferPlan(id, dueDate ? new Date(dueDate) : undefined);
    res.json({ plan });
  } catch (error) {
    console.error('Defer remediation error:', error);
    res.status(500).json({ message: 'Failed to defer remediation plan' });
  }
});

export default router;
