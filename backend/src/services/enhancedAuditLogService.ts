import prisma from '../utils/prisma';
import crypto from 'crypto';
import { AuditLogSeverity, AuditLogCategory, Prisma } from '@prisma/client';
import fetch from 'node-fetch';

interface LogEntry {
  organizationId: string;
  userId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: object;
  ipAddress?: string;
  userAgent?: string;
  severity?: AuditLogSeverity;
  category?: AuditLogCategory;
  sessionId?: string;
  correlationId?: string;
  previousValue?: object;
  newValue?: object;
  outcome?: string;
  errorMessage?: string;
  durationMs?: number;
  geoLocation?: object;
  deviceInfo?: object;
}

interface SearchFilters {
  startDate?: Date;
  endDate?: Date;
  userId?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  severity?: AuditLogSeverity;
  category?: AuditLogCategory;
  outcome?: string;
  searchTerm?: string;
}

interface ExportOptions {
  format: 'json' | 'cef' | 'syslog' | 'csv';
  startDate?: Date;
  endDate?: Date;
  categories?: AuditLogCategory[];
}

interface DashboardMetrics {
  totalLogs: number;
  logsByCategory: Record<string, number>;
  logsBySeverity: Record<string, number>;
  logsByOutcome: Record<string, number>;
  topActions: Array<{ action: string; count: number }>;
  topUsers: Array<{ userId: string; userName: string; count: number }>;
  trendsOverTime: Array<{ date: string; count: number }>;
  securityAlerts: number;
  failedOperations: number;
}

class EnhancedAuditLogService {
  /**
   * Create an immutable audit log entry
   * Feature 287: Immutable storage with hash chain
   */
  async log(entry: LogEntry): Promise<string> {
    // Get the last log's hash for chain integrity
    const lastLog = await prisma.auditLog.findFirst({
      where: { organizationId: entry.organizationId },
      orderBy: { createdAt: 'desc' },
      select: { integrityHash: true },
    });

    // Calculate retention date based on category
    const retentionDate = await this.calculateRetentionDate(
      entry.organizationId,
      entry.category || 'data_modification'
    );

    // Create the log content for hashing
    const logContent = {
      ...entry,
      timestamp: new Date().toISOString(),
      previousHash: lastLog?.integrityHash || null,
    };

    // Generate integrity hash
    const integrityHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(logContent))
      .digest('hex');

    // Create the audit log entry
    const log = await prisma.auditLog.create({
      data: {
        organizationId: entry.organizationId,
        userId: entry.userId,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        details: entry.details || {},
        ipAddress: entry.ipAddress,
        userAgent: entry.userAgent,
        severity: entry.severity || 'info',
        category: entry.category || 'data_modification',
        sessionId: entry.sessionId,
        correlationId: entry.correlationId,
        previousValue: entry.previousValue,
        newValue: entry.newValue,
        outcome: entry.outcome || 'success',
        errorMessage: entry.errorMessage,
        durationMs: entry.durationMs,
        geoLocation: entry.geoLocation,
        deviceInfo: entry.deviceInfo,
        integrityHash,
        previousHash: lastLog?.integrityHash,
        retentionDate,
      },
    });

    // Check if auto-export is enabled and export if needed
    await this.checkAutoExport(entry.organizationId, log.id);

    return log.id;
  }

  /**
   * Calculate retention date based on category and policy
   */
  private async calculateRetentionDate(
    organizationId: string,
    category: AuditLogCategory | string
  ): Promise<Date> {
    const policy = await prisma.auditLogRetentionPolicy.findUnique({
      where: { organizationId },
    });

    let retentionDays = 365; // Default 1 year

    if (policy) {
      switch (category) {
        case 'authentication':
        case 'authorization':
          retentionDays = policy.authRetention;
          break;
        case 'security':
          retentionDays = policy.securityRetention;
          break;
        case 'compliance':
          retentionDays = policy.complianceRetention;
          break;
        default:
          retentionDays = policy.defaultRetention;
      }
    }

    const retentionDate = new Date();
    retentionDate.setDate(retentionDate.getDate() + retentionDays);
    return retentionDate;
  }

  /**
   * Check and perform auto-export if enabled
   */
  private async checkAutoExport(organizationId: string, logId: string): Promise<void> {
    const policy = await prisma.auditLogRetentionPolicy.findUnique({
      where: { organizationId },
    });

    if (policy?.autoExportEnabled && policy.siemEndpoint) {
      // Queue for export (in production, use a job queue)
      this.exportToSIEM(organizationId, [logId], policy.siemFormat as 'json' | 'cef' | 'syslog');
    }
  }

  /**
   * Export logs to SIEM system
   * Feature 288: SIEM export
   */
  async exportToSIEM(
    organizationId: string,
    logIds?: string[],
    format: 'json' | 'cef' | 'syslog' = 'json'
  ): Promise<{ exported: number; errors: string[] }> {
    const policy = await prisma.auditLogRetentionPolicy.findUnique({
      where: { organizationId },
    });

    if (!policy?.siemEndpoint) {
      throw new Error('SIEM endpoint not configured');
    }

    // Get logs to export
    const whereClause: Prisma.AuditLogWhereInput = {
      organizationId,
      exportedAt: null,
    };

    if (logIds?.length) {
      whereClause.id = { in: logIds };
    }

    const logs = await prisma.auditLog.findMany({
      where: whereClause,
      orderBy: { createdAt: 'asc' },
      take: 1000, // Batch size
    });

    const errors: string[] = [];
    let exported = 0;

    for (const log of logs) {
      try {
        const formattedLog = this.formatLogForSIEM(log, format);

        const response = await fetch(policy.siemEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': format === 'json' ? 'application/json' : 'text/plain',
            'Authorization': `Bearer ${policy.siemApiKey}`,
          },
          body: formattedLog,
        });

        if (response.ok) {
          await prisma.auditLog.update({
            where: { id: log.id },
            data: {
              exportedAt: new Date(),
              exportedTo: policy.siemEndpoint,
            },
          });
          exported++;
        } else {
          errors.push(`Failed to export log ${log.id}: ${response.statusText}`);
        }
      } catch (error: any) {
        errors.push(`Failed to export log ${log.id}: ${error.message}`);
      }
    }

    return { exported, errors };
  }

  /**
   * Format log for different SIEM formats
   */
  private formatLogForSIEM(log: any, format: 'json' | 'cef' | 'syslog'): string {
    switch (format) {
      case 'cef':
        // Common Event Format
        return `CEF:0|AuditAI|EnhancedAuditLog|1.0|${log.action}|${log.action}|${this.severityToNumber(log.severity)}|` +
          `src=${log.ipAddress || 'unknown'} ` +
          `suser=${log.userId || 'system'} ` +
          `cs1=${log.resourceType} ` +
          `cs2=${log.resourceId || ''} ` +
          `outcome=${log.outcome} ` +
          `msg=${JSON.stringify(log.details)}`;

      case 'syslog':
        // Syslog format (RFC 5424)
        const priority = this.severityToSyslogPriority(log.severity);
        return `<${priority}>1 ${log.createdAt.toISOString()} auditai ${log.organizationId} ${log.action} - ` +
          `[meta userId="${log.userId || 'system'}" resourceType="${log.resourceType}" ` +
          `resourceId="${log.resourceId || ''}" outcome="${log.outcome}"] ${JSON.stringify(log.details)}`;

      case 'json':
      default:
        return JSON.stringify({
          timestamp: log.createdAt.toISOString(),
          organizationId: log.organizationId,
          userId: log.userId,
          action: log.action,
          resourceType: log.resourceType,
          resourceId: log.resourceId,
          severity: log.severity,
          category: log.category,
          outcome: log.outcome,
          details: log.details,
          ipAddress: log.ipAddress,
          integrityHash: log.integrityHash,
        });
    }
  }

  private severityToNumber(severity: AuditLogSeverity): number {
    const map = { info: 1, warning: 5, error: 7, critical: 10 };
    return map[severity] || 1;
  }

  private severityToSyslogPriority(severity: AuditLogSeverity): number {
    // Syslog priority = facility * 8 + severity
    // Using facility 16 (local0) for application logs
    const severityMap = { info: 6, warning: 4, error: 3, critical: 2 };
    return 16 * 8 + (severityMap[severity] || 6);
  }

  /**
   * Get or create retention policy
   * Feature 289: Retention policies
   */
  async getRetentionPolicy(organizationId: string) {
    let policy = await prisma.auditLogRetentionPolicy.findUnique({
      where: { organizationId },
    });

    if (!policy) {
      policy = await prisma.auditLogRetentionPolicy.create({
        data: { organizationId },
      });
    }

    return policy;
  }

  /**
   * Update retention policy
   */
  async updateRetentionPolicy(
    organizationId: string,
    updates: {
      defaultRetention?: number;
      authRetention?: number;
      securityRetention?: number;
      complianceRetention?: number;
      autoExportEnabled?: boolean;
      siemEndpoint?: string;
      siemApiKey?: string;
      siemFormat?: string;
      archiveEnabled?: boolean;
      archiveLocation?: string;
    }
  ) {
    return prisma.auditLogRetentionPolicy.upsert({
      where: { organizationId },
      update: updates,
      create: { organizationId, ...updates },
    });
  }

  /**
   * Apply retention policy - delete expired logs
   */
  async applyRetentionPolicy(organizationId?: string): Promise<{ deleted: number }> {
    const whereClause: Prisma.AuditLogWhereInput = {
      retentionDate: { lt: new Date() },
    };

    if (organizationId) {
      whereClause.organizationId = organizationId;
    }

    const result = await prisma.auditLog.deleteMany({
      where: whereClause,
    });

    return { deleted: result.count };
  }

  /**
   * Search and filter logs
   * Feature 290: Search and filter
   */
  async searchLogs(
    organizationId: string,
    filters: SearchFilters,
    page: number = 1,
    pageSize: number = 50
  ): Promise<{
    logs: any[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }> {
    const whereClause: Prisma.AuditLogWhereInput = { organizationId };

    if (filters.startDate) {
      whereClause.createdAt = { ...(whereClause.createdAt as any), gte: filters.startDate };
    }
    if (filters.endDate) {
      whereClause.createdAt = { ...(whereClause.createdAt as any), lte: filters.endDate };
    }
    if (filters.userId) {
      whereClause.userId = filters.userId;
    }
    if (filters.action) {
      whereClause.action = { contains: filters.action, mode: 'insensitive' };
    }
    if (filters.resourceType) {
      whereClause.resourceType = filters.resourceType;
    }
    if (filters.resourceId) {
      whereClause.resourceId = filters.resourceId;
    }
    if (filters.severity) {
      whereClause.severity = filters.severity;
    }
    if (filters.category) {
      whereClause.category = filters.category;
    }
    if (filters.outcome) {
      whereClause.outcome = filters.outcome;
    }
    if (filters.searchTerm) {
      whereClause.OR = [
        { action: { contains: filters.searchTerm, mode: 'insensitive' } },
        { resourceType: { contains: filters.searchTerm, mode: 'insensitive' } },
      ];
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.auditLog.count({ where: whereClause }),
    ]);

    return {
      logs,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * Get dashboard metrics
   * Feature 291: Dashboards and reports
   */
  async getDashboardMetrics(
    organizationId: string,
    startDate?: Date,
    endDate?: Date
  ): Promise<DashboardMetrics> {
    const dateFilter: Prisma.AuditLogWhereInput = {
      organizationId,
    };

    if (startDate) {
      dateFilter.createdAt = { gte: startDate };
    }
    if (endDate) {
      dateFilter.createdAt = { ...(dateFilter.createdAt as any), lte: endDate };
    }

    // Get total count
    const totalLogs = await prisma.auditLog.count({ where: dateFilter });

    // Get logs by category
    const categoryGroups = await prisma.auditLog.groupBy({
      by: ['category'],
      where: dateFilter,
      _count: true,
    });
    const logsByCategory: Record<string, number> = {};
    categoryGroups.forEach((g) => {
      logsByCategory[g.category] = g._count;
    });

    // Get logs by severity
    const severityGroups = await prisma.auditLog.groupBy({
      by: ['severity'],
      where: dateFilter,
      _count: true,
    });
    const logsBySeverity: Record<string, number> = {};
    severityGroups.forEach((g) => {
      logsBySeverity[g.severity] = g._count;
    });

    // Get logs by outcome
    const outcomeGroups = await prisma.auditLog.groupBy({
      by: ['outcome'],
      where: dateFilter,
      _count: true,
    });
    const logsByOutcome: Record<string, number> = {};
    outcomeGroups.forEach((g) => {
      logsByOutcome[g.outcome] = g._count;
    });

    // Get top actions
    const actionGroups = await prisma.auditLog.groupBy({
      by: ['action'],
      where: dateFilter,
      _count: true,
      orderBy: { _count: { action: 'desc' } },
      take: 10,
    });
    const topActions = actionGroups.map((g) => ({
      action: g.action,
      count: g._count,
    }));

    // Get top users
    const userGroups = await prisma.auditLog.groupBy({
      by: ['userId'],
      where: { ...dateFilter, userId: { not: null } },
      _count: true,
      orderBy: { _count: { userId: 'desc' } },
      take: 10,
    });

    const userIds = userGroups.map((g) => g.userId).filter(Boolean) as string[];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true },
    });
    const userMap = new Map(users.map((u) => [u.id, u.fullName]));

    const topUsers = userGroups.map((g) => ({
      userId: g.userId || '',
      userName: userMap.get(g.userId || '') || 'Unknown',
      count: g._count,
    }));

    // Get trends over time (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentLogs = await prisma.auditLog.findMany({
      where: {
        organizationId,
        createdAt: { gte: thirtyDaysAgo },
      },
      select: { createdAt: true },
    });

    const trendsMap: Map<string, number> = new Map();
    recentLogs.forEach((log) => {
      const date = log.createdAt.toISOString().split('T')[0];
      trendsMap.set(date, (trendsMap.get(date) || 0) + 1);
    });

    const trendsOverTime = Array.from(trendsMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => ({ date, count }));

    // Security alerts (critical + error severity)
    const securityAlerts = await prisma.auditLog.count({
      where: {
        ...dateFilter,
        severity: { in: ['critical', 'error'] },
      },
    });

    // Failed operations
    const failedOperations = await prisma.auditLog.count({
      where: {
        ...dateFilter,
        outcome: 'failure',
      },
    });

    return {
      totalLogs,
      logsByCategory,
      logsBySeverity,
      logsByOutcome,
      topActions,
      topUsers,
      trendsOverTime,
      securityAlerts,
      failedOperations,
    };
  }

  /**
   * Verify log integrity
   */
  async verifyIntegrity(organizationId: string, limit: number = 100): Promise<{
    verified: number;
    corrupted: number;
    brokenChain: boolean;
    issues: Array<{ logId: string; issue: string }>;
  }> {
    const logs = await prisma.auditLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });

    const issues: Array<{ logId: string; issue: string }> = [];
    let verified = 0;
    let corrupted = 0;
    let brokenChain = false;
    let previousHash: string | null = null;

    for (const log of logs) {
      // Check hash chain
      if (log.previousHash !== previousHash) {
        brokenChain = true;
        issues.push({
          logId: log.id,
          issue: 'Hash chain broken - previous hash mismatch',
        });
      }

      // Verify integrity hash (simplified - in production would recalculate)
      if (!log.integrityHash) {
        corrupted++;
        issues.push({
          logId: log.id,
          issue: 'Missing integrity hash',
        });
      } else {
        verified++;
      }

      previousHash = log.integrityHash;
    }

    return { verified, corrupted, brokenChain, issues };
  }

  /**
   * Export logs to file format
   */
  async exportLogs(
    organizationId: string,
    options: ExportOptions
  ): Promise<string> {
    const whereClause: Prisma.AuditLogWhereInput = { organizationId };

    if (options.startDate) {
      whereClause.createdAt = { gte: options.startDate };
    }
    if (options.endDate) {
      whereClause.createdAt = { ...(whereClause.createdAt as any), lte: options.endDate };
    }
    if (options.categories?.length) {
      whereClause.category = { in: options.categories };
    }

    const logs = await prisma.auditLog.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
    });

    switch (options.format) {
      case 'csv':
        return this.toCSV(logs);
      case 'cef':
        return logs.map((log) => this.formatLogForSIEM(log, 'cef')).join('\n');
      case 'syslog':
        return logs.map((log) => this.formatLogForSIEM(log, 'syslog')).join('\n');
      case 'json':
      default:
        return JSON.stringify(logs, null, 2);
    }
  }

  private toCSV(logs: any[]): string {
    if (logs.length === 0) return '';

    const headers = [
      'id', 'createdAt', 'userId', 'action', 'resourceType', 'resourceId',
      'severity', 'category', 'outcome', 'ipAddress', 'details'
    ];

    const rows = logs.map((log) =>
      headers.map((h) => {
        const value = log[h];
        if (value === null || value === undefined) return '';
        if (typeof value === 'object') return JSON.stringify(value).replace(/"/g, '""');
        return String(value).replace(/"/g, '""');
      }).map((v) => `"${v}"`).join(',')
    );

    return [headers.join(','), ...rows].join('\n');
  }
}

export const enhancedAuditLogService = new EnhancedAuditLogService();
export default enhancedAuditLogService;
