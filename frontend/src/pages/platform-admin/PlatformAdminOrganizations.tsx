import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface Organization {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  country: string | null;
  createdAt: string;
  isArchived: boolean;
  archivedAt: string | null;
  subscription: {
    status: string;
    package: string;
    packageSlug: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string;
  } | null;
  stats: {
    users: number;
    audits: number;
    aiSystems: number;
  };
  aiCreditsBalance: number;
}

export function PlatformAdminOrganizations() {
  const { token } = usePlatformAdmin();
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedOrgs, setSelectedOrgs] = useState<string[]>([]);

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [archivingOrg, setArchivingOrg] = useState<Organization | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Create form state
  const [createForm, setCreateForm] = useState({
    name: '',
    industry: '',
    country: '',
    adminEmail: '',
    adminFullName: '',
    adminPassword: '',
  });

  // Edit form state
  const [editForm, setEditForm] = useState({
    name: '',
    industry: '',
    country: '',
    aiCreditsBalance: 0,
  });

  const fetchOrganizations = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
        ...(search && { search }),
        ...(statusFilter !== 'all' && { status: statusFilter }),
        ...(statusFilter === 'archived' && { includeArchived: 'true' }),
      });
      const response = await fetch(`${API_URL}/api/platform-admin/organizations?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setOrganizations(data.organizations);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Failed to fetch organizations:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrganizations();
  }, [token, page, statusFilter]);

  useEffect(() => {
    const debounce = setTimeout(() => {
      setPage(1);
      fetchOrganizations();
    }, 300);
    return () => clearTimeout(debounce);
  }, [search]);

  const handleImpersonate = async (orgId: string) => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations/${orgId}/impersonate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        // Store both token and impersonation info
        localStorage.setItem('accessToken', data.token);
        localStorage.setItem('impersonation', JSON.stringify({
          isImpersonating: true,
          adminId: data.impersonation.adminId,
          adminName: data.impersonation.adminName,
          adminEmail: data.impersonation.adminEmail,
          expiresAt: data.impersonation.expiresAt,
          impersonatedUserId: data.user.id,
          impersonatedUserEmail: data.user.email,
          organizationId: data.user.organizationId,
          organizationName: data.user.organizationName,
        }));
        // Open in new tab
        window.open('/dashboard', '_blank');
      }
    } catch (error) {
      console.error('Impersonation failed:', error);
    }
  };

  const handleCreate = async () => {
    if (!createForm.name || !createForm.adminEmail || !createForm.adminFullName || !createForm.adminPassword) {
      alert('Please fill in all required fields');
      return;
    }
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(createForm),
      });
      if (response.ok) {
        setShowCreateModal(false);
        setCreateForm({ name: '', industry: '', country: '', adminEmail: '', adminFullName: '', adminPassword: '' });
        fetchOrganizations();
      } else {
        const data = await response.json();
        alert(data.message || 'Failed to create organization');
      }
    } catch (error) {
      console.error('Create organization failed:', error);
      alert('Failed to create organization');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEdit = async () => {
    if (!editingOrg) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations/${editingOrg.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(editForm),
      });
      if (response.ok) {
        setShowEditModal(false);
        setEditingOrg(null);
        fetchOrganizations();
      } else {
        const data = await response.json();
        alert(data.message || 'Failed to update organization');
      }
    } catch (error) {
      console.error('Update organization failed:', error);
      alert('Failed to update organization');
    } finally {
      setActionLoading(false);
    }
  };

  const handleArchive = async () => {
    if (!archivingOrg) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations/${archivingOrg.id}/archive`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        setShowArchiveModal(false);
        setArchivingOrg(null);
        fetchOrganizations();
      } else {
        const data = await response.json();
        alert(data.message || 'Failed to archive organization');
      }
    } catch (error) {
      console.error('Archive organization failed:', error);
      alert('Failed to archive organization');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRestore = async (orgId: string) => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations/${orgId}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        fetchOrganizations();
      } else {
        const data = await response.json();
        alert(data.message || 'Failed to restore organization');
      }
    } catch (error) {
      console.error('Restore organization failed:', error);
    }
  };

  const handleBulkArchive = async () => {
    if (selectedOrgs.length === 0) return;
    if (!confirm(`Are you sure you want to archive ${selectedOrgs.length} organization(s)?`)) return;

    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations/bulk-archive`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ organizationIds: selectedOrgs }),
      });
      if (response.ok) {
        setSelectedOrgs([]);
        fetchOrganizations();
      } else {
        const data = await response.json();
        alert(data.message || 'Failed to archive organizations');
      }
    } catch (error) {
      console.error('Bulk archive failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const openEditModal = (org: Organization) => {
    setEditingOrg(org);
    setEditForm({
      name: org.name,
      industry: org.industry || '',
      country: org.country || '',
      aiCreditsBalance: org.aiCreditsBalance,
    });
    setShowEditModal(true);
  };

  const toggleSelectOrg = (orgId: string) => {
    setSelectedOrgs(prev =>
      prev.includes(orgId) ? prev.filter(id => id !== orgId) : [...prev, orgId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedOrgs.length === organizations.filter(o => !o.isArchived).length) {
      setSelectedOrgs([]);
    } else {
      setSelectedOrgs(organizations.filter(o => !o.isArchived).map(o => o.id));
    }
  };

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">Organizations</h1>
          <div className="flex items-center gap-3">
            {selectedOrgs.length > 0 && (
              <button
                onClick={handleBulkArchive}
                disabled={actionLoading}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-800 text-white rounded-lg flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Archive ({selectedOrgs.length})
              </button>
            )}
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Create Organization
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder="Search organizations..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="past_due">Past Due</option>
            <option value="canceled">Canceled</option>
            <option value="archived">Archived</option>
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
                    <th className="px-4 py-3 font-medium">
                      <input
                        type="checkbox"
                        checked={selectedOrgs.length === organizations.filter(o => !o.isArchived).length && organizations.length > 0}
                        onChange={toggleSelectAll}
                        className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-indigo-600 focus:ring-indigo-500"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Organization</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Package</th>
                    <th className="px-4 py-3 font-medium">Users</th>
                    <th className="px-4 py-3 font-medium">Audits</th>
                    <th className="px-4 py-3 font-medium">AI Credits</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {organizations.map((org) => (
                    <tr key={org.id} className={`border-t border-gray-700 hover:bg-gray-700/30 ${org.isArchived ? 'opacity-60' : ''}`}>
                      <td className="px-4 py-3">
                        {!org.isArchived && (
                          <input
                            type="checkbox"
                            checked={selectedOrgs.includes(org.id)}
                            onChange={() => toggleSelectOrg(org.id)}
                            className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-indigo-600 focus:ring-indigo-500"
                          />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <Link
                            to={`/platform-admin/organizations/${org.id}`}
                            className="text-white font-medium hover:text-indigo-400"
                          >
                            {org.name}
                            {org.isArchived && (
                              <span className="ml-2 px-1.5 py-0.5 text-xs bg-gray-700 text-gray-400 rounded">Archived</span>
                            )}
                          </Link>
                          <p className="text-gray-500 text-xs">{org.slug}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          org.isArchived ? 'bg-gray-700 text-gray-400' :
                          org.subscription?.status === 'active' ? 'bg-green-900/50 text-green-400' :
                          org.subscription?.status === 'trial' ? 'bg-yellow-900/50 text-yellow-400' :
                          org.subscription?.status === 'past_due' ? 'bg-red-900/50 text-red-400' :
                          'bg-gray-700 text-gray-400'
                        }`}>
                          {org.isArchived ? 'Archived' : (org.subscription?.status || 'None')}
                        </span>
                        {!org.isArchived && org.subscription?.status === 'trial' && org.subscription.trialEndsAt && (
                          <p className="text-gray-500 text-xs mt-1">
                            Ends: {new Date(org.subscription.trialEndsAt).toLocaleDateString()}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-300">
                        {org.subscription?.package || '-'}
                      </td>
                      <td className="px-4 py-3 text-gray-300">{org.stats.users}</td>
                      <td className="px-4 py-3 text-gray-300">{org.stats.audits}</td>
                      <td className="px-4 py-3">
                        <span className={`font-medium ${
                          org.aiCreditsBalance < 100 ? 'text-red-400' :
                          org.aiCreditsBalance < 500 ? 'text-yellow-400' :
                          'text-green-400'
                        }`}>
                          {org.aiCreditsBalance.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-sm">
                        {new Date(org.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => navigate(`/platform-admin/organizations/${org.id}`)}
                            className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg"
                            title="View Details"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          </button>
                          {!org.isArchived && (
                            <>
                              <button
                                onClick={() => openEditModal(org)}
                                className="p-1.5 text-gray-400 hover:text-blue-400 hover:bg-gray-700 rounded-lg"
                                title="Edit"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                              </button>
                              <button
                                onClick={() => handleImpersonate(org.id)}
                                className="p-1.5 text-gray-400 hover:text-indigo-400 hover:bg-gray-700 rounded-lg"
                                title="Impersonate"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                </svg>
                              </button>
                              <button
                                onClick={() => { setArchivingOrg(org); setShowArchiveModal(true); }}
                                className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-gray-700 rounded-lg"
                                title="Archive"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            </>
                          )}
                          {org.isArchived && (
                            <button
                              onClick={() => handleRestore(org.id)}
                              className="p-1.5 text-gray-400 hover:text-green-400 hover:bg-gray-700 rounded-lg"
                              title="Restore"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                              </svg>
                            </button>
                          )}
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
      </div>

      {/* Create Organization Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-lg">
            <h3 className="text-lg font-semibold text-white mb-4">Create Organization</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Organization Name *</label>
                <input
                  type="text"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  placeholder="Acme Corp"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Industry</label>
                  <input
                    type="text"
                    value={createForm.industry}
                    onChange={(e) => setCreateForm({ ...createForm, industry: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                    placeholder="Technology"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Country</label>
                  <input
                    type="text"
                    value={createForm.country}
                    onChange={(e) => setCreateForm({ ...createForm, country: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                    placeholder="United States"
                  />
                </div>
              </div>
              <hr className="border-gray-700" />
              <p className="text-sm text-gray-400">Admin Account</p>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Admin Full Name *</label>
                <input
                  type="text"
                  value={createForm.adminFullName}
                  onChange={(e) => setCreateForm({ ...createForm, adminFullName: e.target.value })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  placeholder="John Doe"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Admin Email *</label>
                <input
                  type="email"
                  value={createForm.adminEmail}
                  onChange={(e) => setCreateForm({ ...createForm, adminEmail: e.target.value })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  placeholder="admin@example.com"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Admin Password *</label>
                <input
                  type="password"
                  value={createForm.adminPassword}
                  onChange={(e) => setCreateForm({ ...createForm, adminPassword: e.target.value })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  placeholder="Min 8 characters"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => { setShowCreateModal(false); setCreateForm({ name: '', industry: '', country: '', adminEmail: '', adminFullName: '', adminPassword: '' }); }}
                className="px-4 py-2 text-gray-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                disabled={actionLoading}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
              >
                {actionLoading ? 'Creating...' : 'Create Organization'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Organization Modal */}
      {showEditModal && editingOrg && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-lg">
            <h3 className="text-lg font-semibold text-white mb-4">Edit Organization</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Organization Name</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Industry</label>
                  <input
                    type="text"
                    value={editForm.industry}
                    onChange={(e) => setEditForm({ ...editForm, industry: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Country</label>
                  <input
                    type="text"
                    value={editForm.country}
                    onChange={(e) => setEditForm({ ...editForm, country: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">AI Credits Balance</label>
                <input
                  type="number"
                  value={editForm.aiCreditsBalance}
                  onChange={(e) => setEditForm({ ...editForm, aiCreditsBalance: parseInt(e.target.value) || 0 })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => { setShowEditModal(false); setEditingOrg(null); }}
                className="px-4 py-2 text-gray-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleEdit}
                disabled={actionLoading}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
              >
                {actionLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Archive Confirmation Modal */}
      {showArchiveModal && archivingOrg && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-white mb-4">Archive Organization</h3>
            <p className="text-gray-400 mb-2">
              Are you sure you want to archive <span className="text-white font-medium">{archivingOrg.name}</span>?
            </p>
            <p className="text-gray-500 text-sm mb-4">
              This will deactivate all {archivingOrg.stats.users} user(s) in the organization. You can restore it later.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => { setShowArchiveModal(false); setArchivingOrg(null); }}
                className="px-4 py-2 text-gray-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleArchive}
                disabled={actionLoading}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-800 text-white rounded-lg"
              >
                {actionLoading ? 'Archiving...' : 'Archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PlatformAdminLayout>
  );
}
