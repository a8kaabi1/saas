import { useState, useEffect } from 'react';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface AuditLog {
  id: string;
  admin: {
    id: string;
    email: string;
    fullName: string;
  };
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  resourceName: string | null;
  details: Record<string, any>;
  previousValue: any;
  newValue: any;
  ipAddress: string | null;
  userAgent: string | null;
  success: boolean;
  errorMessage: string | null;
  createdAt: string;
}

interface Filters {
  admins: Array<{ id: string; label: string }>;
  actions: Array<{ value: string; count: number }>;
  resourceTypes: Array<{ value: string; count: number }>;
}

interface Stats {
  period: string;
  stats: {
    totalLogs: number;
    failedActions: number;
    successRate: string;
  };
  actionsByType: Array<{ action: string; count: number }>;
  actionsByAdmin: Array<{ adminId: string; adminName: string; adminEmail: string; count: number }>;
  logsPerDay: Array<{ date: string; count: number }>;
}

export function PlatformAdminAuditLogs() {
  const { token } = usePlatformAdmin();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [filters, setFilters] = useState<Filters | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filter states
  const [actionFilter, setActionFilter] = useState('all');
  const [adminFilter, setAdminFilter] = useState('all');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('all');
  const [successFilter, setSuccessFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  // Modal states
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [exporting, setExporting] = useState(false);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '50',
        ...(actionFilter !== 'all' && { action: actionFilter }),
        ...(adminFilter !== 'all' && { adminId: adminFilter }),
        ...(resourceTypeFilter !== 'all' && { resourceType: resourceTypeFilter }),
        ...(successFilter !== 'all' && { success: successFilter }),
        ...(startDate && { startDate }),
        ...(endDate && { endDate }),
        ...(search && { search }),
      });

      const response = await fetch(`${API_URL}/api/platform-admin/audit-logs?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        setLogs(data.logs);
        setFilters(data.filters);
        setTotalPages(data.pagination.totalPages);
        setTotal(data.pagination.total);
      }
    } catch (error) {
      console.error('Failed to fetch audit logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/audit-logs/stats?days=7`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  useEffect(() => {
    fetchLogs();
    fetchStats();
  }, [token, page, actionFilter, adminFilter, resourceTypeFilter, successFilter, startDate, endDate]);

  useEffect(() => {
    const debounce = setTimeout(() => {
      setPage(1);
      fetchLogs();
    }, 300);
    return () => clearTimeout(debounce);
  }, [search]);

  const handleExport = async (format: 'csv' | 'json') => {
    setExporting(true);
    try {
      const params = new URLSearchParams({
        ...(actionFilter !== 'all' && { action: actionFilter }),
        ...(adminFilter !== 'all' && { adminId: adminFilter }),
        ...(resourceTypeFilter !== 'all' && { resourceType: resourceTypeFilter }),
        ...(successFilter !== 'all' && { success: successFilter }),
        ...(startDate && { startDate }),
        ...(endDate && { endDate }),
      });

      const response = await fetch(`${API_URL}/api/platform-admin/audit-logs/export/${format}?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.${format}`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();
      }
    } catch (error) {
      console.error('Export failed:', error);
      alert('Export failed');
    } finally {
      setExporting(false);
    }
  };

  const formatAction = (action: string) => {
    return action.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  };

  const getActionColor = (action: string) => {
    if (action.includes('create') || action === 'login') return 'bg-green-900/50 text-green-400';
    if (action.includes('delete') || action.includes('archive')) return 'bg-red-900/50 text-red-400';
    if (action.includes('update') || action.includes('change')) return 'bg-blue-900/50 text-blue-400';
    if (action.includes('failed') || action.includes('error')) return 'bg-red-900/50 text-red-400';
    return 'bg-gray-700 text-gray-300';
  };

  const clearFilters = () => {
    setActionFilter('all');
    setAdminFilter('all');
    setResourceTypeFilter('all');
    setSuccessFilter('all');
    setStartDate('');
    setEndDate('');
    setSearch('');
    setPage(1);
  };

  const hasActiveFilters = actionFilter !== 'all' || adminFilter !== 'all' ||
    resourceTypeFilter !== 'all' || successFilter !== 'all' ||
    startDate !== '' || endDate !== '' || search !== '';

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Admin Audit Trail</h1>
            <p className="text-gray-400 text-sm mt-1">Track all platform admin actions</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowStats(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              Stats
            </button>
            <div className="relative">
              <button
                onClick={() => handleExport('csv')}
                disabled={exporting}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg flex items-center gap-2 disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                {exporting ? 'Exporting...' : 'Export CSV'}
              </button>
            </div>
            <button
              onClick={() => handleExport('json')}
              disabled={exporting}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2 disabled:opacity-50"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Export JSON
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-gray-800 rounded-xl p-4">
          <div className="flex flex-wrap gap-4">
            <div className="flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder="Search by resource name, ID, or error..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <select
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
              className="px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Actions</option>
              {filters?.actions.map(a => (
                <option key={a.value} value={a.value}>
                  {formatAction(a.value)} ({a.count})
                </option>
              ))}
            </select>
            <select
              value={adminFilter}
              onChange={(e) => { setAdminFilter(e.target.value); setPage(1); }}
              className="px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Admins</option>
              {filters?.admins.map(a => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
            <select
              value={resourceTypeFilter}
              onChange={(e) => { setResourceTypeFilter(e.target.value); setPage(1); }}
              className="px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Resource Types</option>
              {filters?.resourceTypes.map(r => (
                <option key={r.value} value={r.value}>
                  {r.value} ({r.count})
                </option>
              ))}
            </select>
            <select
              value={successFilter}
              onChange={(e) => { setSuccessFilter(e.target.value); setPage(1); }}
              className="px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Status</option>
              <option value="true">Success Only</option>
              <option value="false">Failed Only</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-4 mt-4">
            <div className="flex items-center gap-2">
              <label className="text-gray-400 text-sm">From:</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
                className="px-3 py-1.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-gray-400 text-sm">To:</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
                className="px-3 py-1.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="px-3 py-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg text-sm"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Results count */}
        <div className="text-gray-400 text-sm">
          Showing {logs.length} of {total} audit logs
        </div>

        {/* Table */}
        <div className="bg-gray-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-gray-400">Loading...</div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-gray-400">No audit logs found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-gray-400 text-sm bg-gray-800/50">
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                    <th className="px-4 py-3 font-medium">Admin</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Resource</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">IP Address</th>
                    <th className="px-4 py-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="border-t border-gray-700 hover:bg-gray-700/30">
                      <td className="px-4 py-3">
                        <div className="text-white text-sm">
                          {new Date(log.createdAt).toLocaleDateString()}
                        </div>
                        <div className="text-gray-500 text-xs">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-white text-sm">{log.admin.fullName}</div>
                        <div className="text-gray-500 text-xs">{log.admin.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${getActionColor(log.action)}`}>
                          {formatAction(log.action)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {log.resourceType ? (
                          <div>
                            <span className="text-gray-400 text-xs uppercase">{log.resourceType}</span>
                            <div className="text-white text-sm">{log.resourceName || log.resourceId || '-'}</div>
                          </div>
                        ) : (
                          <span className="text-gray-500 text-sm">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {log.success ? (
                          <span className="px-2 py-1 bg-green-900/50 text-green-400 rounded-full text-xs font-medium">
                            Success
                          </span>
                        ) : (
                          <div>
                            <span className="px-2 py-1 bg-red-900/50 text-red-400 rounded-full text-xs font-medium">
                              Failed
                            </span>
                            {log.errorMessage && (
                              <div className="text-red-400 text-xs mt-1 max-w-32 truncate" title={log.errorMessage}>
                                {log.errorMessage}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-sm">
                        {log.ipAddress || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setSelectedLog(log)}
                          className="p-1.5 text-gray-400 hover:text-indigo-400 hover:bg-gray-700 rounded-lg"
                          title="View Details"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        </button>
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

        {/* Log Detail Modal */}
        {selectedLog && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-2xl max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-white">Audit Log Details</h3>
                <button
                  onClick={() => setSelectedLog(null)}
                  className="p-1 text-gray-400 hover:text-white"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Timestamp</label>
                    <p className="text-white">{new Date(selectedLog.createdAt).toLocaleString()}</p>
                  </div>
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Admin</label>
                    <p className="text-white">{selectedLog.admin.fullName}</p>
                    <p className="text-gray-500 text-sm">{selectedLog.admin.email}</p>
                  </div>
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Action</label>
                    <p className="text-white">{formatAction(selectedLog.action)}</p>
                  </div>
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Status</label>
                    <p className={selectedLog.success ? 'text-green-400' : 'text-red-400'}>
                      {selectedLog.success ? 'Success' : 'Failed'}
                    </p>
                    {selectedLog.errorMessage && (
                      <p className="text-red-400 text-sm mt-1">{selectedLog.errorMessage}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Resource Type</label>
                    <p className="text-white">{selectedLog.resourceType || '-'}</p>
                  </div>
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Resource ID</label>
                    <p className="text-white text-sm font-mono">{selectedLog.resourceId || '-'}</p>
                  </div>
                </div>

                {selectedLog.resourceName && (
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Resource Name</label>
                    <p className="text-white">{selectedLog.resourceName}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-gray-400 text-xs uppercase">IP Address</label>
                    <p className="text-white font-mono">{selectedLog.ipAddress || '-'}</p>
                  </div>
                  <div>
                    <label className="text-gray-400 text-xs uppercase">User Agent</label>
                    <p className="text-white text-sm truncate" title={selectedLog.userAgent || ''}>
                      {selectedLog.userAgent || '-'}
                    </p>
                  </div>
                </div>

                {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Additional Details</label>
                    <pre className="mt-1 p-3 bg-gray-900 rounded-lg text-sm text-gray-300 overflow-x-auto">
                      {JSON.stringify(selectedLog.details, null, 2)}
                    </pre>
                  </div>
                )}

                {selectedLog.previousValue && (
                  <div>
                    <label className="text-gray-400 text-xs uppercase">Previous Value</label>
                    <pre className="mt-1 p-3 bg-red-900/20 border border-red-900/50 rounded-lg text-sm text-red-300 overflow-x-auto">
                      {JSON.stringify(selectedLog.previousValue, null, 2)}
                    </pre>
                  </div>
                )}

                {selectedLog.newValue && (
                  <div>
                    <label className="text-gray-400 text-xs uppercase">New Value</label>
                    <pre className="mt-1 p-3 bg-green-900/20 border border-green-900/50 rounded-lg text-sm text-green-300 overflow-x-auto">
                      {JSON.stringify(selectedLog.newValue, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              <div className="flex justify-end mt-6">
                <button
                  onClick={() => setSelectedLog(null)}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Stats Modal */}
        {showStats && stats && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-3xl">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-white">Audit Log Statistics (Last 7 Days)</h3>
                <button
                  onClick={() => setShowStats(false)}
                  className="p-1 text-gray-400 hover:text-white"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="bg-gray-700/50 rounded-lg p-4">
                  <p className="text-gray-400 text-sm">Total Actions</p>
                  <p className="text-2xl font-bold text-white">{stats.stats.totalLogs}</p>
                </div>
                <div className="bg-gray-700/50 rounded-lg p-4">
                  <p className="text-gray-400 text-sm">Failed Actions</p>
                  <p className="text-2xl font-bold text-red-400">{stats.stats.failedActions}</p>
                </div>
                <div className="bg-gray-700/50 rounded-lg p-4">
                  <p className="text-gray-400 text-sm">Success Rate</p>
                  <p className="text-2xl font-bold text-green-400">{stats.stats.successRate}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <h4 className="text-white font-medium mb-3">Top Actions</h4>
                  <div className="space-y-2">
                    {stats.actionsByType.slice(0, 5).map(action => (
                      <div key={action.action} className="flex items-center justify-between">
                        <span className="text-gray-300 text-sm">{formatAction(action.action)}</span>
                        <span className="text-gray-400 text-sm">{action.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="text-white font-medium mb-3">Top Admins</h4>
                  <div className="space-y-2">
                    {stats.actionsByAdmin.slice(0, 5).map(admin => (
                      <div key={admin.adminId} className="flex items-center justify-between">
                        <span className="text-gray-300 text-sm">{admin.adminName}</span>
                        <span className="text-gray-400 text-sm">{admin.count} actions</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end mt-6">
                <button
                  onClick={() => setShowStats(false)}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
