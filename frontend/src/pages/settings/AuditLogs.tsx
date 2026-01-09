import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

interface AuditLog {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: Record<string, any>;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: {
    id: string;
    email: string;
    fullName: string;
  } | null;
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

export function AuditLogs() {
  const { user, logout, token } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<string>('');

  useEffect(() => {
    fetchLogs();
  }, [token, filter]);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ limit: '100' });
      if (filter) {
        params.append('action', filter);
      }

      const response = await fetch(`http://localhost:3001/api/audit-logs?${params}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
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

            {/* Filters */}
            <div className="mb-6 flex items-center gap-4">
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
              <span className="text-sm text-gray-500">
                Showing {logs.length} of {total} events
              </span>
              <button
                onClick={fetchLogs}
                className="ml-auto px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Refresh
              </button>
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
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Timestamp
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Event
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        User
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        IP Address
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(log.createdAt)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {getActionBadge(log.action)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm">
                            {log.user ? (
                              <>
                                <div className="font-medium text-gray-900">{log.user.fullName}</div>
                                <div className="text-gray-500">{log.user.email}</div>
                              </>
                            ) : (
                              <span className="text-gray-400">
                                {(log.details as any)?.email || 'Unknown'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {log.ipAddress || '-'}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500">
                          {(log.details as any)?.reason && (
                            <span className="text-red-600">{(log.details as any).reason}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default AuditLogs;
