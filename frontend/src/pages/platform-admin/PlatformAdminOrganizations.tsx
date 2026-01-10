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

  const fetchOrganizations = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
        ...(search && { search }),
        ...(statusFilter !== 'all' && { status: statusFilter }),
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
        // Store the impersonation token in regular auth storage
        localStorage.setItem('token', data.token);
        // Open in new tab
        window.open('/dashboard', '_blank');
      }
    } catch (error) {
      console.error('Impersonation failed:', error);
    }
  };

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">Organizations</h1>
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
                    <tr key={org.id} className="border-t border-gray-700 hover:bg-gray-700/30">
                      <td className="px-4 py-3">
                        <div>
                          <Link
                            to={`/platform-admin/organizations/${org.id}`}
                            className="text-white font-medium hover:text-indigo-400"
                          >
                            {org.name}
                          </Link>
                          <p className="text-gray-500 text-xs">{org.slug}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          org.subscription?.status === 'active' ? 'bg-green-900/50 text-green-400' :
                          org.subscription?.status === 'trial' ? 'bg-yellow-900/50 text-yellow-400' :
                          org.subscription?.status === 'past_due' ? 'bg-red-900/50 text-red-400' :
                          'bg-gray-700 text-gray-400'
                        }`}>
                          {org.subscription?.status || 'None'}
                        </span>
                        {org.subscription?.status === 'trial' && org.subscription.trialEndsAt && (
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
                          <button
                            onClick={() => handleImpersonate(org.id)}
                            className="p-1.5 text-gray-400 hover:text-indigo-400 hover:bg-gray-700 rounded-lg"
                            title="Impersonate"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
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
    </PlatformAdminLayout>
  );
}
