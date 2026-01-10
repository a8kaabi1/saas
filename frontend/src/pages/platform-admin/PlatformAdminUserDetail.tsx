import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface UserDetail {
  id: string;
  email: string;
  fullName: string;
  role: string;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    subscription?: {
      status: string;
      package?: { name: string };
    } | null;
  };
}

interface UserStats {
  auditsCreated: number;
  auditsCompleted: number;
  aiRequestsCount: number;
  aiCreditsUsed: number;
}

interface ActivityLog {
  id: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

interface UserData {
  user: UserDetail;
  stats: UserStats;
  permissions: string[];
  recentActivity: ActivityLog[];
  loginHistory: ActivityLog[];
}

const tabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'activity', label: 'Activity Log' },
  { id: 'sessions', label: 'Login History' },
  { id: 'permissions', label: 'Permissions' },
] as const;

type TabId = typeof tabs[number]['id'];

export function PlatformAdminUserDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { token } = usePlatformAdmin();
  const [data, setData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [showResetModal, setShowResetModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    const fetchUser = async () => {
      if (!id || !token) return;

      setLoading(true);
      try {
        const response = await fetch(`${API_URL}/api/platform-admin/users/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const userData = await response.json();
          setData(userData);
        } else if (response.status === 404) {
          navigate('/platform-admin/users');
        }
      } catch (error) {
        console.error('Failed to fetch user:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
  }, [id, token, navigate]);

  const handleResetPassword = async () => {
    if (!data || !newPassword) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users/${data.user.id}/reset-password`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ newPassword }),
      });
      if (response.ok) {
        setShowResetModal(false);
        setNewPassword('');
        alert('Password reset successfully');
      }
    } catch (error) {
      console.error('Password reset failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!data) return;
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/users/${data.user.id}/toggle-status`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        // Refresh user data
        const refreshResponse = await fetch(`${API_URL}/api/platform-admin/users/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (refreshResponse.ok) {
          const userData = await refreshResponse.json();
          setData(userData);
        }
      }
    } catch (error) {
      console.error('Toggle status failed:', error);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'Never';
    return new Date(dateString).toLocaleString();
  };

  const formatRelativeTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return 'Just now';
  };

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      org_admin: 'bg-purple-900/50 text-purple-400 border-purple-700',
      audit_manager: 'bg-blue-900/50 text-blue-400 border-blue-700',
      contributor: 'bg-green-900/50 text-green-400 border-green-700',
      risk_vendor_manager: 'bg-orange-900/50 text-orange-400 border-orange-700',
      viewer: 'bg-gray-900/50 text-gray-400 border-gray-700',
    };
    return colors[role] || 'bg-gray-900/50 text-gray-400 border-gray-700';
  };

  const getActionIcon = (action: string) => {
    if (action.includes('create') || action.includes('add')) {
      return (
        <div className="p-2 bg-green-900/30 rounded-lg">
          <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
        </div>
      );
    }
    if (action.includes('update') || action.includes('edit')) {
      return (
        <div className="p-2 bg-blue-900/30 rounded-lg">
          <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
        </div>
      );
    }
    if (action.includes('delete') || action.includes('remove')) {
      return (
        <div className="p-2 bg-red-900/30 rounded-lg">
          <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </div>
      );
    }
    if (action.includes('login')) {
      return (
        <div className="p-2 bg-indigo-900/30 rounded-lg">
          <svg className="w-4 h-4 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
          </svg>
        </div>
      );
    }
    return (
      <div className="p-2 bg-gray-900/30 rounded-lg">
        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
    );
  };

  if (loading) {
    return (
      <PlatformAdminLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
        </div>
      </PlatformAdminLayout>
    );
  }

  if (!data) {
    return (
      <PlatformAdminLayout>
        <div className="text-center py-12">
          <h2 className="text-xl text-white mb-2">User not found</h2>
          <button
            onClick={() => navigate('/platform-admin/users')}
            className="text-indigo-400 hover:text-indigo-300"
          >
            Back to Users
          </button>
        </div>
      </PlatformAdminLayout>
    );
  }

  const { user, stats, permissions, recentActivity, loginHistory } = data;

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/platform-admin/users')}
              className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </button>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-white text-2xl font-bold">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">{user.fullName}</h1>
                <p className="text-gray-400">{user.email}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${getRoleBadgeColor(user.role)}`}>
                    {user.role.replace('_', ' ')}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    user.emailVerified ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'
                  }`}>
                    {user.emailVerified ? 'Active' : 'Disabled'}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowResetModal(true)}
              className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
              Reset Password
            </button>
            <button
              onClick={handleToggleStatus}
              className={`px-4 py-2 rounded-lg flex items-center gap-2 ${
                user.emailVerified
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-green-600 hover:bg-green-700 text-white'
              }`}
            >
              {user.emailVerified ? (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                  </svg>
                  Disable Account
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Enable Account
                </>
              )}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-700">
          <div className="flex space-x-6">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-indigo-500 text-indigo-400'
                    : 'border-transparent text-gray-400 hover:text-gray-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* User Info */}
            <div className="lg:col-span-2 space-y-6">
              {/* Stats Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-gray-800 rounded-xl p-4">
                  <p className="text-gray-400 text-sm">Audits Created</p>
                  <p className="text-2xl font-bold text-white mt-1">{stats.auditsCreated}</p>
                </div>
                <div className="bg-gray-800 rounded-xl p-4">
                  <p className="text-gray-400 text-sm">Audits Completed</p>
                  <p className="text-2xl font-bold text-green-400 mt-1">{stats.auditsCompleted}</p>
                </div>
                <div className="bg-gray-800 rounded-xl p-4">
                  <p className="text-gray-400 text-sm">AI Requests</p>
                  <p className="text-2xl font-bold text-indigo-400 mt-1">{stats.aiRequestsCount}</p>
                </div>
                <div className="bg-gray-800 rounded-xl p-4">
                  <p className="text-gray-400 text-sm">AI Credits Used</p>
                  <p className="text-2xl font-bold text-purple-400 mt-1">{stats.aiCreditsUsed}</p>
                </div>
              </div>

              {/* Details Card */}
              <div className="bg-gray-800 rounded-xl p-6">
                <h3 className="text-lg font-semibold text-white mb-4">User Details</h3>
                <div className="space-y-4">
                  <div className="flex justify-between py-2 border-b border-gray-700">
                    <span className="text-gray-400">Email</span>
                    <span className="text-white">{user.email}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-gray-700">
                    <span className="text-gray-400">Full Name</span>
                    <span className="text-white">{user.fullName}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-gray-700">
                    <span className="text-gray-400">Role</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${getRoleBadgeColor(user.role)}`}>
                      {user.role.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-gray-700">
                    <span className="text-gray-400">Status</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      user.emailVerified ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'
                    }`}>
                      {user.emailVerified ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-gray-700">
                    <span className="text-gray-400">Last Login</span>
                    <span className="text-white">{formatDate(user.lastLoginAt)}</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-gray-400">Account Created</span>
                    <span className="text-white">{formatDate(user.createdAt)}</span>
                  </div>
                </div>
              </div>

              {/* Recent Activity Preview */}
              <div className="bg-gray-800 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-white">Recent Activity</h3>
                  <button
                    onClick={() => setActiveTab('activity')}
                    className="text-indigo-400 hover:text-indigo-300 text-sm"
                  >
                    View All
                  </button>
                </div>
                <div className="space-y-3">
                  {recentActivity.slice(0, 5).map((activity) => (
                    <div key={activity.id} className="flex items-center gap-3 p-3 bg-gray-700/30 rounded-lg">
                      {getActionIcon(activity.action)}
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm truncate">
                          {activity.action.replace(/_/g, ' ')}
                          {activity.resourceType && (
                            <span className="text-gray-400"> on {activity.resourceType}</span>
                          )}
                        </p>
                        <p className="text-gray-500 text-xs">{formatRelativeTime(activity.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                  {recentActivity.length === 0 && (
                    <p className="text-gray-500 text-center py-4">No recent activity</p>
                  )}
                </div>
              </div>
            </div>

            {/* Sidebar */}
            <div className="space-y-6">
              {/* Organization Card */}
              <div className="bg-gray-800 rounded-xl p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Organization</h3>
                <div className="space-y-3">
                  <div>
                    <p className="text-gray-400 text-sm">Name</p>
                    <a
                      href={`/platform-admin/organizations/${user.organization.id}`}
                      className="text-indigo-400 hover:text-indigo-300 font-medium"
                    >
                      {user.organization.name}
                    </a>
                  </div>
                  <div>
                    <p className="text-gray-400 text-sm">Slug</p>
                    <p className="text-white">{user.organization.slug}</p>
                  </div>
                  {user.organization.subscription && (
                    <>
                      <div>
                        <p className="text-gray-400 text-sm">Subscription</p>
                        <p className="text-white">{user.organization.subscription.package?.name || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-400 text-sm">Status</p>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          user.organization.subscription.status === 'active'
                            ? 'bg-green-900/50 text-green-400'
                            : 'bg-yellow-900/50 text-yellow-400'
                        }`}>
                          {user.organization.subscription.status}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Permissions Card */}
              <div className="bg-gray-800 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-white">Permissions</h3>
                  <button
                    onClick={() => setActiveTab('permissions')}
                    className="text-indigo-400 hover:text-indigo-300 text-sm"
                  >
                    View All
                  </button>
                </div>
                <div className="space-y-2">
                  {permissions.slice(0, 5).map((permission, index) => (
                    <div key={index} className="flex items-center gap-2 text-sm">
                      <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span className="text-gray-300">{permission}</span>
                    </div>
                  ))}
                  {permissions.length > 5 && (
                    <p className="text-gray-500 text-sm mt-2">+{permissions.length - 5} more</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'activity' && (
          <div className="bg-gray-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Activity Log</h3>
            <div className="space-y-3">
              {recentActivity.map((activity) => (
                <div key={activity.id} className="flex items-start gap-4 p-4 bg-gray-700/30 rounded-lg">
                  {getActionIcon(activity.action)}
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-medium">
                      {activity.action.replace(/_/g, ' ')}
                    </p>
                    {activity.resourceType && (
                      <p className="text-gray-400 text-sm">
                        Resource: {activity.resourceType}
                        {activity.resourceId && ` (${activity.resourceId.slice(0, 8)}...)`}
                      </p>
                    )}
                    <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                      <span>{formatDate(activity.createdAt)}</span>
                      {activity.ipAddress && <span>IP: {activity.ipAddress}</span>}
                    </div>
                  </div>
                </div>
              ))}
              {recentActivity.length === 0 && (
                <p className="text-gray-500 text-center py-8">No activity recorded</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'sessions' && (
          <div className="bg-gray-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Login History</h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-gray-400 text-sm">
                    <th className="pb-3 font-medium">Date & Time</th>
                    <th className="pb-3 font-medium">IP Address</th>
                    <th className="pb-3 font-medium">User Agent</th>
                    <th className="pb-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loginHistory.map((login) => (
                    <tr key={login.id} className="border-t border-gray-700">
                      <td className="py-3 text-white">{formatDate(login.createdAt)}</td>
                      <td className="py-3 text-gray-400">{login.ipAddress || 'Unknown'}</td>
                      <td className="py-3 text-gray-400 max-w-xs truncate" title={login.userAgent || ''}>
                        {login.userAgent || 'Unknown'}
                      </td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 bg-green-900/50 text-green-400 rounded-full text-xs">
                          Success
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {loginHistory.length === 0 && (
                <p className="text-gray-500 text-center py-8">No login history recorded</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'permissions' && (
          <div className="bg-gray-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold text-white">User Permissions</h3>
                <p className="text-gray-400 text-sm mt-1">
                  Based on role: <span className="text-indigo-400">{user.role.replace('_', ' ')}</span>
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {permissions.map((permission, index) => (
                <div key={index} className="flex items-center gap-3 p-4 bg-gray-700/30 rounded-lg">
                  <div className="p-2 bg-green-900/30 rounded-lg">
                    <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <span className="text-white">{permission}</span>
                </div>
              ))}
            </div>
            {permissions.length === 0 && (
              <p className="text-gray-500 text-center py-8">No permissions defined for this role</p>
            )}
          </div>
        )}

        {/* Reset Password Modal */}
        {showResetModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Reset Password</h3>
              <p className="text-gray-400 mb-4">
                Reset password for <span className="text-white">{user.email}</span>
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
                  onClick={() => { setShowResetModal(false); setNewPassword(''); }}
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
      </div>
    </PlatformAdminLayout>
  );
}
