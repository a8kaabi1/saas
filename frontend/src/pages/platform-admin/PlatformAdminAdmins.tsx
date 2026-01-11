import { useState } from 'react';
import { PlatformAdminLayout } from './PlatformAdminLayout';

interface PlatformAdmin {
  id: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'support_admin' | 'billing_admin' | 'readonly_admin';
  status: 'active' | 'inactive' | 'suspended';
  lastLogin: string | null;
  createdAt: string;
  mfaEnabled: boolean;
  avatar?: string;
}

interface AdminActivity {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  details: string;
  ipAddress: string;
  timestamp: string;
  category: 'auth' | 'organization' | 'user' | 'billing' | 'system' | 'security';
}

interface Permission {
  id: string;
  name: string;
  description: string;
  category: string;
  roles: {
    super_admin: boolean;
    support_admin: boolean;
    billing_admin: boolean;
    readonly_admin: boolean;
  };
}

// Mock data
const mockAdmins: PlatformAdmin[] = [
  { id: '1', email: 'admin@auditai.com', fullName: 'System Administrator', role: 'super_admin', status: 'active', lastLogin: '2024-01-10T20:30:00Z', createdAt: '2023-01-01T00:00:00Z', mfaEnabled: true },
  { id: '2', email: 'test@auditai.com', fullName: 'Test Admin', role: 'super_admin', status: 'active', lastLogin: '2024-01-10T21:00:00Z', createdAt: '2024-01-05T00:00:00Z', mfaEnabled: true },
  { id: '3', email: 'support@auditai.com', fullName: 'Sarah Support', role: 'support_admin', status: 'active', lastLogin: '2024-01-10T18:45:00Z', createdAt: '2023-06-15T00:00:00Z', mfaEnabled: true },
  { id: '4', email: 'billing@auditai.com', fullName: 'Bob Billing', role: 'billing_admin', status: 'active', lastLogin: '2024-01-10T16:30:00Z', createdAt: '2023-08-20T00:00:00Z', mfaEnabled: false },
  { id: '5', email: 'viewer@auditai.com', fullName: 'Victor Viewer', role: 'readonly_admin', status: 'active', lastLogin: '2024-01-09T14:00:00Z', createdAt: '2023-11-10T00:00:00Z', mfaEnabled: false },
  { id: '6', email: 'former@auditai.com', fullName: 'Frank Former', role: 'support_admin', status: 'inactive', lastLogin: '2023-12-15T10:00:00Z', createdAt: '2023-03-05T00:00:00Z', mfaEnabled: true },
];

const mockActivities: AdminActivity[] = [
  { id: '1', adminId: '2', adminName: 'Test Admin', action: 'Login', details: 'Successful login', ipAddress: '192.168.1.100', timestamp: '2024-01-10T21:00:00Z', category: 'auth' },
  { id: '2', adminId: '2', adminName: 'Test Admin', action: 'View Organization', details: 'Viewed TechCorp Inc details', ipAddress: '192.168.1.100', timestamp: '2024-01-10T20:55:00Z', category: 'organization' },
  { id: '3', adminId: '3', adminName: 'Sarah Support', action: 'Update Ticket', details: 'Resolved ticket #1234', ipAddress: '10.0.0.50', timestamp: '2024-01-10T18:45:00Z', category: 'user' },
  { id: '4', adminId: '4', adminName: 'Bob Billing', action: 'Process Refund', details: 'Refund $299 for org:456', ipAddress: '172.16.0.25', timestamp: '2024-01-10T16:30:00Z', category: 'billing' },
  { id: '5', adminId: '1', adminName: 'System Administrator', action: 'System Config', details: 'Updated maintenance mode', ipAddress: '192.168.1.1', timestamp: '2024-01-10T14:00:00Z', category: 'system' },
  { id: '6', adminId: '1', adminName: 'System Administrator', action: 'Create Admin', details: 'Created admin: viewer@auditai.com', ipAddress: '192.168.1.1', timestamp: '2024-01-10T12:00:00Z', category: 'security' },
  { id: '7', adminId: '2', adminName: 'Test Admin', action: 'Impersonate User', details: 'Impersonated user john@techcorp.com', ipAddress: '192.168.1.100', timestamp: '2024-01-10T10:30:00Z', category: 'security' },
  { id: '8', adminId: '3', adminName: 'Sarah Support', action: 'View User', details: 'Accessed user profile #789', ipAddress: '10.0.0.50', timestamp: '2024-01-10T09:15:00Z', category: 'user' },
];

const mockPermissions: Permission[] = [
  // Organization permissions
  { id: '1', name: 'View Organizations', description: 'View organization list and details', category: 'Organizations', roles: { super_admin: true, support_admin: true, billing_admin: true, readonly_admin: true } },
  { id: '2', name: 'Edit Organizations', description: 'Modify organization settings and data', category: 'Organizations', roles: { super_admin: true, support_admin: true, billing_admin: false, readonly_admin: false } },
  { id: '3', name: 'Delete Organizations', description: 'Permanently delete organizations', category: 'Organizations', roles: { super_admin: true, support_admin: false, billing_admin: false, readonly_admin: false } },
  // User permissions
  { id: '4', name: 'View Users', description: 'View user list and profiles', category: 'Users', roles: { super_admin: true, support_admin: true, billing_admin: true, readonly_admin: true } },
  { id: '5', name: 'Edit Users', description: 'Modify user accounts and settings', category: 'Users', roles: { super_admin: true, support_admin: true, billing_admin: false, readonly_admin: false } },
  { id: '6', name: 'Impersonate Users', description: 'Login as any user for support', category: 'Users', roles: { super_admin: true, support_admin: true, billing_admin: false, readonly_admin: false } },
  // Billing permissions
  { id: '7', name: 'View Billing', description: 'View invoices and payment history', category: 'Billing', roles: { super_admin: true, support_admin: false, billing_admin: true, readonly_admin: true } },
  { id: '8', name: 'Manage Subscriptions', description: 'Change subscription plans', category: 'Billing', roles: { super_admin: true, support_admin: false, billing_admin: true, readonly_admin: false } },
  { id: '9', name: 'Process Refunds', description: 'Issue refunds to customers', category: 'Billing', roles: { super_admin: true, support_admin: false, billing_admin: true, readonly_admin: false } },
  // System permissions
  { id: '10', name: 'View Analytics', description: 'Access platform analytics', category: 'System', roles: { super_admin: true, support_admin: true, billing_admin: true, readonly_admin: true } },
  { id: '11', name: 'Manage Settings', description: 'Change platform configuration', category: 'System', roles: { super_admin: true, support_admin: false, billing_admin: false, readonly_admin: false } },
  { id: '12', name: 'Manage Feature Flags', description: 'Enable/disable features', category: 'System', roles: { super_admin: true, support_admin: false, billing_admin: false, readonly_admin: false } },
  // Admin permissions
  { id: '13', name: 'View Admins', description: 'View admin accounts', category: 'Admin', roles: { super_admin: true, support_admin: false, billing_admin: false, readonly_admin: true } },
  { id: '14', name: 'Create Admins', description: 'Create new admin accounts', category: 'Admin', roles: { super_admin: true, support_admin: false, billing_admin: false, readonly_admin: false } },
  { id: '15', name: 'Modify Admin Roles', description: 'Change admin permissions', category: 'Admin', roles: { super_admin: true, support_admin: false, billing_admin: false, readonly_admin: false } },
];

const roleLabels: Record<PlatformAdmin['role'], string> = {
  super_admin: 'Super Admin',
  support_admin: 'Support Admin',
  billing_admin: 'Billing Admin',
  readonly_admin: 'Read-Only Admin',
};

const roleColors: Record<PlatformAdmin['role'], string> = {
  super_admin: 'bg-purple-500/20 text-purple-400',
  support_admin: 'bg-blue-500/20 text-blue-400',
  billing_admin: 'bg-green-500/20 text-green-400',
  readonly_admin: 'bg-gray-500/20 text-gray-400',
};

const statusColors: Record<PlatformAdmin['status'], string> = {
  active: 'bg-green-500/20 text-green-400',
  inactive: 'bg-gray-500/20 text-gray-400',
  suspended: 'bg-red-500/20 text-red-400',
};

const activityCategoryColors: Record<AdminActivity['category'], string> = {
  auth: 'bg-blue-500/20 text-blue-400',
  organization: 'bg-purple-500/20 text-purple-400',
  user: 'bg-cyan-500/20 text-cyan-400',
  billing: 'bg-green-500/20 text-green-400',
  system: 'bg-yellow-500/20 text-yellow-400',
  security: 'bg-red-500/20 text-red-400',
};

export function PlatformAdminAdmins() {
  const [activeTab, setActiveTab] = useState<'admins' | 'permissions' | 'activity'>('admins');
  const [admins, setAdmins] = useState<PlatformAdmin[]>(mockAdmins);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<PlatformAdmin | null>(null);
  const [activityFilter, setActivityFilter] = useState<AdminActivity['category'] | 'all'>('all');

  const filteredActivities = activityFilter === 'all'
    ? mockActivities
    : mockActivities.filter(a => a.category === activityFilter);

  const handleToggleStatus = (adminId: string) => {
    setAdmins(admins.map(a =>
      a.id === adminId
        ? { ...a, status: a.status === 'active' ? 'inactive' : 'active' }
        : a
    ));
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Never';
    return new Date(dateStr).toLocaleString();
  };

  const formatRelativeTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  const permissionCategories = [...new Set(mockPermissions.map(p => p.category))];

  const tabs = [
    { id: 'admins', label: 'Admins', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
    { id: 'permissions', label: 'Permissions', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
    { id: 'activity', label: 'Activity Log', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  ];

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-white">Admin Management</h1>
            <p className="text-gray-400 mt-1">Manage platform administrators, roles, and permissions</p>
          </div>
          {activeTab === 'admins' && (
            <button
              onClick={() => { setEditingAdmin(null); setShowAdminModal(true); }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Add Admin
            </button>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-gray-400 text-sm">Total Admins</div>
            <div className="text-2xl font-bold text-white mt-1">{admins.length}</div>
          </div>
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-gray-400 text-sm">Active</div>
            <div className="text-2xl font-bold text-green-400 mt-1">{admins.filter(a => a.status === 'active').length}</div>
          </div>
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-gray-400 text-sm">Super Admins</div>
            <div className="text-2xl font-bold text-purple-400 mt-1">{admins.filter(a => a.role === 'super_admin').length}</div>
          </div>
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-gray-400 text-sm">MFA Enabled</div>
            <div className="text-2xl font-bold text-white mt-1">{admins.filter(a => a.mfaEnabled).length}</div>
          </div>
        </div>

        {/* Tabs */}
        <nav className="flex gap-2 border-b border-gray-700 pb-2">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-t-lg transition-colors ${
                activeTab === tab.id
                  ? 'bg-gray-800 text-white border-b-2 border-indigo-500'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tab.icon} />
              </svg>
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Admins Tab */}
        {activeTab === 'admins' && (
          <div className="bg-gray-800 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left p-4 text-gray-400 font-medium">Admin</th>
                  <th className="text-left p-4 text-gray-400 font-medium">Role</th>
                  <th className="text-left p-4 text-gray-400 font-medium">Status</th>
                  <th className="text-left p-4 text-gray-400 font-medium">Last Login</th>
                  <th className="text-left p-4 text-gray-400 font-medium">MFA</th>
                  <th className="text-right p-4 text-gray-400 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {admins.map(admin => (
                  <tr key={admin.id} className="border-b border-gray-700/50 last:border-0">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center text-white font-medium">
                          {admin.fullName.charAt(0)}
                        </div>
                        <div>
                          <div className="text-white font-medium">{admin.fullName}</div>
                          <div className="text-gray-400 text-sm">{admin.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${roleColors[admin.role]}`}>
                        {roleLabels[admin.role]}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-1 rounded text-xs font-medium capitalize ${statusColors[admin.status]}`}>
                        {admin.status}
                      </span>
                    </td>
                    <td className="p-4 text-gray-300 text-sm">{formatDate(admin.lastLogin)}</td>
                    <td className="p-4">
                      {admin.mfaEnabled ? (
                        <span className="text-green-400 flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                          </svg>
                          Enabled
                        </span>
                      ) : (
                        <span className="text-gray-500">Disabled</span>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => { setEditingAdmin(admin); setShowAdminModal(true); }}
                          className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded"
                          title="Edit"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleToggleStatus(admin.id)}
                          className={`p-2 rounded ${
                            admin.status === 'active'
                              ? 'text-yellow-400 hover:bg-yellow-500/20'
                              : 'text-green-400 hover:bg-green-500/20'
                          }`}
                          title={admin.status === 'active' ? 'Deactivate' : 'Activate'}
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            {admin.status === 'active' ? (
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                            ) : (
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            )}
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Permissions Tab */}
        {activeTab === 'permissions' && (
          <div className="space-y-4">
            {/* Role Legend */}
            <div className="flex items-center gap-4 text-sm">
              <span className="text-gray-400">Roles:</span>
              {Object.entries(roleLabels).map(([role, label]) => (
                <span key={role} className={`px-2 py-1 rounded ${roleColors[role as PlatformAdmin['role']]}`}>
                  {label}
                </span>
              ))}
            </div>

            {/* Permissions Matrix */}
            <div className="bg-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="text-left p-4 text-gray-400 font-medium w-1/3">Permission</th>
                    <th className="text-center p-4 text-gray-400 font-medium">Super Admin</th>
                    <th className="text-center p-4 text-gray-400 font-medium">Support Admin</th>
                    <th className="text-center p-4 text-gray-400 font-medium">Billing Admin</th>
                    <th className="text-center p-4 text-gray-400 font-medium">Read-Only</th>
                  </tr>
                </thead>
                <tbody>
                  {permissionCategories.map(category => (
                    <>
                      <tr key={category} className="bg-gray-700/30">
                        <td colSpan={5} className="p-3 text-white font-semibold">{category}</td>
                      </tr>
                      {mockPermissions
                        .filter(p => p.category === category)
                        .map(permission => (
                          <tr key={permission.id} className="border-b border-gray-700/50">
                            <td className="p-4">
                              <div className="text-white">{permission.name}</div>
                              <div className="text-gray-400 text-sm">{permission.description}</div>
                            </td>
                            <td className="p-4 text-center">
                              {permission.roles.super_admin ? (
                                <svg className="w-5 h-5 text-green-400 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                <svg className="w-5 h-5 text-gray-600 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              )}
                            </td>
                            <td className="p-4 text-center">
                              {permission.roles.support_admin ? (
                                <svg className="w-5 h-5 text-green-400 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                <svg className="w-5 h-5 text-gray-600 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              )}
                            </td>
                            <td className="p-4 text-center">
                              {permission.roles.billing_admin ? (
                                <svg className="w-5 h-5 text-green-400 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                <svg className="w-5 h-5 text-gray-600 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              )}
                            </td>
                            <td className="p-4 text-center">
                              {permission.roles.readonly_admin ? (
                                <svg className="w-5 h-5 text-green-400 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                <svg className="w-5 h-5 text-gray-600 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              )}
                            </td>
                          </tr>
                        ))}
                    </>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Activity Log Tab */}
        {activeTab === 'activity' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex gap-2">
              <button
                onClick={() => setActivityFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                  activityFilter === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                }`}
              >
                All
              </button>
              {(['auth', 'organization', 'user', 'billing', 'system', 'security'] as const).map(cat => (
                <button
                  key={cat}
                  onClick={() => setActivityFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-sm capitalize transition-colors ${
                    activityFilter === cat ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Activity List */}
            <div className="space-y-2">
              {filteredActivities.map(activity => (
                <div key={activity.id} className="bg-gray-800 rounded-lg p-4 flex items-start gap-4">
                  <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center text-white font-medium flex-shrink-0">
                    {activity.adminName.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-white font-medium">{activity.adminName}</span>
                      <span className="text-gray-400">•</span>
                      <span className="text-white">{activity.action}</span>
                      <span className={`px-2 py-0.5 rounded text-xs capitalize ${activityCategoryColors[activity.category]}`}>
                        {activity.category}
                      </span>
                    </div>
                    <div className="text-gray-400 text-sm mt-1">{activity.details}</div>
                    <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                      <span>{formatRelativeTime(activity.timestamp)}</span>
                      <span>IP: {activity.ipAddress}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Admin Modal */}
        {showAdminModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg p-6 w-full max-w-md">
              <h2 className="text-xl font-bold text-white mb-4">
                {editingAdmin ? 'Edit Admin' : 'New Admin'}
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Full Name</label>
                  <input
                    type="text"
                    defaultValue={editingAdmin?.fullName || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    placeholder="John Doe"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Email</label>
                  <input
                    type="email"
                    defaultValue={editingAdmin?.email || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    placeholder="admin@example.com"
                  />
                </div>
                {!editingAdmin && (
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Password</label>
                    <input
                      type="password"
                      className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                      placeholder="••••••••"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Role</label>
                  <select
                    defaultValue={editingAdmin?.role || 'support_admin'}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="super_admin">Super Admin</option>
                    <option value="support_admin">Support Admin</option>
                    <option value="billing_admin">Billing Admin</option>
                    <option value="readonly_admin">Read-Only Admin</option>
                  </select>
                </div>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      defaultChecked={editingAdmin?.mfaEnabled ?? false}
                      className="rounded"
                    />
                    <span className="text-white">Require MFA</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      defaultChecked={editingAdmin ? editingAdmin.status === 'active' : true}
                      className="rounded"
                    />
                    <span className="text-white">Active</span>
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowAdminModal(false)}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setShowAdminModal(false)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
                >
                  {editingAdmin ? 'Save Changes' : 'Create Admin'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
