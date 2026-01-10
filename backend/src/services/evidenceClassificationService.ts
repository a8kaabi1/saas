import prisma from '../utils/prisma';
import crypto from 'crypto';
import { EvidenceDocumentType, Prisma } from '@prisma/client';

// Document type patterns based on file names and content
const DOCUMENT_TYPE_PATTERNS: Record<EvidenceDocumentType, string[]> = {
  policy: ['policy', 'guideline', 'standard', 'governance', 'rule'],
  procedure: ['procedure', 'sop', 'process', 'workflow', 'instruction', 'how-to'],
  certificate: ['certificate', 'certification', 'attestation', 'iso', 'soc', 'audit-report'],
  audit_report: ['audit', 'assessment-report', 'review', 'findings', 'observation'],
  screenshot: ['screenshot', 'screen-capture', 'screencap', 'snap'],
  log_file: ['log', 'event', 'trace', 'debug', 'access-log', 'error-log'],
  configuration: ['config', 'configuration', 'settings', 'parameters', 'env'],
  training_record: ['training', 'course', 'certification', 'competency', 'awareness'],
  meeting_minutes: ['minutes', 'meeting', 'notes', 'agenda', 'action-items'],
  contract: ['contract', 'agreement', 'nda', 'sla', 'mou', 'terms'],
  assessment: ['assessment', 'risk-assessment', 'evaluation', 'analysis', 'review'],
  test_result: ['test', 'testing', 'result', 'penetration', 'vulnerability', 'scan'],
  diagram: ['diagram', 'architecture', 'flow', 'chart', 'topology', 'network'],
  checklist: ['checklist', 'form', 'questionnaire', 'template', 'survey'],
  other: [],
};

// Control keyword mappings for auto-tagging
const CONTROL_KEYWORDS: Record<string, string[]> = {
  'access-control': ['access', 'authentication', 'authorization', 'identity', 'permission', 'role', 'mfa', '2fa', 'password'],
  'data-protection': ['encryption', 'data', 'privacy', 'confidential', 'pii', 'gdpr', 'pdpl', 'backup'],
  'security': ['security', 'firewall', 'vulnerability', 'threat', 'incident', 'breach', 'attack', 'malware'],
  'governance': ['policy', 'governance', 'compliance', 'regulation', 'framework', 'standard'],
  'risk-management': ['risk', 'assessment', 'mitigation', 'treatment', 'likelihood', 'impact'],
  'audit': ['audit', 'review', 'assessment', 'examination', 'testing', 'control'],
  'training': ['training', 'awareness', 'education', 'course', 'competency'],
  'change-management': ['change', 'release', 'deployment', 'version', 'update', 'patch'],
  'incident-response': ['incident', 'response', 'recovery', 'escalation', 'notification'],
  'business-continuity': ['continuity', 'disaster', 'recovery', 'backup', 'resilience'],
  'vendor': ['vendor', 'supplier', 'third-party', 'contractor', 'outsource'],
  'monitoring': ['monitor', 'log', 'alert', 'detection', 'observability', 'siem'],
};

interface ClassificationResult {
  documentType: EvidenceDocumentType;
  confidence: number;
  keywords: string[];
  suggestedControls: string[];
  metadata: {
    fileNameScore: number;
    contentScore: number;
    extensionScore: number;
  };
}

interface GapAnalysisResult {
  auditId: string;
  totalControls: number;
  coveredControls: number;
  coveragePercent: number;
  gaps: Array<{
    controlId: string;
    controlCode: string;
    controlName: string;
    evidenceCount: number;
    status: 'missing' | 'low' | 'adequate' | 'strong';
  }>;
  recommendations: string[];
}

interface DuplicateCheckResult {
  isDuplicate: boolean;
  duplicateOf: string | null;
  similarity: number;
}

class EvidenceClassificationService {
  /**
   * Classify a single evidence file
   * Feature 283: Document type detection
   */
  async classifyEvidence(evidenceId: string): Promise<ClassificationResult> {
    const evidence = await prisma.evidenceFile.findUnique({
      where: { id: evidenceId },
      include: {
        audit: {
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
          },
        },
      },
    });

    if (!evidence) {
      throw new Error('Evidence not found');
    }

    // Extract info for classification
    const fileName = evidence.fileName.toLowerCase();
    const fileExtension = fileName.split('.').pop() || '';
    const description = (evidence.description || '').toLowerCase();

    // Classify document type
    const { documentType, confidence, scores } = this.detectDocumentType(fileName, description, fileExtension);

    // Extract keywords for control matching
    const keywords = this.extractKeywords(fileName, description);

    // Find matching controls
    const allControls = evidence.audit.frameworks.flatMap(
      (af) => af.framework.controls
    );
    const suggestedControls = this.findMatchingControls(keywords, allControls);

    // Update the evidence record
    await prisma.evidenceFile.update({
      where: { id: evidenceId },
      data: {
        documentType,
        classificationConfidence: confidence,
        classifiedAt: new Date(),
        extractedKeywords: keywords,
        autoTaggedControls: suggestedControls,
        classificationMetadata: scores,
      },
    });

    return {
      documentType,
      confidence,
      keywords,
      suggestedControls,
      metadata: scores,
    };
  }

  /**
   * Detect document type based on file name, description, and extension
   */
  private detectDocumentType(
    fileName: string,
    description: string,
    extension: string
  ): { documentType: EvidenceDocumentType; confidence: number; scores: { fileNameScore: number; contentScore: number; extensionScore: number } } {
    const scores: Record<EvidenceDocumentType, number> = {} as any;
    const combinedText = `${fileName} ${description}`;

    // Score each document type
    for (const [docType, patterns] of Object.entries(DOCUMENT_TYPE_PATTERNS)) {
      let score = 0;

      for (const pattern of patterns) {
        if (combinedText.includes(pattern)) {
          // Exact match in filename gets higher score
          if (fileName.includes(pattern)) {
            score += 30;
          } else {
            score += 15;
          }
        }
      }

      scores[docType as EvidenceDocumentType] = score;
    }

    // Extension-based scoring
    const extensionScores: Record<string, Partial<Record<EvidenceDocumentType, number>>> = {
      png: { screenshot: 40, diagram: 20 },
      jpg: { screenshot: 40, diagram: 20 },
      jpeg: { screenshot: 40, diagram: 20 },
      gif: { screenshot: 30, diagram: 25 },
      svg: { diagram: 50 },
      log: { log_file: 60 },
      txt: { log_file: 20, configuration: 15 },
      json: { configuration: 40, log_file: 20 },
      yaml: { configuration: 50 },
      yml: { configuration: 50 },
      xml: { configuration: 30 },
      pdf: { policy: 20, certificate: 20, audit_report: 20, contract: 20 },
      docx: { policy: 25, procedure: 25, meeting_minutes: 15 },
      doc: { policy: 25, procedure: 25 },
      xlsx: { checklist: 30, test_result: 20 },
      xls: { checklist: 30, test_result: 20 },
      csv: { log_file: 20, test_result: 25 },
    };

    if (extensionScores[extension]) {
      for (const [docType, bonus] of Object.entries(extensionScores[extension])) {
        scores[docType as EvidenceDocumentType] = (scores[docType as EvidenceDocumentType] || 0) + (bonus as number);
      }
    }

    // Find highest scoring type
    let bestType: EvidenceDocumentType = 'other';
    let bestScore = 0;

    for (const [docType, score] of Object.entries(scores)) {
      if (score > bestScore) {
        bestScore = score;
        bestType = docType as EvidenceDocumentType;
      }
    }

    // Calculate confidence (0-1)
    const maxPossibleScore = 100;
    const confidence = Math.min(bestScore / maxPossibleScore, 0.99);

    // If confidence is too low, default to 'other'
    if (confidence < 0.15) {
      bestType = 'other';
    }

    return {
      documentType: bestType,
      confidence: Math.round(confidence * 100) / 100,
      scores: {
        fileNameScore: scores[bestType] || 0,
        contentScore: 0, // Would be set by content analysis
        extensionScore: extensionScores[extension]?.[bestType] || 0,
      },
    };
  }

  /**
   * Extract keywords from text
   */
  private extractKeywords(fileName: string, description: string): string[] {
    const combinedText = `${fileName} ${description}`.toLowerCase();
    const words = combinedText.split(/[\s\-_.,;:!?()\[\]{}'"]+/).filter((w) => w.length > 2);

    // Collect all control keywords
    const allKeywords = new Set<string>();
    for (const keywords of Object.values(CONTROL_KEYWORDS)) {
      keywords.forEach((k) => allKeywords.add(k));
    }

    // Find matches
    return words.filter((word) => allKeywords.has(word));
  }

  /**
   * Find controls that match extracted keywords
   * Feature 284: Auto-tagging to controls
   */
  private findMatchingControls(
    keywords: string[],
    controls: Array<{ id: string; code: string; name: string; description: string | null }>
  ): string[] {
    const matchedControlIds: Set<string> = new Set();

    for (const control of controls) {
      const controlText = `${control.code} ${control.name} ${control.description || ''}`.toLowerCase();

      // Check if any keyword matches the control
      for (const keyword of keywords) {
        if (controlText.includes(keyword)) {
          matchedControlIds.add(control.id);
          break;
        }
      }

      // Also check against control keyword categories
      for (const [category, categoryKeywords] of Object.entries(CONTROL_KEYWORDS)) {
        const hasMatchingKeyword = keywords.some((k) => categoryKeywords.includes(k));
        const controlMatchesCategory = categoryKeywords.some((k) => controlText.includes(k));

        if (hasMatchingKeyword && controlMatchesCategory) {
          matchedControlIds.add(control.id);
        }
      }
    }

    return Array.from(matchedControlIds);
  }

  /**
   * Auto-tag evidence to controls
   * Feature 284: Auto-tagging to controls
   */
  async autoTagToControls(evidenceId: string): Promise<{ linkedCount: number; controlIds: string[] }> {
    const evidence = await prisma.evidenceFile.findUnique({
      where: { id: evidenceId },
      select: {
        autoTaggedControls: true,
        controlLinks: { select: { controlId: true } },
      },
    });

    if (!evidence) {
      throw new Error('Evidence not found');
    }

    const suggestedControls = evidence.autoTaggedControls as string[];
    const existingLinks = new Set(evidence.controlLinks.map((l) => l.controlId));

    // Create links for controls that aren't already linked
    const newLinks = suggestedControls.filter((id) => !existingLinks.has(id));

    if (newLinks.length > 0) {
      await prisma.evidenceControlLink.createMany({
        data: newLinks.map((controlId) => ({
          evidenceId,
          controlId,
        })),
        skipDuplicates: true,
      });
    }

    return {
      linkedCount: newLinks.length,
      controlIds: newLinks,
    };
  }

  /**
   * Check for duplicate evidence
   * Feature 285: Duplicate detection
   */
  async checkForDuplicates(evidenceId: string): Promise<DuplicateCheckResult> {
    const evidence = await prisma.evidenceFile.findUnique({
      where: { id: evidenceId },
      include: {
        audit: true,
      },
    });

    if (!evidence) {
      throw new Error('Evidence not found');
    }

    // Generate content hash if not already done
    let contentHash = evidence.contentHash;
    if (!contentHash) {
      // Use file properties to generate a hash (in real implementation, would hash actual file content)
      contentHash = crypto
        .createHash('sha256')
        .update(`${evidence.fileName}${evidence.fileSize}${evidence.fileType}`)
        .digest('hex');

      await prisma.evidenceFile.update({
        where: { id: evidenceId },
        data: { contentHash },
      });
    }

    // Look for other files with the same hash in the organization
    const duplicates = await prisma.evidenceFile.findMany({
      where: {
        organizationId: evidence.organizationId,
        contentHash,
        id: { not: evidenceId },
        isDuplicate: false,
      },
      orderBy: { createdAt: 'asc' },
      take: 1,
    });

    if (duplicates.length > 0) {
      const original = duplicates[0];

      await prisma.evidenceFile.update({
        where: { id: evidenceId },
        data: {
          isDuplicate: true,
          duplicateOfId: original.id,
        },
      });

      return {
        isDuplicate: true,
        duplicateOf: original.id,
        similarity: 1.0,
      };
    }

    // Check for similar files (same name, different audit)
    const similarFiles = await prisma.evidenceFile.findMany({
      where: {
        organizationId: evidence.organizationId,
        fileName: evidence.fileName,
        id: { not: evidenceId },
        auditId: { not: evidence.auditId },
      },
      take: 1,
    });

    if (similarFiles.length > 0) {
      return {
        isDuplicate: false,
        duplicateOf: null,
        similarity: 0.8, // Same name but different content
      };
    }

    return {
      isDuplicate: false,
      duplicateOf: null,
      similarity: 0,
    };
  }

  /**
   * Perform evidence gap analysis for an audit
   * Feature 286: Gap analysis
   */
  async analyzeGaps(auditId: string): Promise<GapAnalysisResult> {
    const audit = await prisma.audit.findUnique({
      where: { id: auditId },
      include: {
        evidenceFiles: {
          include: {
            controlLinks: true,
          },
        },
        frameworks: {
          include: {
            framework: {
              include: {
                controls: true,
              },
            },
          },
        },
      },
    });

    if (!audit) {
      throw new Error('Audit not found');
    }

    // Get all controls for this audit
    const allControls = audit.frameworks.flatMap((af) => af.framework.controls);
    const totalControls = allControls.length;

    // Count evidence per control
    const evidenceCountByControl: Map<string, number> = new Map();
    for (const control of allControls) {
      evidenceCountByControl.set(control.id, 0);
    }

    for (const evidence of audit.evidenceFiles) {
      for (const link of evidence.controlLinks) {
        const count = evidenceCountByControl.get(link.controlId) || 0;
        evidenceCountByControl.set(link.controlId, count + 1);
      }
    }

    // Analyze gaps
    const gaps: GapAnalysisResult['gaps'] = [];
    let coveredControls = 0;

    for (const control of allControls) {
      const evidenceCount = evidenceCountByControl.get(control.id) || 0;
      let status: 'missing' | 'low' | 'adequate' | 'strong';

      if (evidenceCount === 0) {
        status = 'missing';
      } else if (evidenceCount === 1) {
        status = 'low';
        coveredControls++;
      } else if (evidenceCount <= 3) {
        status = 'adequate';
        coveredControls++;
      } else {
        status = 'strong';
        coveredControls++;
      }

      gaps.push({
        controlId: control.id,
        controlCode: control.code,
        controlName: control.name,
        evidenceCount,
        status,
      });
    }

    // Sort gaps by status priority
    const statusPriority = { missing: 0, low: 1, adequate: 2, strong: 3 };
    gaps.sort((a, b) => statusPriority[a.status] - statusPriority[b.status]);

    // Generate recommendations
    const recommendations: string[] = [];
    const missingCount = gaps.filter((g) => g.status === 'missing').length;
    const lowCount = gaps.filter((g) => g.status === 'low').length;

    if (missingCount > 0) {
      recommendations.push(
        `Upload evidence for ${missingCount} control(s) that currently have no supporting documentation.`
      );
    }

    if (lowCount > 0) {
      recommendations.push(
        `Consider adding additional evidence for ${lowCount} control(s) that only have single documents.`
      );
    }

    const coveragePercent = totalControls > 0 ? Math.round((coveredControls / totalControls) * 100) : 0;

    if (coveragePercent < 50) {
      recommendations.push(
        'Evidence coverage is below 50%. Prioritize uploading documentation for critical controls.'
      );
    } else if (coveragePercent < 80) {
      recommendations.push(
        'Good progress on evidence collection. Focus on filling remaining gaps to reach 80% coverage.'
      );
    } else {
      recommendations.push(
        'Strong evidence coverage. Review quality of existing evidence for completeness.'
      );
    }

    return {
      auditId,
      totalControls,
      coveredControls,
      coveragePercent,
      gaps,
      recommendations,
    };
  }

  /**
   * Classify all unclassified evidence for an audit
   */
  async classifyAuditEvidence(auditId: string): Promise<{ classified: number; results: ClassificationResult[] }> {
    const evidence = await prisma.evidenceFile.findMany({
      where: {
        auditId,
        documentType: null,
      },
    });

    const results: ClassificationResult[] = [];

    for (const file of evidence) {
      try {
        const result = await this.classifyEvidence(file.id);
        results.push(result);
      } catch (error) {
        console.error(`Failed to classify evidence ${file.id}:`, error);
      }
    }

    return {
      classified: results.length,
      results,
    };
  }

  /**
   * Get classification summary for an audit
   */
  async getClassificationSummary(auditId: string): Promise<{
    total: number;
    classified: number;
    byType: Record<string, number>;
    duplicates: number;
    avgConfidence: number;
  }> {
    const evidence = await prisma.evidenceFile.findMany({
      where: { auditId },
      select: {
        documentType: true,
        classificationConfidence: true,
        isDuplicate: true,
      },
    });

    const total = evidence.length;
    const classified = evidence.filter((e) => e.documentType !== null).length;
    const duplicates = evidence.filter((e) => e.isDuplicate).length;

    const byType: Record<string, number> = {};
    let totalConfidence = 0;
    let confidenceCount = 0;

    for (const e of evidence) {
      if (e.documentType) {
        byType[e.documentType] = (byType[e.documentType] || 0) + 1;
      }
      if (e.classificationConfidence !== null) {
        totalConfidence += e.classificationConfidence;
        confidenceCount++;
      }
    }

    return {
      total,
      classified,
      byType,
      duplicates,
      avgConfidence: confidenceCount > 0 ? Math.round((totalConfidence / confidenceCount) * 100) / 100 : 0,
    };
  }
}

export const evidenceClassificationService = new EvidenceClassificationService();
export default evidenceClassificationService;
