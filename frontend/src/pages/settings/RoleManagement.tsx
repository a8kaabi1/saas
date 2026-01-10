import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../utils/api';

interface Permission {
  id: string;
  module: string;
  action: string;
  conditions: Record<string, any>;
  inherited?: boolean;
}

interface CustomRole {
  id: string;
  name: string;
  description: string | null;
  isSystemRole: boolean;
  parentRoleId: string | null;
  parentRole?: { id: string; name: string } | null;
  priority: number;
  color: string | null;
  icon: string | null;
  isActive: boolean;
  permissions: Permission[];
  allPermissions?: Permission[];
  userCount: number;
  createdAt: string;
}

interface ModuleDefinition {
  module: string;
  label: string;
  actions: { action: string; label: string }[];
}

const MODULE_COLORS: Record<string, string> = {
  audits: 'bg-blue-100 text-blue-800',
  ai_systems: 'bg-purple-100 text-purple-800',
  risks: 'bg-red-100 text-red-800',
  vendors: 'bg-green-100 text-green-800',
  policies: 'bg-yellow-100 text-yellow-800',
  certificates: 'bg-indigo-100 text-indigo-800',
  users: 'bg-pink-100 text-pink-800',
  organization: 'bg-gray-100 text-gray-800',
  billing: 'bg-emerald-100 text-emerald-800',
  reports: 'bg-cyan-100 text-cyan-800',
  audit_logs: 'bg-orange-100 text-orange-800',
  integrations: 'bg-teal-100 text-teal-800',
  ai_credits: 'bg-violet-100 text-violet-800',
};

export function RoleManagement() {
  const { user, logout, token } = useAuth();
  const [roles, setRoles] = useState<CustomRole[]>([]);
  const [modules, setModules] = useState<ModuleDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState<CustomRole | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    parentRoleId: '',
    color: '#3b82f6',
  });
  const [selectedPermissions, setSelectedPermissions] = useState<{ module: string; action: string }[]>([]);
  const [orgUsers, setOrgUsers] = useState<{ id: string; fullName: string; email: string }[]>([]);
  const [assignmentData, setAssignmentData] = useState({
    userId: '',
    expiresAt: '',
    reason: '',
    isPrimary: false,
  });

  const fetchRoles = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3001/api/rbac/roles', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setRoles(data);
      }
    } catch (error) {
      console.error('Failed to fetch roles:', error);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchModules = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3001/api/rbac/modules', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setModules(data);
      }
    } catch (error) {
      console.error('Failed to fetch modules:', error);
    }
  }, [token]);

  const fetchOrgUsers = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3001/api/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setOrgUsers(data);
      }
    } catch (error) {
      console.error('Failed to fetch users:', error);
    }
  }, [token]);

  useEffect(() => {
    fetchRoles();
    fetchModules();
    fetchOrgUsers();
  }, [fetchRoles, fetchModules, fetchOrgUsers]);

  const handleCreateRole = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/rbac/roles', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name,
          description: formData.description || undefined,
          parentRoleId: formData.parentRoleId || undefined,
          color: formData.color,
          permissions: selectedPermissions,
        }),
      });

      if (response.ok) {
        setShowCreateModal(false);
        setFormData({ name: '', description: '', parentRoleId: '', color: '#3b82f6' });
        setSelectedPermissions([]);
        fetchRoles();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to create role');
      }
    } catch (error) {
      console.error('Error creating role:', error);
      alert('Failed to create role');
    }
  };

  const handleUpdatePermissions = async () => {
    if (!selectedRole) return;

    try {
      const response = await fetch(`http://localhost:3001/api/rbac/roles/${selectedRole.id}/permissions`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ permissions: selectedPermissions }),
      });

      if (response.ok) {
        setShowPermissionModal(false);
        setSelectedRole(null);
        setSelectedPermissions([]);
        fetchRoles();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to update permissions');
      }
    } catch (error) {
      console.error('Error updating permissions:', error);
      alert('Failed to update permissions');
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    if (!confirm('Are you sure you want to delete this role?')) return;

    try {
      const response = await fetch(`http://localhost:3001/api/rbac/roles/${roleId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        fetchRoles();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to delete role');
      }
    } catch (error) {
      console.error('Error deleting role:', error);
    }
  };

  const handleAssignRole = async () => {
    if (!selectedRole || !assignmentData.userId) return;

    try {
      const response = await fetch(`http://localhost:3001/api/rbac/users/${assignmentData.userId}/roles`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          roleId: selectedRole.id,
          expiresAt: assignmentData.expiresAt || undefined,
          reason: assignmentData.reason || undefined,
          isPrimary: assignmentData.isPrimary,
        }),
      });

      if (response.ok) {
        setShowAssignModal(false);
        setAssignmentData({ userId: '', expiresAt: '', reason: '', isPrimary: false });
        setSelectedRole(null);
        fetchRoles();
        alert('Role assigned successfully');
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to assign role');
      }
    } catch (error) {
      console.error('Error assigning role:', error);
      alert('Failed to assign role');
    }
  };

  const togglePermission = (module: string, action: string) => {
    const exists = selectedPermissions.some(p => p.module === module && p.action === action);
    if (exists) {
      setSelectedPermissions(selectedPermissions.filter(p => !(p.module === module && p.action === action)));
    } else {
      setSelectedPermissions([...selectedPermissions, { module, action }]);
    }
  };

  const openPermissionModal = (role: CustomRole) => {
    setSelectedRole(role);
    setSelectedPermissions(role.permissions.map(p => ({ module: p.module, action: p.action })));
    setShowPermissionModal(true);
  };

  const openAssignModal = (role: CustomRole) => {
    setSelectedRole(role);
    setShowAssignModal(true);
  };

  // Check if user can manage roles
  const canManageRoles = user?.role === 'org_admin';

  if (!canManageRoles) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-gray-600">You don't have permission to manage roles.</p>
          <Link to="/dashboard" className="mt-4 inline-block text-primary hover:underline">
            Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-primary">AuditAI</h1>
              <nav className="hidden md:flex items-center gap-6 ml-8">
                <Link to="/dashboard" className="text-sm font-medium text-gray-600 hover:text-gray-900">Dashboard</Link>
                <Link to="/audits" className="text-sm font-medium text-gray-600 hover:text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/settings/roles" className="text-sm font-medium text-gray-900">Settings</Link>
              </nav>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.fullName}</span>
              <button onClick={logout} className="text-sm font-medium text-gray-600 hover:text-gray-900">
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex gap-8">
          {/* Settings Sidebar */}
          <div className="w-64 flex-shrink-0">
            <nav className="space-y-1">
              <Link to="/settings/profile" className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100">Profile</Link>
              <Link to="/settings/organization" className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100">Organization</Link>
              <Link to="/settings/billing" className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100">Billing</Link>
              <Link to="/settings/users" className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100">Users</Link>
              <Link to="/settings/roles" className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg">Roles & Permissions</Link>
              <Link to="/settings/integrations" className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100">Integrations</Link>
              <Link to="/settings/audit-logs" className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100">Audit Logs</Link>
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Roles & Permissions</h2>
                <p className="mt-1 text-sm text-gray-600">
                  Manage custom roles and granular permissions for your organization.
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary/90"
              >
                Create Custom Role
              </button>
            </div>

            {/* Roles List */}
            {loading ? (
              <div className="text-center py-12 text-gray-500">Loading...</div>
            ) : (
              <div className="space-y-4">
                {roles.map((role) => (
                  <div key={role.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        {role.color && (
                          <div
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: role.color }}
                          />
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-semibold text-gray-900">{role.name}</h3>
                            {role.isSystemRole && (
                              <span className="px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-600 rounded">
                                System
                              </span>
                            )}
                            {role.parentRole && (
                              <span className="px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded">
                                Inherits: {role.parentRole.name}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-gray-500 mt-1">{role.description || 'No description'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-500">{role.userCount} users</span>
                        <button
                          onClick={() => openAssignModal(role)}
                          className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
                        >
                          Assign User
                        </button>
                        <button
                          onClick={() => openPermissionModal(role)}
                          className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
                        >
                          Edit Permissions
                        </button>
                        {!role.isSystemRole && (
                          <button
                            onClick={() => handleDeleteRole(role.id)}
                            className="px-3 py-1.5 text-sm font-medium text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Permissions Preview */}
                    <div className="mt-4">
                      <div className="text-sm font-medium text-gray-700 mb-2">Permissions</div>
                      <div className="flex flex-wrap gap-2">
                        {role.permissions.slice(0, 8).map((perm, idx) => (
                          <span
                            key={idx}
                            className={`px-2 py-1 text-xs font-medium rounded ${MODULE_COLORS[perm.module] || 'bg-gray-100 text-gray-800'}`}
                          >
                            {perm.module}: {perm.action}
                          </span>
                        ))}
                        {role.permissions.length > 8 && (
                          <span className="px-2 py-1 text-xs text-gray-500">
                            +{role.permissions.length - 8} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {roles.length === 0 && (
                  <div className="text-center py-12 text-gray-500 bg-white rounded-lg border border-gray-200">
                    No roles found. Click "Create Custom Role" to get started.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Create Role Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto m-4">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Create Custom Role</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="e.g., Compliance Officer"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={2}
                  placeholder="Describe the purpose of this role..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Inherit From</label>
                <select
                  value={formData.parentRoleId}
                  onChange={(e) => setFormData({ ...formData, parentRoleId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">No inheritance</option>
                  {roles.filter(r => r.isActive).map((role) => (
                    <option key={role.id} value={role.id}>{role.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Color</label>
                <input
                  type="color"
                  value={formData.color}
                  onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                  className="w-16 h-10 border border-gray-300 rounded cursor-pointer"
                />
              </div>

              {/* Permissions Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Permissions</label>
                <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto">
                  {modules.map((mod) => (
                    <div key={mod.module} className="border-b border-gray-100 last:border-0">
                      <div className="px-4 py-2 bg-gray-50 font-medium text-sm text-gray-700">
                        {mod.label}
                      </div>
                      <div className="px-4 py-2 flex flex-wrap gap-2">
                        {mod.actions.map((act) => {
                          const selected = selectedPermissions.some(
                            p => p.module === mod.module && p.action === act.action
                          );
                          return (
                            <button
                              key={act.action}
                              onClick={() => togglePermission(mod.module, act.action)}
                              className={`px-2 py-1 text-xs rounded border transition-colors ${
                                selected
                                  ? 'bg-primary text-white border-primary'
                                  : 'bg-white text-gray-700 border-gray-300 hover:border-primary'
                              }`}
                            >
                              {act.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setFormData({ name: '', description: '', parentRoleId: '', color: '#3b82f6' });
                  setSelectedPermissions([]);
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateRole}
                disabled={!formData.name || selectedPermissions.length === 0}
                className="px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary/90 disabled:opacity-50"
              >
                Create Role
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Permissions Modal */}
      {showPermissionModal && selectedRole && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto m-4">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Edit Permissions: {selectedRole.name}</h3>
            </div>
            <div className="p-6">
              <div className="border border-gray-200 rounded-lg max-h-96 overflow-y-auto">
                {modules.map((mod) => (
                  <div key={mod.module} className="border-b border-gray-100 last:border-0">
                    <div className="px-4 py-2 bg-gray-50 font-medium text-sm text-gray-700">
                      {mod.label}
                    </div>
                    <div className="px-4 py-2 flex flex-wrap gap-2">
                      {mod.actions.map((act) => {
                        const selected = selectedPermissions.some(
                          p => p.module === mod.module && p.action === act.action
                        );
                        return (
                          <button
                            key={act.action}
                            onClick={() => togglePermission(mod.module, act.action)}
                            className={`px-2 py-1 text-xs rounded border transition-colors ${
                              selected
                                ? 'bg-primary text-white border-primary'
                                : 'bg-white text-gray-700 border-gray-300 hover:border-primary'
                            }`}
                          >
                            {act.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowPermissionModal(false);
                  setSelectedRole(null);
                  setSelectedPermissions([]);
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdatePermissions}
                className="px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary/90"
              >
                Save Permissions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Role Modal */}
      {showAssignModal && selectedRole && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full m-4">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Assign Role: {selectedRole.name}</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">User</label>
                <select
                  value={assignmentData.userId}
                  onChange={(e) => setAssignmentData({ ...assignmentData, userId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select a user...</option>
                  {orgUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Expires At (Optional - for temporary access)
                </label>
                <input
                  type="datetime-local"
                  value={assignmentData.expiresAt}
                  onChange={(e) => setAssignmentData({ ...assignmentData, expiresAt: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Reason (Optional)</label>
                <input
                  type="text"
                  value={assignmentData.reason}
                  onChange={(e) => setAssignmentData({ ...assignmentData, reason: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="e.g., Temporary project access"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isPrimary"
                  checked={assignmentData.isPrimary}
                  onChange={(e) => setAssignmentData({ ...assignmentData, isPrimary: e.target.checked })}
                  className="h-4 w-4 text-primary border-gray-300 rounded"
                />
                <label htmlFor="isPrimary" className="text-sm text-gray-700">
                  Set as primary role for this user
                </label>
              </div>
            </div>
            <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowAssignModal(false);
                  setAssignmentData({ userId: '', expiresAt: '', reason: '', isPrimary: false });
                  setSelectedRole(null);
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleAssignRole}
                disabled={!assignmentData.userId}
                className="px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary/90 disabled:opacity-50"
              >
                Assign Role
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RoleManagement;
