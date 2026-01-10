import express from 'express';
import { PrismaClient, RbacModule, RbacAction } from '@prisma/client';
import { authenticateToken } from '../middleware/auth';
import rbacService from '../services/rbacService';

const router = express.Router();
const prisma = new PrismaClient();

// Middleware to check if user is org_admin
const requireOrgAdmin = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const user = (req as any).user;
  if (user.role !== 'org_admin') {
    return res.status(403).json({ error: 'Only organization admins can manage roles' });
  }
  next();
};

// Get all roles
router.get('/roles', authenticateToken, async (req, res) => {
  try {
    const user = (req as any).user;
    const includeInactive = req.query.includeInactive === 'true';

    const roles = await rbacService.listRoles(user.organizationId, includeInactive);
    res.json(roles);
  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// Get single role with permissions
router.get('/roles/:id', authenticateToken, async (req, res) => {
  try {
    const role = await rbacService.getRoleWithPermissions(req.params.id);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    res.json(role);
  } catch (error) {
    console.error('Error fetching role:', error);
    res.status(500).json({ error: 'Failed to fetch role' });
  }
});

// Create new role
router.post('/roles', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;
    const { name, description, parentRoleId, color, icon, permissions } = req.body;

    if (!name || !permissions || !Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Name and permissions are required' });
    }

    const role = await rbacService.createRole(
      user.organizationId,
      { name, description, parentRoleId, color, icon, permissions },
      user.id
    );

    res.status(201).json(role);
  } catch (error: any) {
    console.error('Error creating role:', error);
    res.status(400).json({ error: error.message || 'Failed to create role' });
  }
});

// Update role
router.put('/roles/:id', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const { name, description, parentRoleId, color, icon, isActive } = req.body;

    const role = await rbacService.updateRole(req.params.id, {
      name,
      description,
      parentRoleId,
      color,
      icon,
      isActive,
    });

    res.json(role);
  } catch (error: any) {
    console.error('Error updating role:', error);
    res.status(400).json({ error: error.message || 'Failed to update role' });
  }
});

// Update role permissions
router.put('/roles/:id/permissions', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const { permissions } = req.body;

    if (!permissions || !Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Permissions array is required' });
    }

    const role = await rbacService.updateRolePermissions(req.params.id, permissions);
    res.json(role);
  } catch (error: any) {
    console.error('Error updating role permissions:', error);
    res.status(400).json({ error: error.message || 'Failed to update permissions' });
  }
});

// Delete role
router.delete('/roles/:id', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    await rbacService.deleteRole(req.params.id);
    res.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting role:', error);
    res.status(400).json({ error: error.message || 'Failed to delete role' });
  }
});

// Get user's roles
router.get('/users/:userId/roles', authenticateToken, async (req, res) => {
  try {
    const user = (req as any).user;
    const targetUserId = req.params.userId;

    // Users can view their own roles, admins can view anyone's
    if (targetUserId !== user.id && user.role !== 'org_admin') {
      return res.status(403).json({ error: 'Not authorized to view this user\'s roles' });
    }

    const roles = await rbacService.getUserRoles(targetUserId);
    res.json(roles);
  } catch (error) {
    console.error('Error fetching user roles:', error);
    res.status(500).json({ error: 'Failed to fetch user roles' });
  }
});

// Get user's permission summary
router.get('/users/:userId/permissions', authenticateToken, async (req, res) => {
  try {
    const user = (req as any).user;
    const targetUserId = req.params.userId;

    // Users can view their own permissions, admins can view anyone's
    if (targetUserId !== user.id && user.role !== 'org_admin') {
      return res.status(403).json({ error: 'Not authorized to view this user\'s permissions' });
    }

    const summary = await rbacService.getUserPermissionSummary(targetUserId, user.organizationId);
    res.json(summary);
  } catch (error) {
    console.error('Error fetching user permissions:', error);
    res.status(500).json({ error: 'Failed to fetch user permissions' });
  }
});

// Assign role to user
router.post('/users/:userId/roles', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;
    const targetUserId = req.params.userId;
    const { roleId, isPrimary, expiresAt, reason } = req.body;

    if (!roleId) {
      return res.status(400).json({ error: 'roleId is required' });
    }

    const assignment = await rbacService.assignRoleToUser(targetUserId, roleId, {
      isPrimary,
      expiresAt: expiresAt ? new Date(expiresAt) : undefined,
      reason,
      assignedById: user.id,
    });

    res.status(201).json(assignment);
  } catch (error: any) {
    console.error('Error assigning role:', error);
    res.status(400).json({ error: error.message || 'Failed to assign role' });
  }
});

// Revoke role from user
router.delete('/users/:userId/roles/:roleId', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;
    const { userId, roleId } = req.params;
    const { reason } = req.body || {};

    await rbacService.revokeRoleFromUser(userId, roleId, user.id, reason);
    res.json({ success: true });
  } catch (error: any) {
    console.error('Error revoking role:', error);
    res.status(400).json({ error: error.message || 'Failed to revoke role' });
  }
});

// Check permission
router.get('/check', authenticateToken, async (req, res) => {
  try {
    const user = (req as any).user;
    const { module, action, resourceId } = req.query;

    if (!module || !action) {
      return res.status(400).json({ error: 'module and action are required' });
    }

    const result = await rbacService.checkPermission(
      user.id,
      user.organizationId,
      module as RbacModule,
      action as RbacAction,
      resourceId as string
    );

    res.json(result);
  } catch (error) {
    console.error('Error checking permission:', error);
    res.status(500).json({ error: 'Failed to check permission' });
  }
});

// Resource-level permissions

// Get resource permissions
router.get('/resources/:resourceType/:resourceId/permissions', authenticateToken, async (req, res) => {
  try {
    const { resourceType, resourceId } = req.params;

    const permissions = await rbacService.getResourcePermissions(
      resourceType as RbacModule,
      resourceId
    );

    res.json(permissions);
  } catch (error) {
    console.error('Error fetching resource permissions:', error);
    res.status(500).json({ error: 'Failed to fetch resource permissions' });
  }
});

// Grant resource permission
router.post('/resources/:resourceType/:resourceId/permissions', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;
    const { resourceType, resourceId } = req.params;
    const { userId, roleId, action, expiresAt, reason } = req.body;

    if (!action) {
      return res.status(400).json({ error: 'action is required' });
    }

    if (!userId && !roleId) {
      return res.status(400).json({ error: 'Either userId or roleId is required' });
    }

    const permission = await rbacService.grantResourcePermission(
      userId || null,
      roleId || null,
      resourceType as RbacModule,
      resourceId,
      action as RbacAction,
      {
        grantedById: user.id,
        expiresAt: expiresAt ? new Date(expiresAt) : undefined,
        reason,
      }
    );

    res.status(201).json(permission);
  } catch (error: any) {
    console.error('Error granting resource permission:', error);
    res.status(400).json({ error: error.message || 'Failed to grant permission' });
  }
});

// Revoke resource permission
router.delete('/resources/permissions/:permissionId', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    await rbacService.revokeResourcePermission(req.params.permissionId);
    res.json({ success: true });
  } catch (error: any) {
    console.error('Error revoking resource permission:', error);
    res.status(400).json({ error: error.message || 'Failed to revoke permission' });
  }
});

// Initialize system roles (admin only, typically called once)
router.post('/initialize', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;
    await rbacService.initializeSystemRoles(user.organizationId);
    res.json({ success: true, message: 'System roles initialized' });
  } catch (error) {
    console.error('Error initializing roles:', error);
    res.status(500).json({ error: 'Failed to initialize roles' });
  }
});

// Get available modules and actions
router.get('/modules', authenticateToken, async (req, res) => {
  try {
    const modules: { module: string; label: string; actions: { action: string; label: string }[] }[] = [
      {
        module: 'audits',
        label: 'Audits',
        actions: [
          { action: 'read', label: 'View audits' },
          { action: 'create', label: 'Create audits' },
          { action: 'update', label: 'Edit audits' },
          { action: 'delete', label: 'Delete audits' },
          { action: 'approve', label: 'Approve audits' },
          { action: 'export', label: 'Export audit data' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'ai_systems',
        label: 'AI Systems',
        actions: [
          { action: 'read', label: 'View AI systems' },
          { action: 'create', label: 'Register AI systems' },
          { action: 'update', label: 'Edit AI systems' },
          { action: 'delete', label: 'Delete AI systems' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'risks',
        label: 'Risk Management',
        actions: [
          { action: 'read', label: 'View risks' },
          { action: 'create', label: 'Create risks' },
          { action: 'update', label: 'Edit risks' },
          { action: 'delete', label: 'Delete risks' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'vendors',
        label: 'Vendors',
        actions: [
          { action: 'read', label: 'View vendors' },
          { action: 'create', label: 'Add vendors' },
          { action: 'update', label: 'Edit vendors' },
          { action: 'delete', label: 'Remove vendors' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'policies',
        label: 'Policies',
        actions: [
          { action: 'read', label: 'View policies' },
          { action: 'create', label: 'Create policies' },
          { action: 'update', label: 'Edit policies' },
          { action: 'delete', label: 'Delete policies' },
          { action: 'approve', label: 'Approve policies' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'certificates',
        label: 'Certificates',
        actions: [
          { action: 'read', label: 'View certificates' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'users',
        label: 'User Management',
        actions: [
          { action: 'read', label: 'View users' },
          { action: 'create', label: 'Invite users' },
          { action: 'update', label: 'Edit users' },
          { action: 'delete', label: 'Remove users' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'organization',
        label: 'Organization Settings',
        actions: [
          { action: 'read', label: 'View settings' },
          { action: 'update', label: 'Edit settings' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'billing',
        label: 'Billing',
        actions: [
          { action: 'read', label: 'View billing' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'reports',
        label: 'Reports',
        actions: [
          { action: 'read', label: 'View reports' },
          { action: 'create', label: 'Generate reports' },
          { action: 'export', label: 'Export reports' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'audit_logs',
        label: 'Audit Logs',
        actions: [
          { action: 'read', label: 'View audit logs' },
          { action: 'export', label: 'Export logs' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'integrations',
        label: 'Integrations',
        actions: [
          { action: 'read', label: 'View integrations' },
          { action: 'manage', label: 'Full control' },
        ]
      },
      {
        module: 'ai_credits',
        label: 'AI Credits',
        actions: [
          { action: 'read', label: 'View AI credits' },
          { action: 'manage', label: 'Full control' },
        ]
      },
    ];

    res.json(modules);
  } catch (error) {
    console.error('Error fetching modules:', error);
    res.status(500).json({ error: 'Failed to fetch modules' });
  }
});

export default router;
