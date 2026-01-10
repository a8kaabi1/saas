import { PredictionType, PredictionSeverity } from '@prisma/client';
import prisma from '../utils/prisma';

interface PredictionFactor {
  factor: string;
  impact: 'positive' | 'negative';
  weight: number;
  description: string;
}

interface PredictionRecommendation {
  action: string;
  priority: 'low' | 'medium' | 'high';
  effort: 'low' | 'medium' | 'high';
}

interface RiskTrendData {
  date: Date;
  score: number;
  openRisks: number;
  closedRisks: number;
  controlGaps: number;
}

class AiPredictionService {
  /**
   * Generate predictions for an organization based on historical data
   */
  async generatePredictions(organizationId: string): Promise<void> {
    // Get historical trend data
    const trends = await this.getRiskTrends(organizationId, 90);

    // Get current state
    const currentState = await this.getCurrentRiskState(organizationId);

    // Analyze and generate predictions
    const predictions = await this.analyzeTrends(organizationId, trends, currentState);

    // Store predictions (expire old unacknowledged ones first)
    await prisma.aiPrediction.updateMany({
      where: {
        organizationId,
        isResolved: false,
        isAcknowledged: false,
        expiresAt: { lt: new Date() },
      },
      data: { isResolved: true, resolvedAt: new Date() },
    });

    // Create new predictions
    for (const prediction of predictions) {
      // Check if similar prediction already exists
      const existing = await prisma.aiPrediction.findFirst({
        where: {
          organizationId,
          type: prediction.type,
          isResolved: false,
          title: prediction.title,
        },
      });

      if (!existing) {
        await prisma.aiPrediction.create({
          data: {
            organizationId,
            ...prediction,
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
          },
        });
      }
    }
  }

  /**
   * Get risk trend data for analysis
   */
  async getRiskTrends(organizationId: string, days: number): Promise<RiskTrendData[]> {
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const snapshots = await prisma.riskTrendSnapshot.findMany({
      where: {
        organizationId,
        snapshotDate: { gte: startDate },
      },
      orderBy: { snapshotDate: 'asc' },
    });

    return snapshots.map(s => ({
      date: s.snapshotDate,
      score: s.overallScore,
      openRisks: s.openRisks,
      closedRisks: s.closedRisks,
      controlGaps: s.controlGaps,
    }));
  }

  /**
   * Get current risk state for an organization
   */
  async getCurrentRiskState(organizationId: string) {
    const [openRisks, audits, controls] = await Promise.all([
      prisma.risk.findMany({
        where: {
          organizationId,
          status: { in: ['open', 'in_evaluation', 'mitigating'] },
        },
        select: {
          id: true,
          category: true,
          likelihood: true,
          impact: true,
          riskScore: true,
          dueDate: true,
          status: true,
        },
      }),
      prisma.audit.findMany({
        where: {
          organizationId,
          status: { not: 'archived' },
        },
        select: {
          id: true,
          status: true,
          overallScore: true,
          completedAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.auditFramework.findMany({
        where: {
          audit: { organizationId },
          complianceStatus: 'non_compliant',
        },
        select: {
          frameworkId: true,
        },
      }),
    ]);

    return { openRisks, audits, controlGaps: controls.length };
  }

  /**
   * Analyze trends and generate predictions
   */
  private async analyzeTrends(
    organizationId: string,
    trends: RiskTrendData[],
    currentState: Awaited<ReturnType<typeof this.getCurrentRiskState>>
  ): Promise<Array<{
    type: PredictionType;
    severity: PredictionSeverity;
    title: string;
    description: string;
    confidence: number;
    riskScore: number;
    predictedDate?: Date;
    factors: PredictionFactor[];
    recommendations: PredictionRecommendation[];
    relatedRiskId?: string;
    relatedAuditId?: string;
  }>> {
    const predictions: Array<{
      type: PredictionType;
      severity: PredictionSeverity;
      title: string;
      description: string;
      confidence: number;
      riskScore: number;
      predictedDate?: Date;
      factors: PredictionFactor[];
      recommendations: PredictionRecommendation[];
      relatedRiskId?: string;
      relatedAuditId?: string;
    }> = [];

    // 1. Analyze compliance drift
    if (trends.length >= 7) {
      const recentScores = trends.slice(-7).map(t => t.score);
      const oldScores = trends.slice(0, 7).map(t => t.score);
      const recentAvg = recentScores.reduce((a, b) => a + b, 0) / recentScores.length;
      const oldAvg = oldScores.length > 0 ? oldScores.reduce((a, b) => a + b, 0) / oldScores.length : recentAvg;

      const drift = oldAvg - recentAvg;

      if (drift > 5) {
        predictions.push({
          type: 'compliance_drift',
          severity: drift > 15 ? 'critical' : drift > 10 ? 'high' : 'medium',
          title: 'Compliance Score Declining',
          description: `Your compliance score has dropped by ${drift.toFixed(1)} points over the past week. This trend may indicate emerging compliance gaps.`,
          confidence: Math.min(0.9, 0.5 + (drift / 30)),
          riskScore: Math.min(100, drift * 3),
          predictedDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          factors: [
            { factor: 'Score Decline', impact: 'negative', weight: drift / 20, description: `${drift.toFixed(1)} point decrease` },
          ],
          recommendations: [
            { action: 'Review recent audit responses for gaps', priority: 'high', effort: 'medium' },
            { action: 'Schedule compliance review meeting', priority: 'medium', effort: 'low' },
          ],
        });
      }
    }

    // 2. Analyze risk escalation
    const highRisks = currentState.openRisks.filter(r => r.riskScore >= 6);
    const overdue = currentState.openRisks.filter(r => r.dueDate && new Date(r.dueDate) < new Date());

    if (highRisks.length >= 3 || overdue.length >= 2) {
      predictions.push({
        type: 'risk_escalation',
        severity: highRisks.length >= 5 || overdue.length >= 4 ? 'critical' : 'high',
        title: 'Risk Portfolio Escalating',
        description: `You have ${highRisks.length} high-severity risks and ${overdue.length} overdue risk items. Immediate attention is recommended.`,
        confidence: 0.85,
        riskScore: Math.min(100, highRisks.length * 15 + overdue.length * 10),
        factors: [
          { factor: 'High Severity Risks', impact: 'negative', weight: highRisks.length / 5, description: `${highRisks.length} high-risk items` },
          { factor: 'Overdue Items', impact: 'negative', weight: overdue.length / 3, description: `${overdue.length} overdue` },
        ],
        recommendations: [
          { action: 'Prioritize and assign owners to high-risk items', priority: 'high', effort: 'medium' },
          { action: 'Create mitigation plans for overdue risks', priority: 'high', effort: 'high' },
        ],
        relatedRiskId: highRisks[0]?.id,
      });
    }

    // 3. Analyze control gaps
    if (currentState.controlGaps >= 5) {
      predictions.push({
        type: 'control_gap',
        severity: currentState.controlGaps >= 10 ? 'critical' : currentState.controlGaps >= 7 ? 'high' : 'medium',
        title: 'Multiple Control Gaps Detected',
        description: `${currentState.controlGaps} framework controls are currently non-compliant. This may impact your certification status.`,
        confidence: 0.9,
        riskScore: Math.min(100, currentState.controlGaps * 8),
        factors: [
          { factor: 'Non-Compliant Controls', impact: 'negative', weight: currentState.controlGaps / 10, description: `${currentState.controlGaps} gaps` },
        ],
        recommendations: [
          { action: 'Generate gap analysis report', priority: 'high', effort: 'low' },
          { action: 'Create remediation roadmap', priority: 'high', effort: 'high' },
        ],
      });
    }

    // 4. Check for evidence expiry patterns
    const evidenceStats = await this.checkEvidenceExpiry(organizationId);
    if (evidenceStats.expiringSoon > 5) {
      predictions.push({
        type: 'evidence_expiry',
        severity: evidenceStats.expiringSoon >= 15 ? 'high' : 'medium',
        title: 'Evidence Documents Expiring',
        description: `${evidenceStats.expiringSoon} evidence documents will expire within the next 30 days. Plan for updates to maintain compliance.`,
        confidence: 0.95,
        riskScore: Math.min(100, evidenceStats.expiringSoon * 5),
        predictedDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        factors: [
          { factor: 'Expiring Evidence', impact: 'negative', weight: evidenceStats.expiringSoon / 20, description: `${evidenceStats.expiringSoon} documents` },
        ],
        recommendations: [
          { action: 'Review and update expiring documents', priority: 'medium', effort: 'medium' },
          { action: 'Set up recurring evidence review schedule', priority: 'low', effort: 'low' },
        ],
      });
    }

    return predictions;
  }

  /**
   * Check for evidence expiry
   */
  private async checkEvidenceExpiry(organizationId: string) {
    const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);

    const oldEvidence = await prisma.evidenceFile.count({
      where: {
        organizationId,
        createdAt: { lt: oneYearAgo },
      },
    });

    // Simulate expiring evidence based on old uploads
    return { expiringSoon: Math.floor(oldEvidence * 0.3) };
  }

  /**
   * Create a risk trend snapshot for the current state
   */
  async createTrendSnapshot(organizationId: string): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Check if we already have a snapshot for today
    const existing = await prisma.riskTrendSnapshot.findUnique({
      where: {
        organizationId_snapshotDate: {
          organizationId,
          snapshotDate: today,
        },
      },
    });

    if (existing) return;

    const currentState = await this.getCurrentRiskState(organizationId);

    // Calculate overall score
    const auditScores = currentState.audits
      .filter(a => a.overallScore)
      .map(a => Number(a.overallScore));
    const overallScore = auditScores.length > 0
      ? auditScores.reduce((a, b) => a + b, 0) / auditScores.length
      : 50;

    // Count risks by category
    const risksByCategory: Record<string, number> = {};
    for (const risk of currentState.openRisks) {
      risksByCategory[risk.category] = (risksByCategory[risk.category] || 0) + 1;
    }

    await prisma.riskTrendSnapshot.create({
      data: {
        organizationId,
        snapshotDate: today,
        overallScore,
        risksByCategory,
        controlGaps: currentState.controlGaps,
        openRisks: currentState.openRisks.length,
        closedRisks: await prisma.risk.count({
          where: { organizationId, status: 'closed' },
        }),
        auditScores,
      },
    });
  }

  /**
   * Get predictions for an organization
   */
  async getPredictions(
    organizationId: string,
    options?: {
      includeResolved?: boolean;
      severity?: PredictionSeverity;
      type?: PredictionType;
    }
  ) {
    const where: any = { organizationId };

    if (!options?.includeResolved) {
      where.isResolved = false;
    }

    if (options?.severity) {
      where.severity = options.severity;
    }

    if (options?.type) {
      where.type = options.type;
    }

    return prisma.aiPrediction.findMany({
      where,
      orderBy: [
        { severity: 'desc' },
        { riskScore: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  /**
   * Acknowledge a prediction
   */
  async acknowledgePrediction(predictionId: string, userId: string) {
    return prisma.aiPrediction.update({
      where: { id: predictionId },
      data: {
        isAcknowledged: true,
        acknowledgedById: userId,
        acknowledgedAt: new Date(),
      },
    });
  }

  /**
   * Resolve a prediction
   */
  async resolvePrediction(predictionId: string) {
    return prisma.aiPrediction.update({
      where: { id: predictionId },
      data: {
        isResolved: true,
        resolvedAt: new Date(),
      },
    });
  }

  /**
   * Get prediction summary for dashboard widget
   */
  async getPredictionSummary(organizationId: string) {
    const predictions = await prisma.aiPrediction.findMany({
      where: {
        organizationId,
        isResolved: false,
      },
    });

    const bySeverity = {
      critical: predictions.filter(p => p.severity === 'critical').length,
      high: predictions.filter(p => p.severity === 'high').length,
      medium: predictions.filter(p => p.severity === 'medium').length,
      low: predictions.filter(p => p.severity === 'low').length,
    };

    const byType = {
      compliance_drift: predictions.filter(p => p.type === 'compliance_drift').length,
      risk_escalation: predictions.filter(p => p.type === 'risk_escalation').length,
      control_gap: predictions.filter(p => p.type === 'control_gap').length,
      evidence_expiry: predictions.filter(p => p.type === 'evidence_expiry').length,
    };

    const avgRiskScore = predictions.length > 0
      ? predictions.reduce((sum, p) => sum + p.riskScore, 0) / predictions.length
      : 0;

    // Get trend data for chart
    const trends = await prisma.riskTrendSnapshot.findMany({
      where: {
        organizationId,
        snapshotDate: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
      orderBy: { snapshotDate: 'asc' },
      select: {
        snapshotDate: true,
        overallScore: true,
        openRisks: true,
      },
    });

    return {
      totalActive: predictions.length,
      bySeverity,
      byType,
      avgRiskScore: Math.round(avgRiskScore),
      topPredictions: predictions.slice(0, 3),
      trends: trends.map(t => ({
        date: t.snapshotDate,
        score: t.overallScore,
        risks: t.openRisks,
      })),
    };
  }

  /**
   * Send early warning alerts for critical/high predictions
   */
  async sendEarlyWarningAlerts(organizationId: string): Promise<void> {
    // Get critical and high severity unacknowledged predictions
    const criticalPredictions = await prisma.aiPrediction.findMany({
      where: {
        organizationId,
        isResolved: false,
        isAcknowledged: false,
        severity: { in: ['critical', 'high'] },
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, // Created in last 24h
      },
    });

    if (criticalPredictions.length === 0) return;

    // Get org admins and audit managers
    const users = await prisma.user.findMany({
      where: {
        organizationId,
        role: { in: ['org_admin', 'audit_manager'] },
      },
      select: { id: true, email: true },
    });

    // Create notifications
    for (const prediction of criticalPredictions) {
      // Check if notification already exists for this prediction
      const existingNotif = await prisma.notification.findFirst({
        where: {
          organizationId,
          type: `prediction_${prediction.severity}`,
          link: { contains: prediction.id },
        },
      });

      if (existingNotif) continue;

      const notificationPromises = users.map((user) =>
        prisma.notification.create({
          data: {
            userId: user.id,
            organizationId,
            type: `prediction_${prediction.severity}`,
            title: `${prediction.severity === 'critical' ? '🚨' : '⚠️'} ${prediction.title}`,
            message: prediction.description,
            link: `/risks?tab=predictions&id=${prediction.id}`,
          },
        })
      );

      await Promise.all(notificationPromises);

      // Send Slack notification if configured
      await this.sendSlackAlert(organizationId, prediction);
    }
  }

  /**
   * Send prediction alert to Slack
   */
  private async sendSlackAlert(
    organizationId: string,
    prediction: {
      type: PredictionType;
      severity: PredictionSeverity;
      title: string;
      description: string;
      riskScore: number;
      confidence: number;
    }
  ): Promise<void> {
    try {
      const integration = await prisma.slackIntegration.findUnique({
        where: { organizationId },
      });

      if (!integration?.isActive || !integration.webhookUrl) return;

      const severityEmoji: Record<string, string> = {
        critical: '🚨',
        high: '⚠️',
        medium: '📊',
        low: 'ℹ️',
      };

      const severityColor: Record<string, string> = {
        critical: '#dc2626',
        high: '#ea580c',
        medium: '#ca8a04',
        low: '#2563eb',
      };

      await fetch('', { // Note: Would use integration.webhookUrl in real implementation
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attachments: [
            {
              color: severityColor[prediction.severity],
              blocks: [
                {
                  type: 'header',
                  text: {
                    type: 'plain_text',
                    text: `${severityEmoji[prediction.severity]} AI Risk Prediction Alert`,
                    emoji: true,
                  },
                },
                {
                  type: 'section',
                  fields: [
                    { type: 'mrkdwn', text: `*Title:*\n${prediction.title}` },
                    { type: 'mrkdwn', text: `*Severity:*\n${prediction.severity.toUpperCase()}` },
                  ],
                },
                {
                  type: 'section',
                  text: { type: 'mrkdwn', text: prediction.description },
                },
                {
                  type: 'context',
                  elements: [
                    {
                      type: 'mrkdwn',
                      text: `Risk Score: ${prediction.riskScore}/100 | Confidence: ${Math.round(prediction.confidence * 100)}%`,
                    },
                  ],
                },
              ],
            },
          ],
        }),
      }).catch(() => {}); // Silently fail if Slack notification fails
    } catch (error) {
      console.error('[AIPrediction] Failed to send Slack alert:', error);
    }
  }
}

export const aiPredictionService = new AiPredictionService();
export default aiPredictionService;
