import { Request, Response, NextFunction } from 'express';
import { AiFeatureType } from '@prisma/client';
import prisma from '../utils/prisma';
import { aiUsageService } from '../services/aiUsageService';

// Extend Express Request to include AI credits info
declare global {
  namespace Express {
    interface Request {
      aiCredits?: {
        balance: number;
        estimatedCost: number;
        hasUnlimited: boolean;
        packageSlug: string;
      };
    }
  }
}

// Enterprise package slugs that have unlimited AI credits
const UNLIMITED_AI_PACKAGES = ['enterprise', 'enterprise-annual'];

// Default token estimates for different AI features
const DEFAULT_TOKEN_ESTIMATES: Record<AiFeatureType, { input: number; output: number }> = {
  scoring: { input: 2000, output: 500 },
  classification: { input: 1500, output: 300 },
  remediation: { input: 3000, output: 2000 },
  prediction: { input: 5000, output: 1000 },
  evidence_analysis: { input: 4000, output: 1500 },
  report_generation: { input: 2000, output: 5000 },
};

export interface RequireAICreditsOptions {
  feature: AiFeatureType;
  estimatedInputTokens?: number;
  estimatedOutputTokens?: number;
  model?: string;
}

/**
 * Middleware factory to check if organization has sufficient AI credits
 *
 * Usage:
 * router.post('/analyze', authenticate, requireAICredits({ feature: 'scoring' }), handler);
 */
export const requireAICredits = (options: RequireAICreditsOptions) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      const { feature, model = 'claude-sonnet-4' } = options;
      const estimatedInputTokens = options.estimatedInputTokens ?? DEFAULT_TOKEN_ESTIMATES[feature].input;
      const estimatedOutputTokens = options.estimatedOutputTokens ?? DEFAULT_TOKEN_ESTIMATES[feature].output;

      // Get organization with subscription and package info
      const organization = await prisma.organization.findUnique({
        where: { id: req.user.organizationId },
        select: {
          id: true,
          aiCreditsBalance: true,
          subscription: {
            select: {
              status: true,
              package: {
                select: {
                  slug: true,
                  aiFeatures: true,
                  monthlyAiCredits: true,
                },
              },
            },
          },
        },
      });

      if (!organization) {
        return res.status(404).json({ message: 'Organization not found' });
      }

      const packageSlug = organization.subscription?.package?.slug || 'essential';
      const hasUnlimited = UNLIMITED_AI_PACKAGES.includes(packageSlug);

      // Check if the feature is enabled for this package
      const aiFeatures = (organization.subscription?.package?.aiFeatures as string[]) || [];
      if (aiFeatures.length > 0 && !aiFeatures.includes(feature)) {
        return res.status(403).json({
          message: `AI ${feature} is not available on your current plan`,
          code: 'AI_FEATURE_NOT_AVAILABLE',
          feature,
          currentPlan: packageSlug,
          requiresUpgrade: true,
        });
      }

      // Calculate estimated credit cost
      const estimatedCredits = aiUsageService.estimateCredits(
        model,
        estimatedInputTokens,
        estimatedOutputTokens,
        feature
      );

      // Attach AI credits info to request for use in handlers
      req.aiCredits = {
        balance: organization.aiCreditsBalance,
        estimatedCost: estimatedCredits,
        hasUnlimited,
        packageSlug,
      };

      // Enterprise plans have unlimited AI credits
      if (hasUnlimited) {
        return next();
      }

      // Check if organization has sufficient credits
      if (organization.aiCreditsBalance < estimatedCredits) {
        return res.status(402).json({
          message: 'Insufficient AI credits',
          code: 'INSUFFICIENT_AI_CREDITS',
          currentBalance: organization.aiCreditsBalance,
          estimatedCost: estimatedCredits,
          shortfall: estimatedCredits - organization.aiCreditsBalance,
          purchaseUrl: '/settings/billing/credits',
        });
      }

      next();
    } catch (error) {
      console.error('AI credits middleware error:', error);
      return res.status(500).json({ message: 'Failed to verify AI credits' });
    }
  };
};

/**
 * Middleware to check AI credits without blocking (just attaches info to request)
 */
export const checkAICredits = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      return next();
    }

    const organization = await prisma.organization.findUnique({
      where: { id: req.user.organizationId },
      select: {
        aiCreditsBalance: true,
        subscription: {
          select: {
            package: {
              select: {
                slug: true,
                monthlyAiCredits: true,
              },
            },
          },
        },
      },
    });

    if (organization) {
      const packageSlug = organization.subscription?.package?.slug || 'essential';
      req.aiCredits = {
        balance: organization.aiCreditsBalance,
        estimatedCost: 0,
        hasUnlimited: UNLIMITED_AI_PACKAGES.includes(packageSlug),
        packageSlug,
      };
    }

    next();
  } catch (error) {
    console.error('Check AI credits error:', error);
    next();
  }
};

/**
 * Middleware to require a minimum credit balance before proceeding
 */
export const requireMinimumCredits = (minimumCredits: number) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      const organization = await prisma.organization.findUnique({
        where: { id: req.user.organizationId },
        select: {
          aiCreditsBalance: true,
          subscription: {
            select: {
              package: {
                select: { slug: true },
              },
            },
          },
        },
      });

      if (!organization) {
        return res.status(404).json({ message: 'Organization not found' });
      }

      const packageSlug = organization.subscription?.package?.slug || 'essential';

      // Enterprise plans bypass credit checks
      if (UNLIMITED_AI_PACKAGES.includes(packageSlug)) {
        return next();
      }

      if (organization.aiCreditsBalance < minimumCredits) {
        return res.status(402).json({
          message: 'Insufficient AI credits for this operation',
          code: 'INSUFFICIENT_AI_CREDITS',
          currentBalance: organization.aiCreditsBalance,
          requiredCredits: minimumCredits,
          shortfall: minimumCredits - organization.aiCreditsBalance,
          purchaseUrl: '/settings/billing/credits',
        });
      }

      next();
    } catch (error) {
      console.error('Minimum credits check error:', error);
      return res.status(500).json({ message: 'Failed to verify AI credits' });
    }
  };
};
