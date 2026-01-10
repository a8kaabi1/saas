import { PrismaClient, RbacModule, RbacAction, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

// Default role configurations
const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, { module: RbacModule; action: RbacAction }[]> = {
  org_admin: [
    // Full access to everything
    { module: 'audits', action: 'manage' },
    { module: 'ai_systems', action: 'manage' },
    { module: 'risks', action: 'manage' },
    { module: 'vendors', action: 'manage' },
    { module: 'policies', action: 'manage' },
    { module: 'certificates', action: 'manage' },
    { module: 'users', action: 'manage' },
    { module: 'organization', action: 'manage' },
    { module: 'billing', action: 'manage' },
    { module: 'reports', action: 'manage' },
    { module: 'audit_logs', action: 'manage' },
    { module: 'integrations', action: 'manage' },
    { module: 'ai_credits', action: 'manage' },
  ],
  audit_manager: [
    { module: 'audits', action: 'manage' },
    { module: 'audits', action: 'approve' },
    { module: 'ai_systems', action: 'read' },
    { module: 'ai_systems', action: 'update' },
    { module: 'risks', action: 'read' },
    { module: 'risks', action: 'update' },
    { module: 'vendors', action: 'read' },
    { module: 'policies', action: 'read' },
    { module: 'policies', action: 'update' },
    { module: 'certificates', action: 'read' },
    { module: 'reports', action: 'manage' },
    { module: 'audit_logs', action: 'read' },
    { module: 'ai_credits', action: 'read' },
  ],
  contributor: [
    { module: 'audits', action: 'read' },
    { module: 'audits', action: 'update' },
    { module: 'ai_systems', action: 'read' },
    { module: 'ai_systems', action: 'create' },
    { module: 'ai_systems', action: 'update' },
    { module: 'risks', action: 'read' },
    { module: 'risks', action: 'create' },
    { module: 'risks', action: 'update' },
    { module: 'policies', action: 'read' },
    { module: 'reports', action: 'read' },
    { module: 'ai_credits', action: 'read' },
  ],
  risk_vendor_manager: [
    { module: 'audits', action: 'read' },
    { module: 'ai_systems', action: 'read' },
    { module: 'risks', action: 'manage' },
    { module: 'vendors', action: 'manage' },
    { module: 'policies', action: 'read' },
    { module: 'reports', action: 'read' },
  ],
  viewer: [
    { module: 'audits', action: 'read' },
    { module: 'ai_systems', action: 'read' },
    { module: 'risks', action: 'read' },
    { module: 'vendors', action: 'read' },
    { module: 'policies', action: 'read' },
    { module: 'certificates', action: 'read' },
    { module: 'reports', action: 'read' },
  ],
};

interface Permission {
  module: RbacModule;
  action: RbacAction;
  conditions?: Record<string, any>;
}

interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
  conditions?: Record<string, any>;
}

class RbacService {
  // Initialize default system roles for an organization
  async initializeSystemRoles(organizationId: string): Promise<void> {
    const roles: UserRole[] = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager', 'viewer'];

    for (const roleName of roles) {
      const existingRole = await prisma.customRole.findUnique({
        where: {
          organizationId_name: { organizationId, name: roleName }
        }
      });

      if (!existingRole) {
        const role = await prisma.customRole.create({
          data: {
            organizationId,
            name: roleName,
            description: this.getRoleDescription(roleName),
            isSystemRole: true,
            priority: this.getRolePriority(roleName),
          }
        });

        // Create permissions for the role
        const permissions = DEFAULT_ROLE_PERMISSIONS[roleName] || [];
        for (const perm of permissions) {
          await prisma.rolePermission.create({
            data: {
              roleId: role.id,
              module: perm.module,
              action: perm.action,
            }
          });
        }
      }
    }
  }

  private getRoleDescription(role: UserRole): string {
    const descriptions: Record<UserRole, string> = {
      org_admin: 'Full administrative access to all organization features',
      audit_manager: 'Manage audits, policies, and compliance activities',
      contributor: 'Contribute to audits and manage AI systems',
      risk_vendor_manager: 'Manage risks and vendor relationships',
      viewer: 'Read-only access to organization data',
    };
    return descriptions[role] || 'Custom role';
  }

  private getRolePriority(role: UserRole): number {
    const priorities: Record<UserRole, number> = {
      org_admin: 100,
      audit_manager: 80,
      risk_vendor_manager: 60,
      contributor: 40,
      viewer: 20,
    };
    return priorities[role] || 0;
  }

  // Create a new custom role
  async createRole(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      parentRoleId?: string;
      color?: string;
      icon?: string;
      permissions: Permission[];
    },
    createdById: string
  ) {
    // Check if role name already exists
    const existing = await prisma.customRole.findUnique({
      where: {
        organizationId_name: { organizationId, name: data.name }
      }
    });

    if (existing) {
      throw new Error('A role with this name already exists');
    }

    // Create the role
    const role = await prisma.customRole.create({
      data: {
        organizationId,
        name: data.name,
        description: data.description,
        parentRoleId: data.parentRoleId,
        color: data.color,
        icon: data.icon,
        createdById,
      }
    });

    // Create permissions
    for (const perm of data.permissions) {
      await prisma.rolePermission.create({
        data: {
          roleId: role.id,
          module: perm.module,
          action: perm.action,
          conditions: perm.conditions || {},
        }
      });
    }

    return this.getRoleWithPermissions(role.id);
  }

  // Get role with all permissions (including inherited)
  async getRoleWithPermissions(roleId: string) {
    const role = await prisma.customRole.findUnique({
      where: { id: roleId },
      include: {
        permissions: true,
        parentRole: {
          include: {
            permissions: true,
          }
        },
        childRoles: true,
        _count: {
          select: { userAssignments: true }
        }
      }
    });

    if (!role) {
      return null;
    }

    // Collect all permissions including inherited ones
    const allPermissions = [...role.permissions];

    // Add inherited permissions from parent role
    if (role.parentRole) {
      for (const parentPerm of role.parentRole.permissions) {
        const exists = allPermissions.some(
          p => p.module === parentPerm.module && p.action === parentPerm.action
        );
        if (!exists) {
          allPermissions.push({ ...parentPerm, inherited: true } as any);
        }
      }
    }

    return {
      ...role,
      allPermissions,
      userCount: role._count.userAssignments,
    };
  }

  // List all roles for an organization
  async listRoles(organizationId: string, includeInactive = false) {
    const where: any = { organizationId };
    if (!includeInactive) {
      where.isActive = true;
    }

    const roles = await prisma.customRole.findMany({
      where,
      include: {
        permissions: true,
        parentRole: true,
        _count: {
          select: { userAssignments: { where: { isActive: true } } }
        }
      },
      orderBy: { priority: 'desc' }
    });

    return roles.map(role => ({
      ...role,
      userCount: role._count.userAssignments,
    }));
  }

  // Update role
  async updateRole(
    roleId: string,
    data: {
      name?: string;
      description?: string;
      parentRoleId?: string | null;
      color?: string;
      icon?: string;
      isActive?: boolean;
    }
  ) {
    const role = await prisma.customRole.findUnique({ where: { id: roleId } });
    if (!role) {
      throw new Error('Role not found');
    }

    if (role.isSystemRole && data.name) {
      throw new Error('Cannot rename system roles');
    }

    return prisma.customRole.update({
      where: { id: roleId },
      data,
      include: { permissions: true }
    });
  }

  // Update role permissions
  async updateRolePermissions(roleId: string, permissions: Permission[]) {
    const role = await prisma.customRole.findUnique({ where: { id: roleId } });
    if (!role) {
      throw new Error('Role not found');
    }

    // Delete existing permissions
    await prisma.rolePermission.deleteMany({ where: { roleId } });

    // Create new permissions
    for (const perm of permissions) {
      await prisma.rolePermission.create({
        data: {
          roleId,
          module: perm.module,
          action: perm.action,
          conditions: perm.conditions || {},
        }
      });
    }

    return this.getRoleWithPermissions(roleId);
  }

  // Delete role (soft delete)
  async deleteRole(roleId: string) {
    const role = await prisma.customRole.findUnique({
      where: { id: roleId },
      include: { _count: { select: { userAssignments: { where: { isActive: true } } } } }
    });

    if (!role) {
      throw new Error('Role not found');
    }

    if (role.isSystemRole) {
      throw new Error('Cannot delete system roles');
    }

    if (role._count.userAssignments > 0) {
      throw new Error('Cannot delete role with active user assignments');
    }

    return prisma.customRole.update({
      where: { id: roleId },
      data: { isActive: false }
    });
  }

  // Assign role to user
  async assignRoleToUser(
    userId: string,
    roleId: string,
    options: {
      isPrimary?: boolean;
      expiresAt?: Date;
      reason?: string;
      assignedById?: string;
    } = {}
  ) {
    const role = await prisma.customRole.findUnique({ where: { id: roleId } });
    if (!role || !role.isActive) {
      throw new Error('Role not found or inactive');
    }

    // Check if assignment already exists
    const existing = await prisma.userRoleAssignment.findUnique({
      where: {
        userId_roleId: { userId, roleId }
      }
    });

    if (existing && existing.isActive) {
      throw new Error('User already has this role');
    }

    // If setting as primary, unset other primary roles
    if (options.isPrimary) {
      await prisma.userRoleAssignment.updateMany({
        where: { userId, isPrimary: true },
        data: { isPrimary: false }
      });
    }

    if (existing) {
      // Reactivate existing assignment
      return prisma.userRoleAssignment.update({
        where: { id: existing.id },
        data: {
          isActive: true,
          isPrimary: options.isPrimary ?? false,
          expiresAt: options.expiresAt,
          reason: options.reason,
          assignedById: options.assignedById,
          assignedAt: new Date(),
          revokedAt: null,
          revokedById: null,
          revokedReason: null,
        },
        include: { role: true }
      });
    }

    return prisma.userRoleAssignment.create({
      data: {
        userId,
        roleId,
        isPrimary: options.isPrimary ?? false,
        expiresAt: options.expiresAt,
        reason: options.reason,
        assignedById: options.assignedById,
      },
      include: { role: true }
    });
  }

  // Revoke role from user
  async revokeRoleFromUser(
    userId: string,
    roleId: string,
    revokedById?: string,
    reason?: string
  ) {
    const assignment = await prisma.userRoleAssignment.findUnique({
      where: {
        userId_roleId: { userId, roleId }
      }
    });

    if (!assignment || !assignment.isActive) {
      throw new Error('Role assignment not found');
    }

    return prisma.userRoleAssignment.update({
      where: { id: assignment.id },
      data: {
        isActive: false,
        revokedAt: new Date(),
        revokedById,
        revokedReason: reason,
      }
    });
  }

  // Get user roles
  async getUserRoles(userId: string, includeInactive = false) {
    const where: any = { userId };
    if (!includeInactive) {
      where.isActive = true;
      where.OR = [
        { expiresAt: null },
        { expiresAt: { gt: new Date() } }
      ];
    }

    const assignments = await prisma.userRoleAssignment.findMany({
      where,
      include: {
        role: {
          include: {
            permissions: true,
            parentRole: {
              include: { permissions: true }
            }
          }
        }
      },
      orderBy: { role: { priority: 'desc' } }
    });

    return assignments;
  }

  // Check if user has permission
  async checkPermission(
    userId: string,
    organizationId: string,
    module: RbacModule,
    action: RbacAction,
    resourceId?: string
  ): Promise<PermissionCheckResult> {
    // Get user's legacy role for backwards compatibility
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true }
    });

    if (!user) {
      return { allowed: false, reason: 'User not found' };
    }

    // Check legacy role permissions first
    const legacyPermissions = DEFAULT_ROLE_PERMISSIONS[user.role] || [];
    const hasLegacyPermission = legacyPermissions.some(
      p => p.module === module && (p.action === action || p.action === 'manage')
    );

    if (hasLegacyPermission) {
      return { allowed: true, reason: 'Legacy role permission' };
    }

    // Check custom role assignments
    const roleAssignments = await this.getUserRoles(userId);

    for (const assignment of roleAssignments) {
      const role = assignment.role;

      // Check direct role permissions
      for (const perm of role.permissions) {
        if (perm.module === module && (perm.action === action || perm.action === 'manage')) {
          return {
            allowed: true,
            reason: `Role: ${role.name}`,
            conditions: perm.conditions as Record<string, any>
          };
        }
      }

      // Check inherited permissions
      if (role.parentRole) {
        for (const perm of role.parentRole.permissions) {
          if (perm.module === module && (perm.action === action || perm.action === 'manage')) {
            return {
              allowed: true,
              reason: `Inherited from: ${role.parentRole.name}`,
              conditions: perm.conditions as Record<string, any>
            };
          }
        }
      }
    }

    // Check resource-level permissions if resourceId provided
    if (resourceId) {
      const resourcePermission = await prisma.resourcePermission.findFirst({
        where: {
          userId,
          resourceType: module,
          resourceId,
          action: { in: [action, 'manage'] },
          OR: [
            { expiresAt: null },
            { expiresAt: { gt: new Date() } }
          ]
        }
      });

      if (resourcePermission) {
        return { allowed: true, reason: 'Resource-level permission' };
      }

      // Also check role-based resource permissions
      for (const assignment of roleAssignments) {
        const roleResourcePerm = await prisma.resourcePermission.findFirst({
          where: {
            roleId: assignment.roleId,
            resourceType: module,
            resourceId,
            action: { in: [action, 'manage'] },
            OR: [
              { expiresAt: null },
              { expiresAt: { gt: new Date() } }
            ]
          }
        });

        if (roleResourcePerm) {
          return { allowed: true, reason: `Resource permission via role: ${assignment.role.name}` };
        }
      }
    }

    return { allowed: false, reason: 'Permission denied' };
  }

  // Grant resource-level permission
  async grantResourcePermission(
    targetUserId: string | null,
    targetRoleId: string | null,
    resourceType: RbacModule,
    resourceId: string,
    action: RbacAction,
    options: {
      grantedById?: string;
      expiresAt?: Date;
      reason?: string;
    } = {}
  ) {
    if (!targetUserId && !targetRoleId) {
      throw new Error('Must specify either userId or roleId');
    }

    return prisma.resourcePermission.create({
      data: {
        userId: targetUserId,
        roleId: targetRoleId,
        resourceType,
        resourceId,
        action,
        grantedById: options.grantedById,
        expiresAt: options.expiresAt,
        reason: options.reason,
      }
    });
  }

  // Revoke resource-level permission
  async revokeResourcePermission(permissionId: string) {
    return prisma.resourcePermission.delete({
      where: { id: permissionId }
    });
  }

  // Get resource permissions
  async getResourcePermissions(resourceType: RbacModule, resourceId: string) {
    return prisma.resourcePermission.findMany({
      where: {
        resourceType,
        resourceId,
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: new Date() } }
        ]
      },
      include: {
        role: true,
      }
    });
  }

  // Process expired role assignments
  async processExpiredAssignments(): Promise<number> {
    const result = await prisma.userRoleAssignment.updateMany({
      where: {
        isActive: true,
        expiresAt: {
          not: null,
          lt: new Date()
        }
      },
      data: {
        isActive: false,
        revokedAt: new Date(),
        revokedReason: 'Expired'
      }
    });

    return result.count;
  }

  // Get permission summary for a user
  async getUserPermissionSummary(userId: string, organizationId: string) {
    const roles = await this.getUserRoles(userId);
    const permissions: Map<string, Set<string>> = new Map();

    // Collect all permissions from all roles
    for (const assignment of roles) {
      const role = assignment.role;

      for (const perm of role.permissions) {
        if (!permissions.has(perm.module)) {
          permissions.set(perm.module, new Set());
        }
        permissions.get(perm.module)!.add(perm.action);
      }

      // Include inherited permissions
      if (role.parentRole) {
        for (const perm of role.parentRole.permissions) {
          if (!permissions.has(perm.module)) {
            permissions.set(perm.module, new Set());
          }
          permissions.get(perm.module)!.add(perm.action);
        }
      }
    }

    // Convert to serializable format
    const summary: Record<string, string[]> = {};
    for (const [module, actions] of permissions) {
      summary[module] = Array.from(actions);
    }

    return {
      userId,
      roles: roles.map(r => ({
        id: r.role.id,
        name: r.role.name,
        isPrimary: r.isPrimary,
        expiresAt: r.expiresAt,
      })),
      permissions: summary,
    };
  }
}

export const rbacService = new RbacService();
export default rbacService;
