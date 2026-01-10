import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { aiPredictionService } from '../services/aiPredictionService';
import { PredictionSeverity, PredictionType } from '@prisma/client';

const router = Router();

// GET /api/predictions - Get predictions for the organization
router.get('/', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { includeResolved, severity, type } = req.query;

    const predictions = await aiPredictionService.getPredictions(
      req.user.organizationId,
      {
        includeResolved: includeResolved === 'true',
        severity: severity as PredictionSeverity | undefined,
        type: type as PredictionType | undefined,
      }
    );

    res.json({ predictions });
  } catch (error) {
    console.error('Get predictions error:', error);
    res.status(500).json({ message: 'Failed to get predictions' });
  }
});

// GET /api/predictions/summary - Get prediction summary for dashboard
router.get('/summary', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const summary = await aiPredictionService.getPredictionSummary(req.user.organizationId);
    res.json(summary);
  } catch (error) {
    console.error('Get prediction summary error:', error);
    res.status(500).json({ message: 'Failed to get prediction summary' });
  }
});

// POST /api/predictions/generate - Generate new predictions (typically called by cron job)
router.post('/generate', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    // First create a trend snapshot
    await aiPredictionService.createTrendSnapshot(req.user.organizationId);

    // Then generate predictions
    await aiPredictionService.generatePredictions(req.user.organizationId);

    res.json({ message: 'Predictions generated successfully' });
  } catch (error) {
    console.error('Generate predictions error:', error);
    res.status(500).json({ message: 'Failed to generate predictions' });
  }
});

// POST /api/predictions/:id/acknowledge - Acknowledge a prediction
router.post('/:id/acknowledge', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { id } = req.params;

    const prediction = await aiPredictionService.acknowledgePrediction(id, req.user.id);
    res.json({ prediction });
  } catch (error) {
    console.error('Acknowledge prediction error:', error);
    res.status(500).json({ message: 'Failed to acknowledge prediction' });
  }
});

// POST /api/predictions/:id/resolve - Mark a prediction as resolved
router.post('/:id/resolve', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { id } = req.params;

    const prediction = await aiPredictionService.resolvePrediction(id);
    res.json({ prediction });
  } catch (error) {
    console.error('Resolve prediction error:', error);
    res.status(500).json({ message: 'Failed to resolve prediction' });
  }
});

// GET /api/predictions/trends - Get risk trend data
router.get('/trends', authenticate, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const { days = '30' } = req.query;
    const trends = await aiPredictionService.getRiskTrends(
      req.user.organizationId,
      parseInt(days as string)
    );

    res.json({ trends });
  } catch (error) {
    console.error('Get trends error:', error);
    res.status(500).json({ message: 'Failed to get trends' });
  }
});

export default router;
