import { Request } from 'express';
import prisma from './prisma';

export type AuditAction =
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'register'
  | 'password_change'
  | 'password_reset_request'
  | 'password_reset_complete'
  | 'token_refresh'
  | 'session_expired';

export interface AuditLogDetails {
  email?: string;
  userId?: string;
  reason?: string;
  [key: string]: any;
}

export async function logAuditEvent(
  organizationId: string | null,
  userId: string | null,
  action: AuditAction,
  resourceType: string,
  resourceId: string | null,
  details: AuditLogDetails,
  req: Request
): Promise<void> {
  try {
    // Only log if we have an organizationId
    if (!organizationId) {
      console.log(`Audit log skipped (no org): ${action}`, details);
      return;
    }

    await prisma.auditLog.create({
      data: {
        organizationId,
        userId,
        action,
        resourceType,
        resourceId,
        details,
        ipAddress: req.ip || req.headers['x-forwarded-for']?.toString() || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      },
    });
  } catch (error) {
    console.error('Failed to create audit log:', error);
    // Don't throw - audit logging should not break the main flow
  }
}

// Convenience function for auth events
export async function logAuthEvent(
  req: Request,
  action: AuditAction,
  organizationId: string | null,
  userId: string | null,
  details: AuditLogDetails
): Promise<void> {
  return logAuditEvent(
    organizationId,
    userId,
    action,
    'authentication',
    userId,
    details,
    req
  );
}
