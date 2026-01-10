import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface Subscription {
  id: string;
  organization: { id: string; name: string; slug: string };
  package: { id: string; name: string; slug: string; priceMonthly: number };
  status: string;
  trialEndsAt: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  stripeSubscriptionId: string | null;
  recentInvoices: Array<{ id: string; status: string; amount: number; createdAt: string }>;
  createdAt: string;
}

interface Package {
  id: string;
  name: string;
  slug: string;
}

export function PlatformAdminSubscriptions() {
  const { token } = usePlatformAdmin();
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [packageFilter, setPackageFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedSub, setSelectedSub] = useState<Subscription | null>(null);
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [showChangeModal, setShowChangeModal] = useState(false);
  const [extendDays, setExtendDays] = useState(14);
  const [newPackageId, setNewPackageId] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchSubscriptions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
        ...(statusFilter !== 'all' && { status: statusFilter }),
        ...(packageFilter !== 'all' && { package: packageFilter }),
      });
      const response = await fetch(`${API_URL}/api/platform-admin/subscriptions?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setSubscriptions(data.subscriptions);
        setPackages(data.packages);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Failed to fetch subscriptions:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubscriptions();
  }, [token, page, statusFilter, packageFilter]);

  const handleExtendTrial = async () => {
    if (!selectedSub) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/subscriptions/${selectedSub.id}/extend-trial`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ days: extendDays }),
      });
      if (response.ok) {
        setShowExtendModal(false);
        setSelectedSub(null);
        fetchSubscriptions();
      }
    } catch (error) {
      console.error('Extend trial failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleChangePlan = async () => {
    if (!selectedSub || !newPackageId) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/subscriptions/${selectedSub.id}/change-plan`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ packageId: newPackageId }),
      });
      if (response.ok) {
        setShowChangeModal(false);
        setSelectedSub(null);
        setNewPackageId('');
        fetchSubscriptions();
      }
    } catch (error) {
      console.error('Change plan failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-900/50 text-green-400';
      case 'trial': return 'bg-yellow-900/50 text-yellow-400';
      case 'past_due': return 'bg-red-900/50 text-red-400';
      case 'canceled': return 'bg-gray-700 text-gray-400';
      default: return 'bg-gray-700 text-gray-400';
    }
  };

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">Subscription Management</h1>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-4">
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
            <option value="expired">Expired</option>
          </select>
          <select
            value={packageFilter}
            onChange={(e) => { setPackageFilter(e.target.value); setPage(1); }}
            className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">All Packages</option>
            {packages.map(pkg => (
              <option key={pkg.id} value={pkg.slug}>{pkg.name}</option>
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
                    <th className="px-4 py-3 font-medium">Organization</th>
                    <th className="px-4 py-3 font-medium">Package</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Period End</th>
                    <th className="px-4 py-3 font-medium">Invoices</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptions.map((sub) => (
                    <tr key={sub.id} className="border-t border-gray-700 hover:bg-gray-700/30">
                      <td className="px-4 py-3">
                        <Link
                          to={`/platform-admin/organizations/${sub.organization.id}`}
                          className="text-white font-medium hover:text-indigo-400"
                        >
                          {sub.organization.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 bg-indigo-900/50 text-indigo-300 rounded text-xs">
                          {sub.package.name}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(sub.status)}`}>
                          {sub.status}
                        </span>
                        {sub.cancelAtPeriodEnd && (
                          <span className="ml-2 text-xs text-gray-500">(canceling)</span>
                        )}
                        {sub.status === 'trial' && sub.trialEndsAt && (
                          <p className="text-gray-500 text-xs mt-1">
                            Trial ends: {new Date(sub.trialEndsAt).toLocaleDateString()}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-300 text-sm">
                        {new Date(sub.currentPeriodEnd).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {sub.recentInvoices.slice(0, 3).map((inv) => (
                            <span
                              key={inv.id}
                              className={`w-2 h-2 rounded-full ${
                                inv.status === 'paid' ? 'bg-green-500' :
                                inv.status === 'open' ? 'bg-yellow-500' :
                                'bg-gray-500'
                              }`}
                              title={`${inv.status}: $${(inv.amount / 100).toFixed(2)}`}
                            />
                          ))}
                          {sub.recentInvoices.length > 0 && (
                            <span className="text-gray-500 text-xs ml-1">
                              ${(sub.recentInvoices[0]?.amount / 100 || 0).toFixed(0)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {sub.status === 'trial' && (
                            <button
                              onClick={() => { setSelectedSub(sub); setShowExtendModal(true); }}
                              className="p-1.5 text-gray-400 hover:text-yellow-400 hover:bg-gray-700 rounded-lg"
                              title="Extend Trial"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                            </button>
                          )}
                          <button
                            onClick={() => { setSelectedSub(sub); setNewPackageId(sub.package.id); setShowChangeModal(true); }}
                            className="p-1.5 text-gray-400 hover:text-indigo-400 hover:bg-gray-700 rounded-lg"
                            title="Change Plan"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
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

        {/* Extend Trial Modal */}
        {showExtendModal && selectedSub && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Extend Trial</h3>
              <p className="text-gray-400 mb-4">
                Extend trial for <span className="text-white">{selectedSub.organization.name}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Days to add</label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={extendDays}
                  onChange={(e) => setExtendDays(parseInt(e.target.value) || 14)}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowExtendModal(false); setSelectedSub(null); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleExtendTrial}
                  disabled={actionLoading}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Extending...' : 'Extend Trial'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Change Plan Modal */}
        {showChangeModal && selectedSub && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Change Plan</h3>
              <p className="text-gray-400 mb-4">
                Change plan for <span className="text-white">{selectedSub.organization.name}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Select new package</label>
                <select
                  value={newPackageId}
                  onChange={(e) => setNewPackageId(e.target.value)}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                >
                  {packages.map(pkg => (
                    <option key={pkg.id} value={pkg.id}>{pkg.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowChangeModal(false); setSelectedSub(null); setNewPackageId(''); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleChangePlan}
                  disabled={actionLoading || newPackageId === selectedSub.package.id}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Changing...' : 'Change Plan'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
