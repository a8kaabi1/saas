import { Router, Request, Response } from 'express';
import { authenticateToken } from '../middleware/auth';
import enhancedAuditLogService from '../services/enhancedAuditLogService';
import { AuditLogSeverity, AuditLogCategory } from '@prisma/client';

const router = Router();

// Apply authentication to all routes
router.use(authenticateToken);

/**
 * GET /api/enhanced-audit-logs
 * Search and filter audit logs with pagination
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const {
      page = '1',
      pageSize = '50',
      startDate,
      endDate,
      userId,
      action,
      resourceType,
      resourceId,
      severity,
      category,
      outcome,
      search,
    } = req.query;

    const filters = {
      startDate: startDate ? new Date(startDate as string) : undefined,
      endDate: endDate ? new Date(endDate as string) : undefined,
      userId: userId as string | undefined,
      action: action as string | undefined,
      resourceType: resourceType as string | undefined,
      resourceId: resourceId as string | undefined,
      severity: severity as AuditLogSeverity | undefined,
      category: category as AuditLogCategory | undefined,
      outcome: outcome as string | undefined,
      searchTerm: search as string | undefined,
    };

    const result = await enhancedAuditLogService.searchLogs(
      user.organizationId,
      filters,
      parseInt(page as string),
      parseInt(pageSize as string)
    );

    res.json(result);
  } catch (error: any) {
    console.error('[EnhancedAuditLogs] Search error:', error);
    res.status(500).json({ error: error.message || 'Failed to search audit logs' });
  }
});

/**
 * GET /api/enhanced-audit-logs/dashboard
 * Get dashboard metrics
 */
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { startDate, endDate } = req.query;

    const metrics = await enhancedAuditLogService.getDashboardMetrics(
      user.organizationId,
      startDate ? new Date(startDate as string) : undefined,
      endDate ? new Date(endDate as string) : undefined
    );

    res.json(metrics);
  } catch (error: any) {
    console.error('[EnhancedAuditLogs] Dashboard error:', error);
    res.status(500).json({ error: error.message || 'Failed to get dashboard metrics' });
  }
});

/**
 * GET /api/enhanced-audit-logs/retention-policy
 * Get retention policy settings
 */
router.get('/retention-policy', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    // Only org admins can view retention policies
    if (user.role !== 'org_admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    const policy = await enhancedAuditLogService.getRetentionPolicy(user.organizationId);
    res.json(policy);
  } catch (error: any) {
    console.error('[EnhancedAuditLogs] Get policy error:', error);
    res.status(500).json({ error: error.message || 'Failed to get retention policy' });
  }
});

/**
 * PUT /api/enhanced-audit-logs/retention-policy
 * Update retention policy settings
 */
router.put('/retention-policy', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    // Only org admins can update retention policies
    if (user.role !== 'org_admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    const {
      defaultRetention,
      authRetention,
      securityRetention,
      complianceRetention,
      autoExportEnabled,
      siemEndpoint,
      siemApiKey,
      siemFormat,
      archiveEnabled,
      archiveLocation,
    } = req.body;

    const policy = await enhancedAuditLogService.updateRetentionPolicy(
      user.organizationId,
      {
        defaultRetention,
        authRetention,
        securityRetention,
        complianceRetention,
        autoExportEnabled,
        siemEndpoint,
        siemApiKey,
        siemFormat,
        archiveEnabled,
        archiveLocation,
      }
    );

    res.json(policy);
  } catch (error: any) {
    console.error('[EnhancedAuditLogs] Update policy error:', error);
    res.status(500).json({ error: error.message || 'Failed to update retention policy' });
  }
});

/**
 * POST /api/enhanced-audit-logs/export
 * Export logs to file
 */
router.post('/export', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { format = 'json', startDate, endDate, categories } = req.body;

    const exported = await enhancedAuditLogService.exportLogs(
      user.organizationId,
      {
        format,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        categories,
      }
    );

    const contentType = format === 'json' ? 'application/json' :
      format === 'csv' ? 'text/csv' : 'text/plain';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${Date.now()}.${format}"`);
    res.send(exported);
  } catch (error: any) {
    console.error('[EnhancedAuditLogs] Export error:', error);
    res.status(500).json({ error: error.message || 'Failed to export logs' });
  }
});

/**
 * POST /api/enhanced-audit-logs/export-siem
 * Export logs to SIEM system
 */
router.post('/export-siem', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    // Only org admins can trigger SIEM export
    if (user.role !== 'org_admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    const { logIds, format = 'json' } = req.body;

    const result = await enhancedAuditLogService.exportToSIEM(
      user.organizationId,
      logIds,
      format
    );

    res.json(result);
  } catch (error: any) {
    console.error('[EnhancedAuditLogs] SIEM export error:', error);
    res.status(500).json({ error: error.message || 'Failed to export to SIEM' });
  }
});

/**
 * GET /api/enhanced-audit-logs/verify-integrity
 * Verify log integrity chain
 */
router.get('/verify-integrity', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { limit = '100' } = req.query;

    const result = await enhancedAuditLogService.verifyIntegrity(
      user.organizationId,
      parseInt(limit as string)
    );

    res.json(result);
  } catch (error: any) {
    console.error('[EnhancedAuditLogs] Verify integrity error:', error);
    res.status(500).json({ error: error.message || 'Failed to verify integrity' });
  }
});

/**
 * POST /api/enhanced-audit-logs/apply-retention
 * Apply retention policy and delete expired logs
 */
router.post('/apply-retention', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    // Only org admins can apply retention
    if (user.role !== 'org_admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    const result = await enhancedAuditLogService.applyRetentionPolicy(user.organizationId);

    res.json(result);
  } catch (error: any) {
    console.error('[EnhancedAuditLogs] Apply retention error:', error);
    res.status(500).json({ error: error.message || 'Failed to apply retention policy' });
  }
});

/**
 * GET /api/enhanced-audit-logs/categories
 * Get available log categories
 */
router.get('/categories', async (_req: Request, res: Response) => {
  const categories = [
    { value: 'authentication', label: 'Authentication', description: 'Login, logout, password changes' },
    { value: 'authorization', label: 'Authorization', description: 'Permission and role changes' },
    { value: 'data_access', label: 'Data Access', description: 'Read operations on sensitive data' },
    { value: 'data_modification', label: 'Data Modification', description: 'Create, update, delete operations' },
    { value: 'configuration', label: 'Configuration', description: 'System settings changes' },
    { value: 'security', label: 'Security', description: 'Security-related events' },
    { value: 'compliance', label: 'Compliance', description: 'Compliance-related actions' },
    { value: 'integration', label: 'Integration', description: 'External system interactions' },
    { value: 'system', label: 'System', description: 'System events' },
  ];

  res.json(categories);
});

/**
 * GET /api/enhanced-audit-logs/severities
 * Get available log severities
 */
router.get('/severities', async (_req: Request, res: Response) => {
  const severities = [
    { value: 'info', label: 'Info', color: 'blue' },
    { value: 'warning', label: 'Warning', color: 'yellow' },
    { value: 'error', label: 'Error', color: 'red' },
    { value: 'critical', label: 'Critical', color: 'purple' },
  ];

  res.json(severities);
});

export default router;
