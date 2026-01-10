import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate } from '../middleware/auth';
import puppeteer from 'puppeteer';

const router = Router();

// All routes require authentication
router.use(authenticate);

// POST /api/reports/audit/:id - Generate a report
router.post('/audit/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { type } = req.body; // 'full', 'executive', 'gap_analysis', 'remediation'
    const organizationId = req.user!.organizationId;

    // Validate report type
    const validTypes = ['full', 'executive', 'gap_analysis', 'remediation'];
    if (!validTypes.includes(type)) {
      res.status(400).json({ error: 'Invalid report type' });
      return;
    }

    // Verify audit exists and belongs to user's organization
    const audit = await prisma.audit.findFirst({
      where: { id, organizationId },
      include: {
        organization: true,
        aiSystems: { include: { aiSystem: true } },
        frameworks: { include: { framework: true } },
        responses: true,
      },
    });

    if (!audit) {
      res.status(404).json({ error: 'Audit not found' });
      return;
    }

    // Build download URL based on report type
    let downloadUrl = `/api/reports/audit/${id}`;
    if (type === 'executive') {
      downloadUrl = `/api/reports/executive-summary/${id}`;
    } else if (type === 'gap_analysis') {
      downloadUrl = `/api/reports/audit/${id}?type=gap_analysis`;
    } else if (type === 'remediation') {
      downloadUrl = `/api/reports/audit/${id}?type=remediation`;
    }

    // Return success - the actual PDF generation happens on GET/download
    res.json({
      success: true,
      message: 'Report generation initiated',
      auditId: id,
      reportType: type,
      downloadUrl,
    });

  } catch (error) {
    console.error('Report generation error:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

// GET /api/reports/audit/:id - Download audit report as PDF
router.get('/audit/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        organization: {
          select: {
            name: true,
          },
        },
        package: {
          select: {
            name: true,
          },
        },
        createdBy: {
          select: {
            fullName: true,
            email: true,
          },
        },
        frameworks: {
          include: {
            framework: {
              select: {
                name: true,
              },
            },
          },
        },
        aiSystems: {
          include: {
            aiSystem: {
              select: {
                name: true,
                description: true,
              },
            },
          },
        },
        responses: {
          include: {
            question: {
              select: {
                questionText: true,
              },
            },
          },
        },
        evidenceFiles: {
          select: {
            id: true,
            fileName: true,
            description: true,
            fileType: true,
          },
        },
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Identify gaps (responses with score < 70%)
    const gaps = audit.responses
      .filter((r: any) => r.aiScore !== null && Number(r.aiScore) < 70)
      .sort((a: any, b: any) => (Number(a.aiScore) || 0) - (Number(b.aiScore) || 0));

    // Collect all recommendations
    const recommendations: { question: string; items: string[] }[] = [];
    audit.responses.forEach((r) => {
      if (r.aiRecommendations && Array.isArray(r.aiRecommendations) && (r.aiRecommendations as string[]).length > 0) {
        recommendations.push({
          question: r.question.questionText,
          items: r.aiRecommendations as string[],
        });
      }
    });

    // Determine score color
    const getScoreColor = (score: number | null) => {
      if (score === null) return '#64748b';
      if (score >= 80) return '#059669';
      if (score >= 60) return '#d97706';
      return '#dc2626';
    };

    // Trial watermark if applicable
    const watermarkStyle = audit.isTrial
      ? `
        <div style="
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 100px;
          font-weight: bold;
          color: rgba(255, 0, 0, 0.1);
          z-index: 1000;
          pointer-events: none;
        ">TRIAL</div>
      `
      : '';

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body {
            font-family: 'Arial', sans-serif;
            margin: 0;
            padding: 30px;
            background: white;
            color: #1e293b;
            font-size: 12px;
            line-height: 1.5;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2px solid #2563eb;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .logo {
            font-size: 28px;
            font-weight: bold;
            color: #2563eb;
          }
          .report-title {
            font-size: 24px;
            color: #1e293b;
            font-weight: bold;
          }
          .report-date {
            font-size: 12px;
            color: #64748b;
          }
          .section {
            margin-bottom: 25px;
          }
          .section-title {
            font-size: 16px;
            font-weight: bold;
            color: #1e293b;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 8px;
            margin-bottom: 15px;
          }
          .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 15px;
          }
          .info-item {
            background: #f8fafc;
            padding: 12px;
            border-radius: 6px;
          }
          .info-label {
            font-size: 10px;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .info-value {
            font-size: 14px;
            font-weight: 600;
            color: #1e293b;
            margin-top: 4px;
          }
          .score-card {
            background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
            padding: 25px;
            border-radius: 12px;
            text-align: center;
            margin-bottom: 25px;
          }
          .score-value {
            font-size: 64px;
            font-weight: bold;
          }
          .score-label {
            font-size: 14px;
            color: #64748b;
          }
          .certification-badge {
            display: inline-block;
            padding: 8px 20px;
            border-radius: 20px;
            font-weight: bold;
            margin-top: 10px;
            text-transform: uppercase;
            letter-spacing: 1px;
          }
          .badge-platinum { background: #fef3c7; color: #92400e; }
          .badge-gold { background: #fef3c7; color: #b45309; }
          .badge-silver { background: #e2e8f0; color: #475569; }
          .badge-bronze { background: #fed7aa; color: #c2410c; }
          .framework-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 12px;
            background: #f8fafc;
            border-radius: 6px;
            margin-bottom: 8px;
          }
          .framework-name {
            font-weight: 600;
          }
          .framework-score {
            font-weight: bold;
            padding: 4px 10px;
            border-radius: 4px;
          }
          .compliance-status {
            font-size: 11px;
            padding: 3px 8px;
            border-radius: 10px;
            margin-left: 10px;
          }
          .status-compliant { background: #d1fae5; color: #059669; }
          .status-non_compliant { background: #fee2e2; color: #dc2626; }
          .status-partial { background: #fef3c7; color: #d97706; }
          .status-pending { background: #e2e8f0; color: #64748b; }
          .gap-item {
            background: #fef2f2;
            border-left: 4px solid #dc2626;
            padding: 12px;
            margin-bottom: 10px;
            border-radius: 0 6px 6px 0;
          }
          .gap-title {
            font-weight: 600;
            color: #dc2626;
            margin-bottom: 4px;
          }
          .gap-feedback {
            color: #64748b;
            font-size: 11px;
          }
          .gap-score {
            font-weight: bold;
            color: #dc2626;
          }
          .recommendation-item {
            background: #eff6ff;
            border-left: 4px solid #2563eb;
            padding: 12px;
            margin-bottom: 10px;
            border-radius: 0 6px 6px 0;
          }
          .recommendation-question {
            font-size: 11px;
            color: #64748b;
            margin-bottom: 8px;
          }
          .recommendation-list {
            margin: 0;
            padding-left: 20px;
          }
          .recommendation-list li {
            margin-bottom: 4px;
          }
          .ai-systems-list {
            margin: 0;
            padding-left: 20px;
          }
          .ai-systems-list li {
            margin-bottom: 8px;
          }
          .footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px solid #e2e8f0;
            text-align: center;
            color: #64748b;
            font-size: 10px;
          }
          .trial-notice {
            background: #fef2f2;
            border: 2px solid #ef4444;
            color: #dc2626;
            padding: 15px;
            margin-bottom: 25px;
            font-weight: bold;
            text-align: center;
            border-radius: 6px;
          }
          @media print {
            body { -webkit-print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        ${watermarkStyle}

        <div class="header">
          <div>
            <div class="logo">AuditAI</div>
            <div class="report-title">${audit.name}</div>
            <div class="report-date">Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
          </div>
          <div style="text-align: right;">
            <div class="info-label">Organization</div>
            <div style="font-weight: bold; font-size: 14px;">${audit.organization.name}</div>
          </div>
        </div>

        ${audit.isTrial ? '<div class="trial-notice">This is a TRIAL report and is not valid for compliance purposes.</div>' : ''}

        <!-- Score Card -->
        <div class="score-card">
          <div class="score-value" style="color: ${getScoreColor(audit.overallScore ? Number(audit.overallScore) : null)}">
            ${audit.overallScore !== null ? `${audit.overallScore}%` : 'N/A'}
          </div>
          <div class="score-label">Overall Compliance Score</div>
          ${audit.certificationLevel ? `
            <div class="certification-badge badge-${audit.certificationLevel}">
              ${audit.certificationLevel} Certification
            </div>
          ` : ''}
        </div>

        <!-- Audit Information -->
        <div class="section">
          <div class="section-title">Audit Information</div>
          <div class="info-grid">
            <div class="info-item">
              <div class="info-label">Status</div>
              <div class="info-value">${audit.status.replace(/_/g, ' ').toUpperCase()}</div>
            </div>
            <div class="info-item">
              <div class="info-label">Package</div>
              <div class="info-value">${audit.package.name}</div>
            </div>
            <div class="info-item">
              <div class="info-label">Created By</div>
              <div class="info-value">${audit.createdBy.fullName}</div>
            </div>
            <div class="info-item">
              <div class="info-label">Audit Date</div>
              <div class="info-value">${new Date(audit.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
            </div>
          </div>
          ${audit.description ? `<p style="margin-top: 15px; color: #64748b;">${audit.description}</p>` : ''}
        </div>

        <!-- Frameworks -->
        <div class="section">
          <div class="section-title">Framework Results</div>
          ${audit.frameworks.length > 0 ? audit.frameworks.map((f: any) => `
            <div class="framework-item">
              <div>
                <span class="framework-name">${f.framework.name}</span>
                <span class="compliance-status status-${f.complianceStatus}">
                  ${f.complianceStatus.replace(/_/g, ' ')}
                </span>
              </div>
              <span class="framework-score" style="background: ${getScoreColor(f.score ? Number(f.score) : null)}22; color: ${getScoreColor(f.score ? Number(f.score) : null)}">
                ${f.score !== null ? `${f.score}%` : 'N/A'}
              </span>
            </div>
          `).join('') : '<p style="color: #64748b;">No frameworks assessed.</p>'}
        </div>

        <!-- AI Systems -->
        <div class="section">
          <div class="section-title">AI Systems Audited</div>
          ${audit.aiSystems.length > 0 ? `
            <ul class="ai-systems-list">
              ${audit.aiSystems.map((s: any) => `
                <li>
                  <strong>${s.aiSystem.name}</strong>
                  ${s.aiSystem.description ? `<br><span style="color: #64748b; font-size: 11px;">${s.aiSystem.description}</span>` : ''}
                </li>
              `).join('')}
            </ul>
          ` : '<p style="color: #64748b;">No AI systems selected.</p>'}
        </div>

        <!-- Identified Gaps -->
        ${gaps.length > 0 ? `
          <div class="section">
            <div class="section-title">Identified Gaps (${gaps.length})</div>
            ${gaps.map((gap: any) => `
              <div class="gap-item">
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                  <div class="gap-title">${gap.question.questionText}</div>
                  <span class="gap-score">${Math.round(Number(gap.aiScore))}%</span>
                </div>
                ${gap.aiFeedback ? `<div class="gap-feedback">${gap.aiFeedback}</div>` : ''}
              </div>
            `).join('')}
          </div>
        ` : ''}

        <!-- Recommendations -->
        ${recommendations.length > 0 ? `
          <div class="section">
            <div class="section-title">Recommendations</div>
            ${recommendations.map((rec) => `
              <div class="recommendation-item">
                <div class="recommendation-question">${rec.question}</div>
                <ul class="recommendation-list">
                  ${rec.items.map((item) => `<li>${item}</li>`).join('')}
                </ul>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <!-- All Questions and Responses -->
        ${audit.responses.length > 0 ? `
          <div class="section" style="page-break-before: always;">
            <div class="section-title">Detailed Question Responses (${audit.responses.length})</div>
            ${audit.responses.map((r: any, index: number) => `
              <div style="background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 12px; border-left: 4px solid ${getScoreColor(r.aiScore ? Number(r.aiScore) : null)};">
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                  <strong style="font-size: 12px;">Q${index + 1}: ${r.question.questionText}</strong>
                  <span style="font-weight: bold; color: ${getScoreColor(r.aiScore ? Number(r.aiScore) : null)}; padding: 2px 8px; background: ${getScoreColor(r.aiScore ? Number(r.aiScore) : null)}15; border-radius: 4px;">
                    ${r.aiScore !== null ? `${Math.round(Number(r.aiScore))}%` : 'N/A'}
                  </span>
                </div>
                <div style="font-size: 11px; color: #475569; margin-bottom: 6px;">
                  <strong>Response:</strong> ${typeof r.responseValue === 'object' ? JSON.stringify(r.responseValue) : r.responseValue || 'No response'}
                </div>
                ${r.aiFeedback ? `<div style="font-size: 11px; color: #64748b; margin-top: 6px;"><strong>Feedback:</strong> ${r.aiFeedback}</div>` : ''}
                ${r.skipped ? `<div style="font-size: 11px; color: #d97706; margin-top: 4px;"><em>Skipped: ${r.skipReason || 'No reason provided'}</em></div>` : ''}
              </div>
            `).join('')}
          </div>
        ` : ''}

        <!-- Evidence Files -->
        ${audit.evidenceFiles && audit.evidenceFiles.length > 0 ? `
          <div class="section">
            <div class="section-title">Supporting Evidence (${audit.evidenceFiles.length} files)</div>
            <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
              <thead>
                <tr style="background: #f1f5f9;">
                  <th style="padding: 8px; text-align: left; border-bottom: 2px solid #e2e8f0;">#</th>
                  <th style="padding: 8px; text-align: left; border-bottom: 2px solid #e2e8f0;">File Name</th>
                  <th style="padding: 8px; text-align: left; border-bottom: 2px solid #e2e8f0;">Type</th>
                  <th style="padding: 8px; text-align: left; border-bottom: 2px solid #e2e8f0;">Description</th>
                </tr>
              </thead>
              <tbody>
                ${audit.evidenceFiles.map((ef: any, idx: number) => `
                  <tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 8px;">${idx + 1}</td>
                    <td style="padding: 8px;">${ef.fileName}</td>
                    <td style="padding: 8px;">${ef.fileType || 'N/A'}</td>
                    <td style="padding: 8px;">${ef.description || '-'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}

        <div class="footer">
          <p>This report was generated by AuditAI - AI-Powered Compliance Audit Platform</p>
          <p>Report ID: ${audit.id} | Generated: ${new Date().toISOString()}</p>
        </div>
      </body>
      </html>
    `;

    // Generate PDF using puppeteer
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '20px',
        right: '20px',
        bottom: '20px',
        left: '20px',
      },
    });

    await browser.close();

    // Set headers for PDF download
    const fileName = `audit-report-${audit.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${Date.now()}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Download audit report error:', error);
    res.status(500).json({ message: 'Failed to generate audit report PDF' });
  }
});

// GET /api/reports/executive-summary/:id - Download executive summary as PDF (2-3 pages)
router.get('/executive-summary/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        organization: {
          select: {
            name: true,
          },
        },
        package: {
          select: {
            name: true,
          },
        },
        createdBy: {
          select: {
            fullName: true,
          },
        },
        frameworks: {
          include: {
            framework: {
              select: {
                name: true,
              },
            },
          },
        },
        aiSystems: {
          include: {
            aiSystem: {
              select: {
                name: true,
              },
            },
          },
        },
        responses: {
          select: {
            aiScore: true,
            aiRecommendations: true,
          },
        },
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Calculate key metrics
    const totalResponses = audit.responses.length;
    const scoredResponses = audit.responses.filter((r: any) => r.aiScore !== null);
    const avgScore = scoredResponses.length > 0
      ? Math.round(scoredResponses.reduce((sum: number, r: any) => sum + Number(r.aiScore), 0) / scoredResponses.length)
      : null;

    const highRiskCount = audit.responses.filter((r: any) => r.aiScore !== null && Number(r.aiScore) < 50).length;
    const mediumRiskCount = audit.responses.filter((r: any) => r.aiScore !== null && Number(r.aiScore) >= 50 && Number(r.aiScore) < 70).length;
    const lowRiskCount = audit.responses.filter((r: any) => r.aiScore !== null && Number(r.aiScore) >= 70).length;

    // Get top 5 recommendations
    const topRecommendations: string[] = [];
    audit.responses.forEach((r) => {
      if (r.aiRecommendations && Array.isArray(r.aiRecommendations)) {
        (r.aiRecommendations as string[]).slice(0, 2).forEach(rec => {
          if (topRecommendations.length < 5 && !topRecommendations.includes(rec)) {
            topRecommendations.push(rec);
          }
        });
      }
    });

    // Determine score color
    const getScoreColor = (score: number | null) => {
      if (score === null) return '#64748b';
      if (score >= 80) return '#059669';
      if (score >= 60) return '#d97706';
      return '#dc2626';
    };

    // Trial watermark if applicable
    const watermarkStyle = audit.isTrial
      ? `
        <div style="
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 100px;
          font-weight: bold;
          color: rgba(255, 0, 0, 0.1);
          z-index: 1000;
          pointer-events: none;
        ">TRIAL</div>
      `
      : '';

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          @page {
            size: A4;
            margin: 20mm;
          }
          body {
            font-family: 'Arial', sans-serif;
            margin: 0;
            padding: 30px;
            background: white;
            color: #1e293b;
            font-size: 12px;
            line-height: 1.6;
          }
          .header {
            text-align: center;
            border-bottom: 3px solid #2563eb;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .logo {
            font-size: 32px;
            font-weight: bold;
            color: #2563eb;
            margin-bottom: 5px;
          }
          .report-title {
            font-size: 28px;
            color: #1e293b;
            font-weight: bold;
            margin: 10px 0 5px 0;
          }
          .report-subtitle {
            font-size: 14px;
            color: #64748b;
          }
          .executive-summary-title {
            font-size: 18px;
            font-weight: bold;
            color: #1e293b;
            margin-bottom: 15px;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 8px;
          }
          .key-metrics {
            display: flex;
            justify-content: space-around;
            margin: 30px 0;
            text-align: center;
          }
          .metric-card {
            background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
            padding: 20px 30px;
            border-radius: 12px;
            min-width: 120px;
          }
          .metric-value {
            font-size: 36px;
            font-weight: bold;
          }
          .metric-label {
            font-size: 11px;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .section {
            margin-bottom: 25px;
          }
          .section-title {
            font-size: 16px;
            font-weight: bold;
            color: #1e293b;
            margin-bottom: 12px;
          }
          .summary-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
          }
          .summary-item {
            background: #f8fafc;
            padding: 15px;
            border-radius: 8px;
          }
          .summary-label {
            font-size: 10px;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .summary-value {
            font-size: 14px;
            font-weight: 600;
            color: #1e293b;
            margin-top: 4px;
          }
          .risk-chart {
            display: flex;
            justify-content: space-around;
            margin: 20px 0;
          }
          .risk-item {
            text-align: center;
            padding: 15px 25px;
            border-radius: 8px;
          }
          .risk-high { background: #fee2e2; color: #dc2626; }
          .risk-medium { background: #fef3c7; color: #d97706; }
          .risk-low { background: #d1fae5; color: #059669; }
          .risk-count {
            font-size: 28px;
            font-weight: bold;
          }
          .risk-label {
            font-size: 11px;
            text-transform: uppercase;
          }
          .frameworks-list {
            margin: 0;
            padding: 0;
            list-style: none;
          }
          .frameworks-list li {
            display: flex;
            justify-content: space-between;
            padding: 10px 15px;
            background: #f8fafc;
            margin-bottom: 8px;
            border-radius: 6px;
          }
          .framework-score {
            font-weight: bold;
            padding: 2px 10px;
            border-radius: 4px;
          }
          .recommendations-list {
            margin: 0;
            padding-left: 20px;
          }
          .recommendations-list li {
            margin-bottom: 8px;
            line-height: 1.5;
          }
          .certification-badge {
            display: inline-block;
            padding: 8px 20px;
            border-radius: 20px;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-top: 10px;
          }
          .badge-platinum { background: #fef3c7; color: #92400e; }
          .badge-gold { background: #fef3c7; color: #b45309; }
          .badge-silver { background: #e2e8f0; color: #475569; }
          .badge-bronze { background: #fed7aa; color: #c2410c; }
          .footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px solid #e2e8f0;
            text-align: center;
            color: #64748b;
            font-size: 10px;
          }
          .trial-notice {
            background: #fef2f2;
            border: 2px solid #ef4444;
            color: #dc2626;
            padding: 12px;
            margin-bottom: 25px;
            font-weight: bold;
            text-align: center;
            border-radius: 6px;
          }
          @media print {
            body { -webkit-print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        ${watermarkStyle}

        <div class="header">
          <div class="logo">AuditAI</div>
          <div class="report-title">Executive Summary</div>
          <div class="report-subtitle">${audit.name}</div>
          <div class="report-subtitle">${audit.organization.name} | ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
        </div>

        ${audit.isTrial ? '<div class="trial-notice">This is a TRIAL report and is not valid for compliance purposes.</div>' : ''}

        <!-- Key Metrics -->
        <div class="key-metrics">
          <div class="metric-card">
            <div class="metric-value" style="color: ${getScoreColor(audit.overallScore ? Number(audit.overallScore) : avgScore)}">
              ${audit.overallScore !== null ? audit.overallScore : (avgScore !== null ? avgScore : 'N/A')}${audit.overallScore !== null || avgScore !== null ? '%' : ''}
            </div>
            <div class="metric-label">Overall Score</div>
            ${audit.certificationLevel ? `
              <div class="certification-badge badge-${audit.certificationLevel}">
                ${audit.certificationLevel}
              </div>
            ` : ''}
          </div>
          <div class="metric-card">
            <div class="metric-value" style="color: #2563eb">${totalResponses}</div>
            <div class="metric-label">Questions Assessed</div>
          </div>
          <div class="metric-card">
            <div class="metric-value" style="color: #8b5cf6">${audit.frameworks.length}</div>
            <div class="metric-label">Frameworks</div>
          </div>
          <div class="metric-card">
            <div class="metric-value" style="color: #06b6d4">${audit.aiSystems.length}</div>
            <div class="metric-label">AI Systems</div>
          </div>
        </div>

        <!-- Risk Distribution -->
        <div class="section">
          <div class="section-title">Risk Distribution</div>
          <div class="risk-chart">
            <div class="risk-item risk-high">
              <div class="risk-count">${highRiskCount}</div>
              <div class="risk-label">High Risk</div>
            </div>
            <div class="risk-item risk-medium">
              <div class="risk-count">${mediumRiskCount}</div>
              <div class="risk-label">Medium Risk</div>
            </div>
            <div class="risk-item risk-low">
              <div class="risk-count">${lowRiskCount}</div>
              <div class="risk-label">Low Risk</div>
            </div>
          </div>
        </div>

        <!-- Audit Details -->
        <div class="section">
          <div class="section-title">Audit Details</div>
          <div class="summary-grid">
            <div class="summary-item">
              <div class="summary-label">Audit Package</div>
              <div class="summary-value">${audit.package.name}</div>
            </div>
            <div class="summary-item">
              <div class="summary-label">Status</div>
              <div class="summary-value">${audit.status.replace(/_/g, ' ').toUpperCase()}</div>
            </div>
            <div class="summary-item">
              <div class="summary-label">Conducted By</div>
              <div class="summary-value">${audit.createdBy.fullName}</div>
            </div>
            <div class="summary-item">
              <div class="summary-label">Completion Date</div>
              <div class="summary-value">${audit.completedAt ? new Date(audit.completedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'In Progress'}</div>
            </div>
          </div>
        </div>

        <!-- Framework Results -->
        ${audit.frameworks.length > 0 ? `
          <div class="section">
            <div class="section-title">Framework Results</div>
            <ul class="frameworks-list">
              ${audit.frameworks.map((f: any) => `
                <li>
                  <span>${f.framework.name}</span>
                  <span class="framework-score" style="background: ${getScoreColor(f.score ? Number(f.score) : null)}22; color: ${getScoreColor(f.score ? Number(f.score) : null)}">
                    ${f.score !== null ? `${f.score}%` : 'N/A'}
                  </span>
                </li>
              `).join('')}
            </ul>
          </div>
        ` : ''}

        <!-- AI Systems -->
        ${audit.aiSystems.length > 0 ? `
          <div class="section">
            <div class="section-title">AI Systems Assessed</div>
            <ul class="frameworks-list">
              ${audit.aiSystems.map((s: any) => `
                <li>
                  <span>${s.aiSystem.name}</span>
                </li>
              `).join('')}
            </ul>
          </div>
        ` : ''}

        <!-- Key Recommendations -->
        ${topRecommendations.length > 0 ? `
          <div class="section">
            <div class="section-title">Key Recommendations</div>
            <ol class="recommendations-list">
              ${topRecommendations.map(rec => `<li>${rec}</li>`).join('')}
            </ol>
          </div>
        ` : ''}

        <div class="footer">
          <p>This executive summary was generated by AuditAI - AI-Powered Compliance Audit Platform</p>
          <p>Audit ID: ${audit.id} | Report Generated: ${new Date().toISOString()}</p>
        </div>
      </body>
      </html>
    `;

    // Generate PDF using puppeteer
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '15mm',
        right: '15mm',
        bottom: '15mm',
        left: '15mm',
      },
    });

    await browser.close();

    // Set headers for PDF download
    const fileName = `executive-summary-${audit.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${Date.now()}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Download executive summary error:', error);
    res.status(500).json({ message: 'Failed to generate executive summary PDF' });
  }
});

export default router;
