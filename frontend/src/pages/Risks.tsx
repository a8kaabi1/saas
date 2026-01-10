import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../utils/api';

interface Risk {
  id: string;
  title: string;
  description: string;
  category: string;
  likelihood: string;
  impact: string;
  riskScore: number;
  status: string;
  mitigationPlan: string | null;
  dueDate: string | null;
  owner: {
    fullName: string;
  } | null;
  createdAt: string;
}

// Roles that can create/edit/delete risks (everyone except viewer)
const canModifyRisks = (role: string | undefined): boolean => {
  return role !== 'viewer';
};

// Valid filter values
const VALID_CATEGORIES = ['all', 'operational', 'data_privacy', 'bias_fairness', 'security', 'legal', 'reputational'];
const VALID_STATUSES = ['all', 'open', 'in_progress', 'mitigated', 'accepted', 'closed'];
const VALID_DATE_FILTERS = ['all', 'today', 'this_week', 'this_month'];

// Helper function to check if date falls within the filter
const matchesDateFilter = (dateStr: string, filter: string): boolean => {
  if (filter === 'all') return true;

  const itemDate = new Date(dateStr);
  const now = new Date();

  // Reset time for accurate date comparisons
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const itemDay = new Date(itemDate.getFullYear(), itemDate.getMonth(), itemDate.getDate());

  switch (filter) {
    case 'today':
      return itemDay.getTime() === today.getTime();
    case 'this_week': {
      // Get start of week (Sunday)
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      // Get end of week (Saturday)
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      return itemDay >= startOfWeek && itemDay <= endOfWeek;
    }
    case 'this_month':
      return itemDate.getFullYear() === now.getFullYear() && itemDate.getMonth() === now.getMonth();
    default:
      return true;
  }
};

export function Risks() {
  const { user, logout, token } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [risks, setRisks] = useState<Risk[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: '',
    description: '',
    category: 'operational',
    likelihood: 'medium',
    impact: 'medium',
    mitigationPlan: '',
    dueDate: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Initialize filters from URL parameters
  const getInitialCategory = useCallback(() => {
    const urlCategory = searchParams.get('category');
    return urlCategory && VALID_CATEGORIES.includes(urlCategory) ? urlCategory : 'all';
  }, [searchParams]);

  const getInitialStatus = useCallback(() => {
    const urlStatus = searchParams.get('status');
    return urlStatus && VALID_STATUSES.includes(urlStatus) ? urlStatus : 'all';
  }, [searchParams]);

  const getInitialDateFilter = useCallback(() => {
    const urlDateFilter = searchParams.get('created');
    return urlDateFilter && VALID_DATE_FILTERS.includes(urlDateFilter) ? urlDateFilter : 'all';
  }, [searchParams]);

  const [categoryFilter, setCategoryFilter] = useState<string>(getInitialCategory);
  const [statusFilter, setStatusFilter] = useState<string>(getInitialStatus);
  const [dateFilter, setDateFilter] = useState<string>(getInitialDateFilter);

  // Sync URL params with filter state on mount and when URL changes
  useEffect(() => {
    const urlCategory = searchParams.get('category');
    const urlStatus = searchParams.get('status');
    const urlDateFilter = searchParams.get('created');

    if (urlCategory && VALID_CATEGORIES.includes(urlCategory) && urlCategory !== categoryFilter) {
      setCategoryFilter(urlCategory);
    }
    if (urlStatus && VALID_STATUSES.includes(urlStatus) && urlStatus !== statusFilter) {
      setStatusFilter(urlStatus);
    }
    if (urlDateFilter && VALID_DATE_FILTERS.includes(urlDateFilter) && urlDateFilter !== dateFilter) {
      setDateFilter(urlDateFilter);
    }
  }, [searchParams]);

  // Update URL when filters change
  const updateFiltersInUrl = useCallback((category: string, status: string, created: string) => {
    const newParams = new URLSearchParams();
    if (category !== 'all') {
      newParams.set('category', category);
    }
    if (status !== 'all') {
      newParams.set('status', status);
    }
    if (created !== 'all') {
      newParams.set('created', created);
    }
    setSearchParams(newParams, { replace: true });
  }, [setSearchParams]);

  // Handler for category filter change
  const handleCategoryChange = (value: string) => {
    setCategoryFilter(value);
    updateFiltersInUrl(value, statusFilter, dateFilter);
  };

  // Handler for status filter change
  const handleStatusChange = (value: string) => {
    setStatusFilter(value);
    updateFiltersInUrl(categoryFilter, value, dateFilter);
  };

  // Handler for date filter change
  const handleDateFilterChange = (value: string) => {
    setDateFilter(value);
    updateFiltersInUrl(categoryFilter, statusFilter, value);
  };

  // Handler for clearing all filters
  const handleClearFilters = () => {
    setCategoryFilter('all');
    setStatusFilter('all');
    setDateFilter('all');
    setSearchParams({}, { replace: true });
  };

  const canModify = canModifyRisks(user?.role);

  // Filter risks based on category, status, and date
  const filteredRisks = risks.filter((risk) => {
    const matchesCategory = categoryFilter === 'all' || risk.category === categoryFilter;
    const matchesStatus = statusFilter === 'all' || risk.status === statusFilter;
    const matchesDate = matchesDateFilter(risk.createdAt, dateFilter);
    return matchesCategory && matchesStatus && matchesDate;
  });

  // Auto-open create modal when navigating to /risks/new
  useEffect(() => {
    if (location.pathname === '/risks/new' && canModify) {
      setShowCreateModal(true);
    }
  }, [location.pathname, canModify]);

  // Close modal handler that also navigates away from /new
  const handleCloseCreateModal = () => {
    setShowCreateModal(false);
    if (location.pathname === '/risks/new') {
      navigate('/risks');
    }
  };

  useEffect(() => {
    fetchRisks();
  }, [token]);

  const fetchRisks = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/risks', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      const data = await response.json();
      if (response.ok) {
        setRisks(data.risks || []);
      }
    } catch (err) {
      console.error('Failed to fetch risks:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRisk = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent double submission
    if (submitting) return;

    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch('http://localhost:3001/api/risks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(createForm),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to create risk');
      }

      setSuccess('Risk created successfully!');
      handleCloseCreateModal();
      setCreateForm({
        title: '',
        description: '',
        category: 'operational',
        likelihood: 'medium',
        impact: 'medium',
        mitigationPlan: '',
        dueDate: '',
      });
      fetchRisks();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const getRiskScoreColor = (score: number) => {
    if (score >= 6) return 'bg-red-100 text-red-800';
    if (score >= 4) return 'bg-amber-100 text-amber-800';
    return 'bg-green-100 text-green-800';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-red-100 text-red-800';
      case 'in_progress': return 'bg-amber-100 text-amber-800';
      case 'mitigated': return 'bg-green-100 text-green-800';
      case 'accepted': return 'bg-blue-100 text-blue-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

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
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
                <Link to="/reports" className="text-sm font-medium text-gray-600 hover:text-gray-900">Reports</Link>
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
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Risk Register</h2>
            <p className="mt-1 text-sm text-gray-600">
              Track and manage organizational risks.
            </p>
          </div>
          {canModify && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
            >
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Create Risk
            </button>
          )}
        </div>

        {/* Success/Error Messages */}
        {success && (
          <div className="mb-6 p-4 bg-green-50 text-green-800 border border-green-200 rounded-md">
            {success}
            <button onClick={() => setSuccess(null)} className="float-right text-green-600 hover:text-green-800">&times;</button>
          </div>
        )}
        {error && (
          <div className="mb-6 p-4 bg-red-50 text-red-800 border border-red-200 rounded-md">
            {error}
            <button onClick={() => setError(null)} className="float-right text-red-600 hover:text-red-800">&times;</button>
          </div>
        )}

        {/* Filters */}
        <div className="mb-6 flex gap-4 items-center">
          <div className="flex items-center gap-2">
            <label htmlFor="category-filter" className="text-sm font-medium text-gray-700">Category:</label>
            <select
              id="category-filter"
              value={categoryFilter}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary text-sm"
            >
              <option value="all">All</option>
              <option value="operational">Operational</option>
              <option value="data_privacy">Data Privacy</option>
              <option value="bias_fairness">Bias & Fairness</option>
              <option value="security">Security</option>
              <option value="legal">Legal</option>
              <option value="reputational">Reputational</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="status-filter" className="text-sm font-medium text-gray-700">Status:</label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary text-sm"
            >
              <option value="all">All</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="mitigated">Mitigated</option>
              <option value="accepted">Accepted</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="date-filter" className="text-sm font-medium text-gray-700">Created:</label>
            <select
              id="date-filter"
              value={dateFilter}
              onChange={(e) => handleDateFilterChange(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary text-sm"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
            </select>
          </div>
          {(categoryFilter !== 'all' || statusFilter !== 'all' || dateFilter !== 'all') && (
            <button
              onClick={handleClearFilters}
              className="text-sm text-gray-500 hover:text-gray-700 underline"
            >
              Clear All
            </button>
          )}
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading risks...</p>
          </div>
        ) : filteredRisks.length > 0 ? (
          /* Risks Table */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 sticky top-0 z-10">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-gray-50">Risk</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Score</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Owner</th>
                  <th className="relative px-6 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredRisks.map((risk, index) => (
                  <tr key={risk.id} className={`hover:bg-gray-100 ${index % 2 === 1 ? 'bg-gray-50' : ''}`}>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900">{risk.title}</div>
                      <div className="text-sm text-gray-500 truncate max-w-md">{risk.description}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-600 capitalize">{risk.category.replace('_', ' ')}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${getRiskScoreColor(risk.riskScore)}`}>
                        {risk.riskScore}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${getStatusColor(risk.status)}`}>
                        {risk.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {risk.owner?.fullName || 'Unassigned'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <Link
                        to={`/risks/${risk.id}`}
                        className="text-primary hover:text-primary-hover"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : risks.length > 0 ? (
          /* No Matching Results */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-gray-900">No matching risks</h3>
            <p className="mt-2 text-sm text-gray-600">
              No risks match your current filters. Try adjusting the category or status filter.
            </p>
            <button
              onClick={handleClearFilters}
              className="mt-6 inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          /* Empty State */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-gray-900">No risks registered</h3>
            <p className="mt-2 text-sm text-gray-600">
              {canModify
                ? 'Get started by creating your first risk entry.'
                : 'No risks have been registered yet. Contact your risk manager to add one.'}
            </p>
            {canModify && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="mt-6 inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
              >
                Create First Risk
              </button>
            )}
          </div>
        )}
      </main>

      {/* Create Risk Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">Create New Risk</h3>
                <button onClick={handleCloseCreateModal} className="text-gray-400 hover:text-gray-600">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <form onSubmit={handleCreateRisk} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={createForm.title}
                    onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                    placeholder="Enter risk title"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    value={createForm.description}
                    onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                    placeholder="Describe the risk..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
                    <select
                      value={createForm.category}
                      onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                    >
                      <option value="operational">Operational</option>
                      <option value="data_privacy">Data Privacy</option>
                      <option value="bias_fairness">Bias & Fairness</option>
                      <option value="security">Security</option>
                      <option value="legal">Legal</option>
                      <option value="reputational">Reputational</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Likelihood *</label>
                    <select
                      value={createForm.likelihood}
                      onChange={(e) => setCreateForm({ ...createForm, likelihood: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Impact *</label>
                  <select
                    value={createForm.impact}
                    onChange={(e) => setCreateForm({ ...createForm, impact: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mitigation Plan</label>
                  <textarea
                    value={createForm.mitigationPlan}
                    onChange={(e) => setCreateForm({ ...createForm, mitigationPlan: e.target.value })}
                    rows={2}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                    placeholder="How will this risk be mitigated?"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={createForm.dueDate}
                    onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={handleCloseCreateModal}
                    disabled={submitting}
                    className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? 'Creating...' : 'Create Risk'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Risks;
