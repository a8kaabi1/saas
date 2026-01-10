import { useState, useEffect, useRef } from 'react';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
  emailVerified: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  organization: {
    id: string;
    name: string;
  };
}

interface Organization {
  id: string;
  name: string;
}

export function PlatformAdminUsers() {
  const { token } = usePlatformAdmin();
  const [users, setUsers] = useState<User[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [showResetModal, setShowResetModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Create user form state
  const [createForm, setCreateForm] = useState({
    email: '',
    fullName: '',
    password: '',
    role: 'contributor',
    organizationId: '',
  });

  // Import form state
  const [importOrganizationId, setImportOrganizationId] = useState('');
  const [importData, setImportData] = useState<Array<{ email: string; fullName: string; role?: string }>>([]);
  const [importPreview, setImportPreview] = useState<string[]>([]);

  // Transfer form state
  const [transferOrganizationId, setTransferOrganizationId] = useState('');
  const [keepRole, setKeepRole] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
        ...(search && { search }),
        ...(roleFilter !== 'all' && { role: roleFilter }),
      });
      const response = await fetch(`${API_URL}/api/platform-admin/users?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Failed to fetch users:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchOrganizations = async () => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations?limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setOrganizations(data.organizations.map((org: any) => ({ id: org.id, name: org.name })));
      }
    } catch (error) {
      console.error('Failed to fetch organizations:', error);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchOrganizations();
  }, [token, page, roleFilter]);

  useEffect(() => {
    const debounce = setTimeout(() => {
      setPage(1);
      fetchUsers();
    }, 300);
    return () => clearTimeout(debounce);
  }, [search]);

  const handleResetPassword = async () => {
    if (!selectedUser || !newPassword) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users/${selectedUser.id}/reset-password`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ newPassword }),
      });
      if (response.ok) {
        setShowResetModal(false);
        setSelectedUser(null);
        setNewPassword('');
        alert('Password reset successfully');
      }
    } catch (error) {
      console.error('Password reset failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStatus = async (user: User) => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users/${user.id}/toggle-status`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        fetchUsers();
      }
    } catch (error) {
      console.error('Toggle status failed:', error);
    }
  };

  const handleCreateUser = async () => {
    if (!createForm.email || !createForm.fullName || !createForm.password || !createForm.organizationId) {
      alert('Please fill in all required fields');
      return;
    }
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(createForm),
      });
      if (response.ok) {
        setShowCreateModal(false);
        setCreateForm({ email: '', fullName: '', password: '', role: 'contributor', organizationId: '' });
        fetchUsers();
        alert('User created successfully');
      } else {
        const data = await response.json();
        alert(data.message || 'Failed to create user');
      }
    } catch (error) {
      console.error('Create user failed:', error);
      alert('Failed to create user');
    } finally {
      setActionLoading(false);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split('\n').filter(line => line.trim());
      const preview: string[] = [];
      const data: Array<{ email: string; fullName: string; role?: string }> = [];

      // Skip header if present
      const startIndex = lines[0]?.toLowerCase().includes('email') ? 1 : 0;

      for (let i = startIndex; i < lines.length; i++) {
        const parts = lines[i].split(',').map(p => p.trim().replace(/^["']|["']$/g, ''));
        if (parts.length >= 2) {
          const [email, fullName, role] = parts;
          data.push({ email, fullName, role: role || 'contributor' });
          preview.push(`${email} - ${fullName} (${role || 'contributor'})`);
        }
      }

      setImportData(data);
      setImportPreview(preview);
    };
    reader.readAsText(file);
  };

  const handleBulkImport = async () => {
    if (!importOrganizationId || importData.length === 0) {
      alert('Please select an organization and upload a CSV file');
      return;
    }
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users/bulk-import`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ users: importData, organizationId: importOrganizationId }),
      });
      const data = await response.json();
      if (response.ok) {
        setShowImportModal(false);
        setImportData([]);
        setImportPreview([]);
        setImportOrganizationId('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        fetchUsers();
        alert(`Import complete: ${data.results.created} created, ${data.results.skipped} skipped`);
      } else {
        alert(data.message || 'Import failed');
      }
    } catch (error) {
      console.error('Bulk import failed:', error);
      alert('Bulk import failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleTransferUser = async () => {
    if (!selectedUser || !transferOrganizationId) {
      alert('Please select a target organization');
      return;
    }
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users/${selectedUser.id}/transfer`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetOrganizationId: transferOrganizationId, keepRole }),
      });
      const data = await response.json();
      if (response.ok) {
        setShowTransferModal(false);
        setSelectedUser(null);
        setTransferOrganizationId('');
        setKeepRole(false);
        fetchUsers();
        alert(data.message);
      } else {
        alert(data.message || 'Transfer failed');
      }
    } catch (error) {
      console.error('Transfer failed:', error);
      alert('Transfer failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleForceLogout = async (user: User) => {
    if (!confirm(`Force logout ${user.fullName} from all sessions?`)) return;
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users/${user.id}/force-logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (response.ok) {
        alert(`${data.sessionsInvalidated} session(s) invalidated`);
      } else {
        alert(data.message || 'Failed to force logout');
      }
    } catch (error) {
      console.error('Force logout failed:', error);
    }
  };

  const handleBulkForceLogout = async () => {
    if (selectedUsers.size === 0) return;
    if (!confirm(`Force logout ${selectedUsers.size} user(s) from all sessions?`)) return;
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users/bulk-force-logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userIds: Array.from(selectedUsers) }),
      });
      const data = await response.json();
      if (response.ok) {
        setSelectedUsers(new Set());
        alert(`${data.sessionsInvalidated} session(s) invalidated across ${data.usersAffected} users`);
      }
    } catch (error) {
      console.error('Bulk force logout failed:', error);
    }
  };

  const toggleUserSelection = (userId: string) => {
    const newSelection = new Set(selectedUsers);
    if (newSelection.has(userId)) {
      newSelection.delete(userId);
    } else {
      newSelection.add(userId);
    }
    setSelectedUsers(newSelection);
  };

  const toggleAllSelection = () => {
    if (selectedUsers.size === users.length) {
      setSelectedUsers(new Set());
    } else {
      setSelectedUsers(new Set(users.map(u => u.id)));
    }
  };

  const roles = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager', 'viewer'];

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">User Management</h1>
          <div className="flex gap-2">
            <button
              onClick={() => setShowImportModal(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              Import CSV
            </button>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Create User
            </button>
          </div>
        </div>

        {/* Bulk actions */}
        {selectedUsers.size > 0 && (
          <div className="bg-indigo-900/30 border border-indigo-700 rounded-lg p-3 flex items-center justify-between">
            <span className="text-indigo-300">{selectedUsers.size} user(s) selected</span>
            <div className="flex gap-2">
              <button
                onClick={handleBulkForceLogout}
                className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm"
              >
                Force Logout All
              </button>
              <button
                onClick={() => setSelectedUsers(new Set())}
                className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-sm"
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder="Search by email or name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
            className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">All Roles</option>
            {roles.map(role => (
              <option key={role} value={role}>{role.replace('_', ' ')}</option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div className="bg-gray-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-gray-400">Loading...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-gray-400 text-sm bg-gray-800/50">
                    <th className="px-4 py-3 font-medium w-10">
                      <input
                        type="checkbox"
                        checked={selectedUsers.size === users.length && users.length > 0}
                        onChange={toggleAllSelection}
                        className="rounded border-gray-600 bg-gray-700 text-indigo-600"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Organization</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Last Login</th>
                    <th className="px-4 py-3 font-medium">Joined</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="border-t border-gray-700 hover:bg-gray-700/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedUsers.has(user.id)}
                          onChange={() => toggleUserSelection(user.id)}
                          className="rounded border-gray-600 bg-gray-700 text-indigo-600"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <a
                            href={`/platform-admin/users/${user.id}`}
                            className="text-white font-medium hover:text-indigo-400"
                          >
                            {user.fullName}
                          </a>
                          <p className="text-gray-500 text-xs">{user.email}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={`/platform-admin/organizations/${user.organization.id}`}
                          className="text-indigo-400 hover:text-indigo-300"
                        >
                          {user.organization.name}
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 bg-gray-700 text-gray-300 rounded text-xs">
                          {user.role.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          user.isActive ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'
                        }`}>
                          {user.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-sm">
                        {user.lastLoginAt
                          ? new Date(user.lastLoginAt).toLocaleDateString()
                          : 'Never'}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-sm">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => { setSelectedUser(user); setShowResetModal(true); }}
                            className="p-1.5 text-gray-400 hover:text-yellow-400 hover:bg-gray-700 rounded-lg"
                            title="Reset Password"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => { setSelectedUser(user); setShowTransferModal(true); }}
                            className="p-1.5 text-gray-400 hover:text-blue-400 hover:bg-gray-700 rounded-lg"
                            title="Transfer to Another Org"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleForceLogout(user)}
                            className="p-1.5 text-gray-400 hover:text-orange-400 hover:bg-gray-700 rounded-lg"
                            title="Force Logout"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleToggleStatus(user)}
                            className={`p-1.5 hover:bg-gray-700 rounded-lg ${
                              user.isActive ? 'text-gray-400 hover:text-red-400' : 'text-gray-400 hover:text-green-400'
                            }`}
                            title={user.isActive ? 'Disable Account' : 'Enable Account'}
                          >
                            {user.isActive ? (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                              </svg>
                            ) : (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded-lg disabled:opacity-50 hover:bg-gray-700"
            >
              Previous
            </button>
            <span className="text-gray-400">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded-lg disabled:opacity-50 hover:bg-gray-700"
            >
              Next
            </button>
          </div>
        )}

        {/* Reset Password Modal */}
        {showResetModal && selectedUser && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Reset Password</h3>
              <p className="text-gray-400 mb-4">
                Reset password for <span className="text-white">{selectedUser.email}</span>
              </p>
              <input
                type="password"
                placeholder="New password (min 8 characters)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white mb-4"
              />
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowResetModal(false); setSelectedUser(null); setNewPassword(''); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleResetPassword}
                  disabled={actionLoading || newPassword.length < 8}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Create User Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Create User</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Organization *</label>
                  <select
                    value={createForm.organizationId}
                    onChange={(e) => setCreateForm({ ...createForm, organizationId: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  >
                    <option value="">Select organization...</option>
                    {organizations.map(org => (
                      <option key={org.id} value={org.id}>{org.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Email *</label>
                  <input
                    type="email"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                    placeholder="user@example.com"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Full Name *</label>
                  <input
                    type="text"
                    value={createForm.fullName}
                    onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                    placeholder="John Doe"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Password *</label>
                  <input
                    type="password"
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                    placeholder="Min 8 characters"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Role</label>
                  <select
                    value={createForm.role}
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  >
                    {roles.map(role => (
                      <option key={role} value={role}>{role.replace('_', ' ')}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => { setShowCreateModal(false); setCreateForm({ email: '', fullName: '', password: '', role: 'contributor', organizationId: '' }); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateUser}
                  disabled={actionLoading || !createForm.email || !createForm.fullName || !createForm.password || !createForm.organizationId}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Import CSV Modal */}
        {showImportModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-lg">
              <h3 className="text-lg font-semibold text-white mb-4">Import Users from CSV</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Target Organization *</label>
                  <select
                    value={importOrganizationId}
                    onChange={(e) => setImportOrganizationId(e.target.value)}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  >
                    <option value="">Select organization...</option>
                    {organizations.map(org => (
                      <option key={org.id} value={org.id}>{org.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">CSV File *</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    onChange={handleFileUpload}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:bg-indigo-600 file:text-white file:cursor-pointer"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    CSV format: email, fullName, role (optional)
                  </p>
                </div>
                {importPreview.length > 0 && (
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Preview ({importPreview.length} users)</label>
                    <div className="bg-gray-900 rounded-lg p-3 max-h-40 overflow-y-auto">
                      {importPreview.slice(0, 10).map((line, i) => (
                        <p key={i} className="text-sm text-gray-300">{line}</p>
                      ))}
                      {importPreview.length > 10 && (
                        <p className="text-sm text-gray-500 mt-2">... and {importPreview.length - 10} more</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => { setShowImportModal(false); setImportData([]); setImportPreview([]); setImportOrganizationId(''); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleBulkImport}
                  disabled={actionLoading || !importOrganizationId || importData.length === 0}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Importing...' : `Import ${importData.length} Users`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Transfer User Modal */}
        {showTransferModal && selectedUser && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Transfer User</h3>
              <p className="text-gray-400 mb-4">
                Transfer <span className="text-white">{selectedUser.fullName}</span> from{' '}
                <span className="text-indigo-400">{selectedUser.organization.name}</span>
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Target Organization *</label>
                  <select
                    value={transferOrganizationId}
                    onChange={(e) => setTransferOrganizationId(e.target.value)}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  >
                    <option value="">Select organization...</option>
                    {organizations
                      .filter(org => org.id !== selectedUser.organization.id)
                      .map(org => (
                        <option key={org.id} value={org.id}>{org.name}</option>
                      ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-gray-300">
                  <input
                    type="checkbox"
                    checked={keepRole}
                    onChange={(e) => setKeepRole(e.target.checked)}
                    className="rounded border-gray-600 bg-gray-700 text-indigo-600"
                  />
                  Keep current role ({selectedUser.role.replace('_', ' ')})
                </label>
                <p className="text-xs text-gray-500">
                  If unchecked, user will be assigned the "contributor" role in the new organization.
                </p>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => { setShowTransferModal(false); setSelectedUser(null); setTransferOrganizationId(''); setKeepRole(false); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleTransferUser}
                  disabled={actionLoading || !transferOrganizationId}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Transferring...' : 'Transfer User'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
