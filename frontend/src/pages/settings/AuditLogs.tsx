import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../utils/api';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

interface AuditLog {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: Record<string, any>;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  severity: string;
  category: string;
  outcome: string;
  integrityHash: string | null;
  user: {
    id: string;
    email: string;
    fullName: string;
  } | null;
}

interface DashboardMetrics {
  totalLogs: number;
  logsByCategory: Record<string, number>;
  logsBySeverity: Record<string, number>;
  logsByOutcome: Record<string, number>;
  topActions: Array<{ action: string; count: number }>;
  topUsers: Array<{ userId: string; userName: string; count: number }>;
  trendsOverTime: Array<{ date: string; count: number }>;
  securityAlerts: number;
  failedOperations: number;
}

interface RetentionPolicy {
  defaultRetention: number;
  authRetention: number;
  securityRetention: number;
  complianceRetention: number;
  autoExportEnabled: boolean;
  siemEndpoint: string | null;
  siemFormat: string;
}

const actionLabels: Record<string, { label: string; color: string }> = {
  login_success: { label: 'Login', color: 'bg-green-100 text-green-800' },
  login_failed: { label: 'Failed Login', color: 'bg-red-100 text-red-800' },
  logout: { label: 'Logout', color: 'bg-gray-100 text-gray-800' },
  register: { label: 'Registration', color: 'bg-blue-100 text-blue-800' },
  password_change: { label: 'Password Change', color: 'bg-yellow-100 text-yellow-800' },
  password_reset_request: { label: 'Password Reset Request', color: 'bg-orange-100 text-orange-800' },
  password_reset_complete: { label: 'Password Reset Complete', color: 'bg-purple-100 text-purple-800' },
  token_refresh: { label: 'Token Refresh', color: 'bg-gray-100 text-gray-600' },
  invitation_accepted: { label: 'Invitation Accepted', color: 'bg-green-100 text-green-800' },
  account_deletion: { label: 'Account Deleted', color: 'bg-red-100 text-red-800' },
  data_export: { label: 'Data Export', color: 'bg-blue-100 text-blue-800' },
  ai_system_created: { label: 'AI System Created', color: 'bg-blue-100 text-blue-800' },
  ai_system_updated: { label: 'AI System Updated', color: 'bg-yellow-100 text-yellow-800' },
  ai_system_deleted: { label: 'AI System Deleted', color: 'bg-red-100 text-red-800' },
};

const SEVERITY_COLORS: Record<string, string> = {
  info: '#3b82f6',
  warning: '#f59e0b',
  error: '#ef4444',
  critical: '#7c3aed',
};

const CATEGORY_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16', '#6366f1'];

export function AuditLogs() {
  const { user, logout, token } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'logs' | 'dashboard' | 'settings'>('dashboard');
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [retentionPolicy, setRetentionPolicy] = useState<RetentionPolicy | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [exporting, setExporting] = useState(false);

  const fetchMetrics = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3001/api/enhanced-audit-logs/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setMetrics(data);
      }
    } catch (error) {
      console.error('Failed to fetch metrics:', error);
    }
  }, [token]);

  const fetchRetentionPolicy = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3001/api/enhanced-audit-logs/retention-policy', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setRetentionPolicy(data);
      }
    } catch (error) {
      console.error('Failed to fetch retention policy:', error);
    }
  }, [token]);

  useEffect(() => {
    fetchMetrics();
    if (user?.role === 'org_admin') {
      fetchRetentionPolicy();
    }
  }, [fetchMetrics, fetchRetentionPolicy, user?.role]);

  useEffect(() => {
    if (activeTab === 'logs') {
      fetchLogs();
    }
  }, [token, filter, page, categoryFilter, severityFilter, searchTerm, activeTab]);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      });
      if (filter) params.append('action', filter);
      if (categoryFilter) params.append('category', categoryFilter);
      if (severityFilter) params.append('severity', severityFilter);
      if (searchTerm) params.append('search', searchTerm);

      const response = await fetch(`http://localhost:3001/api/enhanced-audit-logs?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        setLogs(data.logs);
        setTotal(data.total);
      }
    } catch (error) {
      console.error('Failed to fetch audit logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (format: 'json' | 'csv') => {
    setExporting(true);
    try {
      const response = await fetch('http://localhost:3001/api/enhanced-audit-logs/export', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ format }),
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-logs.${format}`;
        a.click();
        window.URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error('Export failed:', error);
    } finally {
      setExporting(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString();
  };

  const getActionBadge = (action: string) => {
    const info = actionLabels[action] || { label: action, color: 'bg-gray-100 text-gray-800' };
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${info.color}`}>
        {info.label}
      </span>
    );
  };

  const getSeverityBadge = (severity: string) => {
    const colors: Record<string, string> = {
      info: 'bg-blue-100 text-blue-800',
      warning: 'bg-yellow-100 text-yellow-800',
      error: 'bg-red-100 text-red-800',
      critical: 'bg-purple-100 text-purple-800',
    };
    return (
      <span className={`px-2 py-0.5 text-xs font-medium rounded ${colors[severity] || 'bg-gray-100 text-gray-800'}`}>
        {severity}
      </span>
    );
  };

  const getCategoryBadge = (category: string) => {
    return (
      <span className="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 text-gray-700">
        {category.replace('_', ' ')}
      </span>
    );
  };

  // Check if user can view audit logs
  const canViewAuditLogs = user?.role === 'org_admin' || user?.role === 'audit_manager';

  if (!canViewAuditLogs) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-gray-600">You don't have permission to view audit logs.</p>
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
                <Link to="/settings/audit-logs" className="text-sm font-medium text-gray-900">Settings</Link>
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
              <Link
                to="/settings/profile"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Profile
              </Link>
              <Link
                to="/settings/organization"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Organization
              </Link>
              <Link
                to="/settings/billing"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Billing
              </Link>
              <Link
                to="/settings/users"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Users
              </Link>
              <Link
                to="/settings/integrations"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Integrations
              </Link>
              <Link
                to="/settings/audit-logs"
                className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg"
              >
                Audit Logs
              </Link>
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900">Audit Logs</h2>
              <p className="mt-1 text-sm text-gray-600">
                View authentication and security events for your organization.
              </p>
            </div>

            {/* Tab Navigation */}
            <div className="mb-6 border-b border-gray-200">
              <nav className="-mb-px flex space-x-8">
                <button
                  onClick={() => setActiveTab('dashboard')}
                  className={`py-2 px-1 border-b-2 font-medium text-sm ${
                    activeTab === 'dashboard'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setActiveTab('logs')}
                  className={`py-2 px-1 border-b-2 font-medium text-sm ${
                    activeTab === 'logs'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  Log Explorer
                </button>
                {user?.role === 'org_admin' && (
                  <button
                    onClick={() => setActiveTab('settings')}
                    className={`py-2 px-1 border-b-2 font-medium text-sm ${
                      activeTab === 'settings'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    Retention & Export
                  </button>
                )}
              </nav>
            </div>

            {/* Dashboard Tab */}
            {activeTab === 'dashboard' && (
              <div className="space-y-6">
                {/* Metrics Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <div className="text-sm text-gray-500">Total Events</div>
                    <div className="text-3xl font-bold text-gray-900">{metrics?.totalLogs || 0}</div>
                  </div>
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <div className="text-sm text-gray-500">Security Alerts</div>
                    <div className="text-3xl font-bold text-red-600">{metrics?.securityAlerts || 0}</div>
                  </div>
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <div className="text-sm text-gray-500">Failed Operations</div>
                    <div className="text-3xl font-bold text-yellow-600">{metrics?.failedOperations || 0}</div>
                  </div>
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <div className="text-sm text-gray-500">Success Rate</div>
                    <div className="text-3xl font-bold text-green-600">
                      {metrics?.logsByOutcome
                        ? Math.round((metrics.logsByOutcome.success || 0) / metrics.totalLogs * 100) || 0
                        : 0}%
                    </div>
                  </div>
                </div>

                {/* Charts Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Activity Trend */}
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Activity Trend</h3>
                    {metrics?.trendsOverTime && metrics.trendsOverTime.length > 0 ? (
                      <ResponsiveContainer width="100%" height={200}>
                        <AreaChart data={metrics.trendsOverTime}>
                          <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                          <YAxis tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Area type="monotone" dataKey="count" stroke="#3b82f6" fill="#93c5fd" />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-48 flex items-center justify-center text-gray-500">
                        No trend data available
                      </div>
                    )}
                  </div>

                  {/* Events by Category */}
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Events by Category</h3>
                    {metrics?.logsByCategory && Object.keys(metrics.logsByCategory).length > 0 ? (
                      <div className="flex">
                        <ResponsiveContainer width="50%" height={200}>
                          <PieChart>
                            <Pie
                              data={Object.entries(metrics.logsByCategory).map(([name, value]) => ({ name, value }))}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              outerRadius={70}
                            >
                              {Object.keys(metrics.logsByCategory).map((_, index) => (
                                <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="w-1/2 pl-4 flex flex-col justify-center">
                          {Object.entries(metrics.logsByCategory).slice(0, 5).map(([name, count], index) => (
                            <div key={name} className="flex items-center text-sm mb-1">
                              <div
                                className="w-3 h-3 rounded mr-2"
                                style={{ backgroundColor: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }}
                              />
                              <span className="text-gray-700 capitalize">{name.replace('_', ' ')}</span>
                              <span className="ml-auto text-gray-500">{count}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="h-48 flex items-center justify-center text-gray-500">
                        No category data available
                      </div>
                    )}
                  </div>
                </div>

                {/* Severity Distribution & Top Actions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Severity Distribution */}
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Severity Distribution</h3>
                    <div className="space-y-3">
                      {metrics?.logsBySeverity && Object.entries(metrics.logsBySeverity).map(([severity, count]) => (
                        <div key={severity} className="flex items-center">
                          <div className="w-20">{getSeverityBadge(severity)}</div>
                          <div className="flex-1 mx-3">
                            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${(count / metrics.totalLogs * 100) || 0}%`,
                                  backgroundColor: SEVERITY_COLORS[severity] || '#6b7280'
                                }}
                              />
                            </div>
                          </div>
                          <div className="w-16 text-right text-sm text-gray-600">{count}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Top Actions */}
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Top Actions</h3>
                    <div className="space-y-2">
                      {metrics?.topActions?.slice(0, 5).map((item, index) => (
                        <div key={item.action} className="flex items-center">
                          <span className="text-gray-400 w-6">{index + 1}.</span>
                          <span className="flex-1 text-sm text-gray-700">{getActionBadge(item.action)}</span>
                          <span className="text-sm text-gray-500">{item.count}</span>
                        </div>
                      ))}
                      {(!metrics?.topActions || metrics.topActions.length === 0) && (
                        <div className="text-center text-gray-500 py-4">No actions recorded</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Top Users */}
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Most Active Users</h3>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                    {metrics?.topUsers?.slice(0, 5).map((item) => (
                      <div key={item.userId} className="text-center">
                        <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-2">
                          <span className="text-primary font-semibold">
                            {item.userName?.split(' ').map(n => n[0]).join('') || '?'}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-gray-900 truncate">{item.userName || 'Unknown'}</div>
                        <div className="text-xs text-gray-500">{item.count} events</div>
                      </div>
                    ))}
                    {(!metrics?.topUsers || metrics.topUsers.length === 0) && (
                      <div className="col-span-5 text-center text-gray-500 py-4">No user activity recorded</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Logs Explorer Tab */}
            {activeTab === 'logs' && (
              <>
                {/* Filters */}
                <div className="mb-6 flex flex-wrap items-center gap-4">
                  <input
                    type="text"
                    placeholder="Search logs..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm w-64"
                  />
                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                  >
                    <option value="">All Events</option>
                    <optgroup label="Authentication">
                      <option value="login_success">Login Success</option>
                      <option value="login_failed">Login Failed</option>
                      <option value="logout">Logout</option>
                      <option value="password_change">Password Change</option>
                    </optgroup>
                    <optgroup label="Account">
                      <option value="invitation_accepted">Invitation Accepted</option>
                      <option value="account_deletion">Account Deleted</option>
                      <option value="data_export">Data Export</option>
                    </optgroup>
                    <optgroup label="AI Systems">
                      <option value="ai_system_created">AI System Created</option>
                      <option value="ai_system_updated">AI System Updated</option>
                      <option value="ai_system_deleted">AI System Deleted</option>
                    </optgroup>
                  </select>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                  >
                    <option value="">All Categories</option>
                    <option value="authentication">Authentication</option>
                    <option value="authorization">Authorization</option>
                    <option value="data_access">Data Access</option>
                    <option value="data_modification">Data Modification</option>
                    <option value="configuration">Configuration</option>
                    <option value="security">Security</option>
                    <option value="compliance">Compliance</option>
                  </select>
                  <select
                    value={severityFilter}
                    onChange={(e) => setSeverityFilter(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                  >
                    <option value="">All Severities</option>
                    <option value="info">Info</option>
                    <option value="warning">Warning</option>
                    <option value="error">Error</option>
                    <option value="critical">Critical</option>
                  </select>
                  <div className="ml-auto flex items-center gap-2">
                    <span className="text-sm text-gray-500">
                      {total} events
                    </span>
                    <button
                      onClick={() => handleExport('json')}
                      disabled={exporting}
                      className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                    >
                      Export JSON
                    </button>
                    <button
                      onClick={() => handleExport('csv')}
                      disabled={exporting}
                      className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                    >
                      Export CSV
                    </button>
                  </div>
                </div>

                {/* Logs Table */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                  {loading ? (
                    <div className="p-8 text-center text-gray-500">Loading...</div>
                  ) : logs.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">
                      No audit logs found. Authentication events will appear here.
                    </div>
                  ) : (
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Timestamp
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Severity
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Category
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Event
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            User
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            IP Address
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Outcome
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {logs.map((log) => (
                          <tr key={log.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                              {formatDate(log.createdAt)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {getSeverityBadge(log.severity)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {getCategoryBadge(log.category)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {getActionBadge(log.action)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm">
                                {log.user ? (
                                  <>
                                    <div className="font-medium text-gray-900">{log.user.fullName}</div>
                                    <div className="text-gray-500 text-xs">{log.user.email}</div>
                                  </>
                                ) : (
                                  <span className="text-gray-400">
                                    {(log.details as any)?.email || 'System'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                              {log.ipAddress || '-'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                                log.outcome === 'success' ? 'bg-green-100 text-green-800' :
                                log.outcome === 'failure' ? 'bg-red-100 text-red-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {log.outcome}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Pagination */}
                {total > pageSize && (
                  <div className="mt-4 flex items-center justify-between">
                    <div className="text-sm text-gray-500">
                      Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total} entries
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="px-3 py-1 text-sm border rounded hover:bg-gray-50 disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        onClick={() => setPage(p => p + 1)}
                        disabled={page * pageSize >= total}
                        className="px-3 py-1 text-sm border rounded hover:bg-gray-50 disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Settings Tab */}
            {activeTab === 'settings' && user?.role === 'org_admin' && (
              <div className="space-y-6">
                {/* Retention Policy Settings */}
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Retention Policy</h3>
                  <p className="text-sm text-gray-600 mb-6">
                    Configure how long audit logs are retained before automatic deletion.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Default Retention (days)
                      </label>
                      <input
                        type="number"
                        value={retentionPolicy?.defaultRetention || 365}
                        readOnly
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700"
                      />
                      <p className="mt-1 text-xs text-gray-500">Standard events retention period</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Authentication Retention (days)
                      </label>
                      <input
                        type="number"
                        value={retentionPolicy?.authRetention || 730}
                        readOnly
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700"
                      />
                      <p className="mt-1 text-xs text-gray-500">Login/logout events retention</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Security Events Retention (days)
                      </label>
                      <input
                        type="number"
                        value={retentionPolicy?.securityRetention || 2555}
                        readOnly
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700"
                      />
                      <p className="mt-1 text-xs text-gray-500">Security alerts and incidents (7 years)</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Compliance Retention (days)
                      </label>
                      <input
                        type="number"
                        value={retentionPolicy?.complianceRetention || 2555}
                        readOnly
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700"
                      />
                      <p className="mt-1 text-xs text-gray-500">Compliance-related events (7 years)</p>
                    </div>
                  </div>
                </div>

                {/* SIEM Export Settings */}
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">SIEM Integration</h3>
                  <p className="text-sm text-gray-600 mb-6">
                    Configure automatic export to your Security Information and Event Management system.
                  </p>
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        id="autoExport"
                        checked={retentionPolicy?.autoExportEnabled || false}
                        readOnly
                        className="h-4 w-4 text-primary border-gray-300 rounded"
                      />
                      <label htmlFor="autoExport" className="text-sm text-gray-700">
                        Enable automatic SIEM export
                      </label>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        SIEM Endpoint URL
                      </label>
                      <input
                        type="text"
                        value={retentionPolicy?.siemEndpoint || ''}
                        readOnly
                        placeholder="https://siem.example.com/api/logs"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Export Format
                      </label>
                      <select
                        value={retentionPolicy?.siemFormat || 'json'}
                        disabled
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700"
                      >
                        <option value="json">JSON</option>
                        <option value="cef">CEF (Common Event Format)</option>
                        <option value="syslog">Syslog</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Integrity Verification */}
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Log Integrity</h3>
                  <p className="text-sm text-gray-600 mb-4">
                    Audit logs are protected with cryptographic hash chains to ensure tamper-evidence.
                    Each log entry is linked to the previous one using SHA-256 hashing.
                  </p>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center text-green-600">
                      <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                      </svg>
                      <span className="text-sm font-medium">Hash chain integrity protected</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default AuditLogs;
