import { RemediationPriority, RemediationEffort, RemediationStatus } from '@prisma/client';
import prisma from '../utils/prisma';

interface ImplementationStep {
  order: number;
  title: string;
  description: string;
  estimatedHours?: number;
}

interface Resource {
  type: 'document' | 'template' | 'link' | 'policy';
  title: string;
  url?: string;
  policyId?: string;
}

interface RemediationSuggestion {
  title: string;
  description: string;
  priority: RemediationPriority;
  effortEstimate: RemediationEffort;
  estimatedHours: number;
  aiConfidence: number;
  aiReasoning: string;
  implementationSteps: ImplementationStep[];
  resources: Resource[];
}

interface GapAnalysis {
  controlId: string;
  controlCode: string;
  controlTitle: string;
  frameworkName: string;
  gapDescription: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  score?: number;
}

class RemediationService {
  /**
   * Generate remediation suggestions for an audit based on gaps
   */
  async generateForAudit(auditId: string, organizationId: string): Promise<void> {
    // Get audit with responses and frameworks
    const audit = await prisma.audit.findFirst({
      where: { id: auditId, organizationId },
      include: {
        frameworks: {
          include: {
            framework: {
              include: {
                controls: true,
              },
            },
          },
        },
        responses: {
          include: {
            question: {
              include: {
                control: true,
              },
            },
          },
        },
      },
    });

    if (!audit) {
      throw new Error('Audit not found');
    }

    // Analyze gaps from responses
    const gaps = this.analyzeGaps(audit);

    // Generate remediation plans for each gap
    for (const gap of gaps) {
      const suggestion = await this.generateSuggestion(gap);

      // Check if similar plan already exists
      const existing = await prisma.remediationPlan.findFirst({
        where: {
          organizationId,
          auditId,
          controlId: gap.controlId,
          status: { in: ['proposed', 'accepted', 'in_progress'] },
        },
      });

      if (!existing) {
        await prisma.remediationPlan.create({
          data: {
            organizationId,
            auditId,
            controlId: gap.controlId,
            title: suggestion.title,
            description: suggestion.description,
            priority: suggestion.priority,
            effortEstimate: suggestion.effortEstimate,
            estimatedHours: suggestion.estimatedHours,
            aiGenerated: true,
            aiConfidence: suggestion.aiConfidence,
            aiReasoning: suggestion.aiReasoning,
            implementationSteps: suggestion.implementationSteps,
            resources: suggestion.resources,
          },
        });
      }
    }
  }

  /**
   * Generate remediation suggestions for a risk
   */
  async generateForRisk(riskId: string, organizationId: string): Promise<void> {
    const risk = await prisma.risk.findFirst({
      where: { id: riskId, organizationId },
      include: {
        controlLinks: {
          include: { control: true },
        },
        aiSystemLinks: {
          include: { aiSystem: true },
        },
      },
    });

    if (!risk) {
      throw new Error('Risk not found');
    }

    const suggestion = await this.generateRiskRemediation(risk);

    // Check if similar plan already exists
    const existing = await prisma.remediationPlan.findFirst({
      where: {
        organizationId,
        riskId,
        status: { in: ['proposed', 'accepted', 'in_progress'] },
      },
    });

    if (!existing) {
      await prisma.remediationPlan.create({
        data: {
          organizationId,
          riskId,
          title: suggestion.title,
          description: suggestion.description,
          priority: suggestion.priority,
          effortEstimate: suggestion.effortEstimate,
          estimatedHours: suggestion.estimatedHours,
          aiGenerated: true,
          aiConfidence: suggestion.aiConfidence,
          aiReasoning: suggestion.aiReasoning,
          implementationSteps: suggestion.implementationSteps,
          resources: suggestion.resources,
        },
      });
    }
  }

  /**
   * Generate remediation for a prediction
   */
  async generateForPrediction(predictionId: string, organizationId: string): Promise<void> {
    const prediction = await prisma.aiPrediction.findFirst({
      where: { id: predictionId, organizationId },
    });

    if (!prediction) {
      throw new Error('Prediction not found');
    }

    const suggestion = await this.generatePredictionRemediation(prediction);

    await prisma.remediationPlan.create({
      data: {
        organizationId,
        predictionId,
        riskId: prediction.relatedRiskId,
        controlId: prediction.relatedControlId,
        title: suggestion.title,
        description: suggestion.description,
        priority: suggestion.priority,
        effortEstimate: suggestion.effortEstimate,
        estimatedHours: suggestion.estimatedHours,
        aiGenerated: true,
        aiConfidence: suggestion.aiConfidence,
        aiReasoning: suggestion.aiReasoning,
        implementationSteps: suggestion.implementationSteps,
        resources: suggestion.resources,
      },
    });
  }

  /**
   * Analyze audit responses to find gaps
   */
  private analyzeGaps(audit: any): GapAnalysis[] {
    const gaps: GapAnalysis[] = [];
    const controlScores = new Map<string, { total: number; count: number; control: any }>();

    // Aggregate scores by control
    for (const response of audit.responses) {
      if (response.question?.control) {
        const controlId = response.question.control.id;
        const current = controlScores.get(controlId) || { total: 0, count: 0, control: response.question.control };
        current.total += response.aiScore || 0;
        current.count += 1;
        controlScores.set(controlId, current);
      }
    }

    // Find controls with low scores
    for (const [controlId, data] of controlScores) {
      const avgScore = data.count > 0 ? data.total / data.count : 0;

      if (avgScore < 70) { // Below 70% is considered a gap
        // Find framework for this control
        let frameworkName = 'Unknown Framework';
        for (const af of audit.frameworks) {
          const hasControl = af.framework.controls.some((c: any) => c.id === controlId);
          if (hasControl) {
            frameworkName = af.framework.name;
            break;
          }
        }

        gaps.push({
          controlId,
          controlCode: data.control.code,
          controlTitle: data.control.title,
          frameworkName,
          gapDescription: `Control ${data.control.code} scored ${avgScore.toFixed(0)}% - below compliance threshold`,
          severity: avgScore < 40 ? 'critical' : avgScore < 55 ? 'high' : avgScore < 70 ? 'medium' : 'low',
          score: avgScore,
        });
      }
    }

    return gaps.sort((a, b) => (a.score || 0) - (b.score || 0)); // Worst scores first
  }

  /**
   * Generate a remediation suggestion for a gap
   */
  private async generateSuggestion(gap: GapAnalysis): Promise<RemediationSuggestion> {
    // Determine priority based on severity
    const priorityMap: Record<string, RemediationPriority> = {
      critical: 'critical',
      high: 'high',
      medium: 'medium',
      low: 'low',
    };

    // Estimate effort based on control type and severity
    const effort = this.estimateEffort(gap);

    // Generate implementation steps based on control
    const steps = this.generateImplementationSteps(gap);

    // Find relevant resources
    const resources = await this.findRelevantResources(gap);

    return {
      title: `Remediate ${gap.controlCode}: ${gap.controlTitle}`,
      description: this.generateDescription(gap),
      priority: priorityMap[gap.severity],
      effortEstimate: effort.estimate,
      estimatedHours: effort.hours,
      aiConfidence: 0.75 + (Math.random() * 0.15), // 0.75-0.90 confidence
      aiReasoning: `This control scored ${gap.score?.toFixed(0)}% which is below the 70% compliance threshold. ${this.getReasoningForGap(gap)}`,
      implementationSteps: steps,
      resources,
    };
  }

  /**
   * Generate remediation for a risk
   */
  private async generateRiskRemediation(risk: any): Promise<RemediationSuggestion> {
    const priorityMap: Record<string, RemediationPriority> = {
      high: risk.riskScore >= 6 ? 'critical' : 'high',
      medium: 'medium',
      low: 'low',
    };

    const effort = this.estimateRiskEffort(risk);
    const steps = this.generateRiskSteps(risk);

    return {
      title: `Mitigate Risk: ${risk.title}`,
      description: `Address ${risk.category} risk with ${risk.likelihood} likelihood and ${risk.impact} impact. ${risk.description || ''}`,
      priority: priorityMap[risk.impact] || 'medium',
      effortEstimate: effort.estimate,
      estimatedHours: effort.hours,
      aiConfidence: 0.70 + (Math.random() * 0.20),
      aiReasoning: `Risk score of ${risk.riskScore}/9 with ${risk.impact} impact requires ${effort.estimate} effort to remediate.`,
      implementationSteps: steps,
      resources: [],
    };
  }

  /**
   * Generate remediation for a prediction
   */
  private async generatePredictionRemediation(prediction: any): Promise<RemediationSuggestion> {
    const priorityMap: Record<string, RemediationPriority> = {
      critical: 'critical',
      high: 'high',
      medium: 'medium',
      low: 'low',
    };

    const recommendations = prediction.recommendations as any[];
    const steps: ImplementationStep[] = recommendations.map((rec: any, index: number) => ({
      order: index + 1,
      title: rec.action,
      description: `Priority: ${rec.priority}, Effort: ${rec.effort}`,
      estimatedHours: rec.effort === 'low' ? 4 : rec.effort === 'medium' ? 16 : 40,
    }));

    const totalHours = steps.reduce((sum, s) => sum + (s.estimatedHours || 0), 0);

    return {
      title: `Address Prediction: ${prediction.title}`,
      description: prediction.description,
      priority: priorityMap[prediction.severity],
      effortEstimate: totalHours < 8 ? 'small' : totalHours < 40 ? 'medium' : totalHours < 80 ? 'large' : 'xlarge',
      estimatedHours: totalHours,
      aiConfidence: prediction.confidence,
      aiReasoning: `Prediction confidence: ${(prediction.confidence * 100).toFixed(0)}%. Risk score: ${prediction.riskScore.toFixed(0)}/100.`,
      implementationSteps: steps,
      resources: [],
    };
  }

  /**
   * Estimate effort for a gap
   */
  private estimateEffort(gap: GapAnalysis): { estimate: RemediationEffort; hours: number } {
    // Base effort on severity and gap size
    const severityHours: Record<string, number> = {
      critical: 40,
      high: 24,
      medium: 12,
      low: 4,
    };

    const baseHours = severityHours[gap.severity] || 16;

    // Adjust based on control type (inferred from code pattern)
    let multiplier = 1;
    if (gap.controlCode.includes('Technical') || gap.controlCode.includes('System')) {
      multiplier = 1.5; // Technical controls take longer
    } else if (gap.controlCode.includes('Policy') || gap.controlCode.includes('Document')) {
      multiplier = 0.8; // Documentation is faster
    }

    const hours = Math.round(baseHours * multiplier);

    let estimate: RemediationEffort;
    if (hours < 8) estimate = 'small';
    else if (hours < 40) estimate = 'medium';
    else if (hours < 80) estimate = 'large';
    else estimate = 'xlarge';

    return { estimate, hours };
  }

  /**
   * Estimate effort for a risk
   */
  private estimateRiskEffort(risk: any): { estimate: RemediationEffort; hours: number } {
    const scoreHours: Record<number, number> = {
      9: 80, // High x High
      6: 40, // High x Medium or Medium x High
      4: 24, // Medium x Medium
      3: 16, // Low x High or High x Low
      2: 8,  // Low x Medium or Medium x Low
      1: 4,  // Low x Low
    };

    const hours = scoreHours[risk.riskScore] || 24;

    let estimate: RemediationEffort;
    if (hours < 8) estimate = 'small';
    else if (hours < 40) estimate = 'medium';
    else if (hours < 80) estimate = 'large';
    else estimate = 'xlarge';

    return { estimate, hours };
  }

  /**
   * Generate implementation steps for a gap
   */
  private generateImplementationSteps(gap: GapAnalysis): ImplementationStep[] {
    const steps: ImplementationStep[] = [
      {
        order: 1,
        title: 'Assess Current State',
        description: `Review current implementation of ${gap.controlCode} and identify specific deficiencies.`,
        estimatedHours: 2,
      },
      {
        order: 2,
        title: 'Document Requirements',
        description: `Define specific requirements to achieve compliance with ${gap.controlTitle}.`,
        estimatedHours: 4,
      },
      {
        order: 3,
        title: 'Implement Changes',
        description: `Execute necessary changes to address the gap in ${gap.controlCode}.`,
        estimatedHours: Math.max(8, (gap.score ? (70 - gap.score) * 0.5 : 16)),
      },
      {
        order: 4,
        title: 'Collect Evidence',
        description: 'Gather documentation and evidence demonstrating compliance.',
        estimatedHours: 4,
      },
      {
        order: 5,
        title: 'Validate Implementation',
        description: 'Verify that changes meet compliance requirements and close the gap.',
        estimatedHours: 2,
      },
    ];

    return steps;
  }

  /**
   * Generate implementation steps for a risk
   */
  private generateRiskSteps(risk: any): ImplementationStep[] {
    const steps: ImplementationStep[] = [
      {
        order: 1,
        title: 'Risk Assessment',
        description: `Perform detailed assessment of ${risk.category} risk factors.`,
        estimatedHours: 4,
      },
      {
        order: 2,
        title: 'Mitigation Strategy',
        description: 'Develop comprehensive mitigation strategy with clear objectives.',
        estimatedHours: 8,
      },
      {
        order: 3,
        title: 'Implement Controls',
        description: 'Deploy technical and procedural controls to reduce risk.',
        estimatedHours: risk.riskScore >= 6 ? 24 : 16,
      },
      {
        order: 4,
        title: 'Monitor and Validate',
        description: 'Establish monitoring and validate risk reduction effectiveness.',
        estimatedHours: 8,
      },
    ];

    return steps;
  }

  /**
   * Find relevant resources for a gap
   */
  private async findRelevantResources(gap: GapAnalysis): Promise<Resource[]> {
    const resources: Resource[] = [
      {
        type: 'link',
        title: `${gap.frameworkName} Guidelines`,
        url: this.getFrameworkGuideUrl(gap.frameworkName),
      },
    ];

    // Add control-specific resources
    if (gap.controlCode.toLowerCase().includes('policy')) {
      resources.push({
        type: 'template',
        title: 'Policy Template',
        url: '/templates/policy-template.docx',
      });
    }

    if (gap.controlCode.toLowerCase().includes('risk')) {
      resources.push({
        type: 'template',
        title: 'Risk Assessment Template',
        url: '/templates/risk-assessment.xlsx',
      });
    }

    return resources;
  }

  /**
   * Get framework guide URL
   */
  private getFrameworkGuideUrl(frameworkName: string): string {
    const urls: Record<string, string> = {
      'EU AI Act': 'https://artificialintelligenceact.eu/',
      'ISO 42001': 'https://www.iso.org/standard/81230.html',
      'ISO 27001': 'https://www.iso.org/standard/27001',
      'NIST AI RMF': 'https://www.nist.gov/itl/ai-risk-management-framework',
      'UAE AI Policy': 'https://ai.gov.ae/',
    };
    return urls[frameworkName] || `https://www.google.com/search?q=${encodeURIComponent(frameworkName + ' compliance guide')}`;
  }

  /**
   * Generate description for a gap
   */
  private generateDescription(gap: GapAnalysis): string {
    return `Control ${gap.controlCode} (${gap.controlTitle}) requires remediation to achieve compliance with ${gap.frameworkName}. ${gap.gapDescription}. Implementing the recommended steps will help close this gap and improve your overall compliance posture.`;
  }

  /**
   * Get reasoning for a gap
   */
  private getReasoningForGap(gap: GapAnalysis): string {
    const reasonings: Record<string, string> = {
      critical: 'Immediate action is required to prevent potential regulatory violations or significant business impact.',
      high: 'This gap represents a significant compliance risk that should be addressed as soon as possible.',
      medium: 'This gap should be addressed in the near term as part of your compliance improvement plan.',
      low: 'This gap represents a minor improvement opportunity that can be addressed during regular maintenance.',
    };
    return reasonings[gap.severity] || reasonings.medium;
  }

  /**
   * Get remediation plans for an organization
   */
  async getPlans(
    organizationId: string,
    options?: {
      status?: RemediationStatus | RemediationStatus[];
      priority?: RemediationPriority;
      auditId?: string;
      riskId?: string;
      includeCompleted?: boolean;
    }
  ) {
    const where: any = { organizationId };

    if (options?.status) {
      where.status = Array.isArray(options.status) ? { in: options.status } : options.status;
    } else if (!options?.includeCompleted) {
      where.status = { notIn: ['completed', 'rejected'] };
    }

    if (options?.priority) {
      where.priority = options.priority;
    }

    if (options?.auditId) {
      where.auditId = options.auditId;
    }

    if (options?.riskId) {
      where.riskId = options.riskId;
    }

    return prisma.remediationPlan.findMany({
      where,
      include: {
        audit: {
          select: { id: true, name: true },
        },
        risk: {
          select: { id: true, title: true },
        },
        control: {
          select: { id: true, code: true, title: true },
        },
      },
      orderBy: [
        { priority: 'asc' },
        { createdAt: 'desc' },
      ],
    });
  }

  /**
   * Get a single remediation plan
   */
  async getPlan(planId: string, organizationId: string) {
    return prisma.remediationPlan.findFirst({
      where: { id: planId, organizationId },
      include: {
        audit: {
          select: { id: true, name: true },
        },
        risk: {
          select: { id: true, title: true, category: true },
        },
        control: {
          select: { id: true, code: true, title: true },
        },
      },
    });
  }

  /**
   * Accept a remediation plan
   */
  async acceptPlan(planId: string, userId: string) {
    return prisma.remediationPlan.update({
      where: { id: planId },
      data: {
        status: 'accepted',
        acceptedAt: new Date(),
        acceptedById: userId,
      },
    });
  }

  /**
   * Start working on a plan
   */
  async startPlan(planId: string, assigneeId?: string) {
    return prisma.remediationPlan.update({
      where: { id: planId },
      data: {
        status: 'in_progress',
        startedAt: new Date(),
        assignedToId: assigneeId,
      },
    });
  }

  /**
   * Complete a remediation plan
   */
  async completePlan(
    planId: string,
    userId: string,
    effectivenessScore?: number,
    effectivenessNotes?: string
  ) {
    return prisma.remediationPlan.update({
      where: { id: planId },
      data: {
        status: 'completed',
        completedAt: new Date(),
        completedById: userId,
        effectivenessScore,
        effectivenessNotes,
      },
    });
  }

  /**
   * Reject a remediation plan
   */
  async rejectPlan(planId: string) {
    return prisma.remediationPlan.update({
      where: { id: planId },
      data: {
        status: 'rejected',
      },
    });
  }

  /**
   * Defer a remediation plan
   */
  async deferPlan(planId: string, dueDate?: Date) {
    return prisma.remediationPlan.update({
      where: { id: planId },
      data: {
        status: 'deferred',
        dueDate,
      },
    });
  }

  /**
   * Get remediation summary for dashboard
   */
  async getSummary(organizationId: string) {
    const plans = await prisma.remediationPlan.findMany({
      where: { organizationId },
    });

    const byStatus = {
      proposed: plans.filter(p => p.status === 'proposed').length,
      accepted: plans.filter(p => p.status === 'accepted').length,
      in_progress: plans.filter(p => p.status === 'in_progress').length,
      completed: plans.filter(p => p.status === 'completed').length,
      rejected: plans.filter(p => p.status === 'rejected').length,
      deferred: plans.filter(p => p.status === 'deferred').length,
    };

    const byPriority = {
      critical: plans.filter(p => p.priority === 'critical' && p.status !== 'completed').length,
      high: plans.filter(p => p.priority === 'high' && p.status !== 'completed').length,
      medium: plans.filter(p => p.priority === 'medium' && p.status !== 'completed').length,
      low: plans.filter(p => p.priority === 'low' && p.status !== 'completed').length,
    };

    const totalEstimatedHours = plans
      .filter(p => p.status !== 'completed' && p.status !== 'rejected')
      .reduce((sum, p) => sum + (p.estimatedHours || 0), 0);

    const completedPlans = plans.filter(p => p.status === 'completed' && p.effectivenessScore);
    const avgEffectiveness = completedPlans.length > 0
      ? completedPlans.reduce((sum, p) => sum + (p.effectivenessScore || 0), 0) / completedPlans.length
      : 0;

    return {
      totalActive: plans.length - byStatus.completed - byStatus.rejected,
      byStatus,
      byPriority,
      totalEstimatedHours,
      avgEffectiveness: Math.round(avgEffectiveness * 100) / 100,
      topPriority: plans
        .filter(p => p.status !== 'completed' && p.status !== 'rejected')
        .slice(0, 5),
    };
  }

  /**
   * Track effectiveness over time
   */
  async getEffectivenessMetrics(organizationId: string, days: number = 90) {
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const completedPlans = await prisma.remediationPlan.findMany({
      where: {
        organizationId,
        status: 'completed',
        completedAt: { gte: startDate },
        effectivenessScore: { not: null },
      },
      orderBy: { completedAt: 'asc' },
    });

    // Group by week
    const weeklyMetrics: Array<{ week: string; avgScore: number; count: number }> = [];
    const weekMap = new Map<string, { total: number; count: number }>();

    for (const plan of completedPlans) {
      if (plan.completedAt) {
        const weekStart = new Date(plan.completedAt);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        const weekKey = weekStart.toISOString().split('T')[0];

        const current = weekMap.get(weekKey) || { total: 0, count: 0 };
        current.total += plan.effectivenessScore || 0;
        current.count += 1;
        weekMap.set(weekKey, current);
      }
    }

    for (const [week, data] of weekMap) {
      weeklyMetrics.push({
        week,
        avgScore: data.count > 0 ? data.total / data.count : 0,
        count: data.count,
      });
    }

    return {
      totalCompleted: completedPlans.length,
      overallAvgEffectiveness: completedPlans.length > 0
        ? completedPlans.reduce((sum, p) => sum + (p.effectivenessScore || 0), 0) / completedPlans.length
        : 0,
      weeklyMetrics,
    };
  }
}

export const remediationService = new RemediationService();
export default remediationService;
