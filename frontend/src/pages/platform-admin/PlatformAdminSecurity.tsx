import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface SecurityOverview {
  totp: {
    enabled: boolean;
    verifiedAt: string | null;
  };
  ipWhitelist: {
    enabled: boolean;
    count: number;
  };
  sessions: {
    active: number;
  };
  lastLogin: string | null;
  currentIp: string;
}

interface TotpSetup {
  secret: string;
  qrCode: string;
  backupCodes?: string[];
}

interface Session {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  lastActiveAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export default function PlatformAdminSecurity() {
  const navigate = useNavigate();
  const { token } = usePlatformAdmin();
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 2FA State
  const [totpSetup, setTotpSetup] = useState<TotpSetup | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpError, setTotpError] = useState<string | null>(null);
  const [totpLoading, setTotpLoading] = useState(false);
  const [showDisable2FA, setShowDisable2FA] = useState(false);
  const [disable2FACode, setDisable2FACode] = useState('');

  // IP Whitelist State
  const [ipWhitelist, setIpWhitelist] = useState<string[]>([]);
  const [newIp, setNewIp] = useState('');
  const [ipError, setIpError] = useState<string | null>(null);
  const [ipLoading, setIpLoading] = useState(false);

  // Sessions State
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [showSessions, setShowSessions] = useState(false);

  const getAuthHeaders = () => {
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  };

  const fetchOverview = async () => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/security/overview`, {
        headers: getAuthHeaders(),
      });
      if (!response.ok) {
        if (response.status === 401) {
          navigate('/platform-admin/login');
          return;
        }
        throw new Error('Failed to fetch security overview');
      }
      const data = await response.json();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const fetchIpWhitelist = async () => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/security/ip-whitelist`, {
        headers: getAuthHeaders(),
      });
      if (response.ok) {
        const data = await response.json();
        setIpWhitelist(data.ipWhitelist);
      }
    } catch (err) {
      console.error('Failed to fetch IP whitelist:', err);
    }
  };

  const fetchSessions = async () => {
    setSessionsLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/security/sessions`, {
        headers: getAuthHeaders(),
      });
      if (response.ok) {
        const data = await response.json();
        setSessions(data.sessions);
      }
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchOverview();
      fetchIpWhitelist();
    }
  }, [token]);

  // 2FA Functions
  const enable2FA = async () => {
    setTotpLoading(true);
    setTotpError(null);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/security/totp/enable`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to enable 2FA');
      }
      const data = await response.json();
      setTotpSetup(data);
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : 'Failed to enable 2FA');
    } finally {
      setTotpLoading(false);
    }
  };

  const verify2FA = async () => {
    if (!totpCode || totpCode.length !== 6) {
      setTotpError('Please enter a 6-digit code');
      return;
    }
    setTotpLoading(true);
    setTotpError(null);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/security/totp/verify`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ code: totpCode }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Invalid code');
      }
      setTotpSetup(null);
      setTotpCode('');
      fetchOverview();
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : 'Failed to verify 2FA');
    } finally {
      setTotpLoading(false);
    }
  };

  const disable2FA = async () => {
    if (!disable2FACode || disable2FACode.length !== 6) {
      setTotpError('Please enter a 6-digit code');
      return;
    }
    setTotpLoading(true);
    setTotpError(null);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/security/totp/disable`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ code: disable2FACode }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Invalid code');
      }
      setShowDisable2FA(false);
      setDisable2FACode('');
      fetchOverview();
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : 'Failed to disable 2FA');
    } finally {
      setTotpLoading(false);
    }
  };

  // IP Whitelist Functions
  const addIpToWhitelist = async () => {
    if (!newIp.trim()) {
      setIpError('Please enter an IP address or CIDR');
      return;
    }
    setIpLoading(true);
    setIpError(null);
    try {
      const updatedList = [...ipWhitelist, newIp.trim()];
      const response = await fetch(`${API_URL}/api/platform-admin/security/ip-whitelist`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ ipWhitelist: updatedList }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update IP whitelist');
      }
      const data = await response.json();
      setIpWhitelist(data.ipWhitelist);
      setNewIp('');
      fetchOverview();
    } catch (err) {
      setIpError(err instanceof Error ? err.message : 'Failed to add IP');
    } finally {
      setIpLoading(false);
    }
  };

  const removeIpFromWhitelist = async (ip: string) => {
    setIpLoading(true);
    setIpError(null);
    try {
      const updatedList = ipWhitelist.filter(i => i !== ip);
      const response = await fetch(`${API_URL}/api/platform-admin/security/ip-whitelist`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ ipWhitelist: updatedList }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update IP whitelist');
      }
      const data = await response.json();
      setIpWhitelist(data.ipWhitelist);
      fetchOverview();
    } catch (err) {
      setIpError(err instanceof Error ? err.message : 'Failed to remove IP');
    } finally {
      setIpLoading(false);
    }
  };

  // Session Functions
  const revokeSession = async (sessionId: string) => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/security/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!response.ok) {
        throw new Error('Failed to revoke session');
      }
      fetchSessions();
      fetchOverview();
    } catch (err) {
      console.error('Failed to revoke session:', err);
    }
  };

  const revokeAllSessions = async () => {
    if (!confirm('Are you sure you want to revoke all other sessions? You will remain logged in.')) {
      return;
    }
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/security/sessions`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!response.ok) {
        throw new Error('Failed to revoke sessions');
      }
      fetchSessions();
      fetchOverview();
    } catch (err) {
      console.error('Failed to revoke sessions:', err);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'Never';
    return new Date(dateString).toLocaleString();
  };

  const parseUserAgent = (ua: string | null) => {
    if (!ua) return 'Unknown device';
    if (ua.includes('Chrome')) return 'Chrome';
    if (ua.includes('Firefox')) return 'Firefox';
    if (ua.includes('Safari')) return 'Safari';
    if (ua.includes('Edge')) return 'Edge';
    return 'Unknown browser';
  };

  if (loading) {
    return (
      <PlatformAdminLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        </div>
      </PlatformAdminLayout>
    );
  }

  if (error) {
    return (
      <PlatformAdminLayout>
        <div className="bg-red-900/50 border border-red-700 rounded-lg p-4 text-red-300">
          {error}
        </div>
      </PlatformAdminLayout>
    );
  }

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Security Settings</h1>
            <p className="text-gray-400 mt-1">Manage your account security and access controls</p>
          </div>
        </div>

      {/* Security Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${overview?.totp?.enabled ? 'bg-green-100' : 'bg-yellow-100'}`}>
              <svg className={`w-5 h-5 ${overview?.totp?.enabled ? 'text-green-600' : 'text-yellow-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <div>
              <p className="text-sm text-gray-400">2FA Status</p>
              <p className={`font-semibold ${overview?.totp?.enabled ? 'text-green-600' : 'text-yellow-600'}`}>
                {overview?.totp?.enabled ? 'Enabled' : 'Disabled'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${overview?.ipWhitelist?.enabled ? 'bg-blue-100' : 'bg-gray-100'}`}>
              <svg className={`w-5 h-5 ${overview?.ipWhitelist?.enabled ? 'text-blue-600' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <p className="text-sm text-gray-400">IP Whitelist</p>
              <p className="font-semibold text-white">
                {overview?.ipWhitelist?.count || 0} IPs
              </p>
            </div>
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-purple-100">
              <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <p className="text-sm text-gray-400">Active Sessions</p>
              <p className="font-semibold text-white">{overview?.sessions?.active || 0}</p>
            </div>
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-gray-100">
              <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <p className="text-sm text-gray-400">Last Login</p>
              <p className="font-semibold text-white text-sm">
                {formatDate(overview?.lastLogin || null)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Two-Factor Authentication */}
      <div className="bg-gray-800 rounded-lg border border-gray-700">
        <div className="p-6 border-b border-gray-700">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Two-Factor Authentication (2FA)</h2>
              <p className="text-sm text-gray-400 mt-1">
                Add an extra layer of security to your account using a TOTP authenticator app
              </p>
            </div>
            {overview?.totp?.enabled && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm font-medium">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Active
              </span>
            )}
          </div>
        </div>

        <div className="p-6">
          {totpError && (
            <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-sm">
              {totpError}
            </div>
          )}

          {!overview?.totp?.enabled && !totpSetup && (
            <button
              onClick={enable2FA}
              disabled={totpLoading}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {totpLoading ? (
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              )}
              Enable Two-Factor Authentication
            </button>
          )}

          {totpSetup && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row gap-8">
                <div className="flex-shrink-0">
                  <p className="text-sm font-medium text-gray-300 mb-2">1. Scan this QR code with your authenticator app</p>
                  <div className="bg-white p-4 border border-gray-200 rounded-lg inline-block">
                    <img src={totpSetup.qrCode} alt="TOTP QR Code" className="w-48 h-48" />
                  </div>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-300 mb-2">Or enter this secret manually:</p>
                  <code className="block bg-gray-100 px-4 py-2 rounded-lg font-mono text-sm break-all mb-6">
                    {totpSetup.secret}
                  </code>

                  <div>
                    <p className="text-sm font-medium text-gray-300 mb-2">2. Enter the 6-digit code from your app</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-32 px-4 py-2 border border-gray-600 bg-gray-700 text-white rounded-lg text-center font-mono text-lg tracking-widest"
                        maxLength={6}
                      />
                      <button
                        onClick={verify2FA}
                        disabled={totpLoading || totpCode.length !== 6}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                      >
                        {totpLoading ? 'Verifying...' : 'Verify & Enable'}
                      </button>
                      <button
                        onClick={() => {
                          setTotpSetup(null);
                          setTotpCode('');
                          setTotpError(null);
                        }}
                        className="px-4 py-2 border border-gray-600 bg-gray-700 text-white rounded-lg hover:bg-gray-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {overview?.totp?.enabled && !showDisable2FA && (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">
                  2FA was enabled on {formatDate(overview.totp?.verifiedAt ?? null)}
                </p>
              </div>
              <button
                onClick={() => setShowDisable2FA(true)}
                className="text-red-600 hover:text-red-700 text-sm font-medium"
              >
                Disable 2FA
              </button>
            </div>
          )}

          {showDisable2FA && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-sm text-red-700 mb-3">
                Enter your current 2FA code to disable two-factor authentication. This will make your account less secure.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={disable2FACode}
                  onChange={(e) => setDisable2FACode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-32 px-4 py-2 border border-gray-600 bg-gray-700 text-white rounded-lg text-center font-mono text-lg tracking-widest"
                  maxLength={6}
                />
                <button
                  onClick={disable2FA}
                  disabled={totpLoading || disable2FACode.length !== 6}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  {totpLoading ? 'Disabling...' : 'Confirm Disable'}
                </button>
                <button
                  onClick={() => {
                    setShowDisable2FA(false);
                    setDisable2FACode('');
                    setTotpError(null);
                  }}
                  className="px-4 py-2 border border-gray-600 bg-gray-700 text-white rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* IP Whitelist */}
      <div className="bg-gray-800 rounded-lg border border-gray-700">
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-lg font-semibold text-white">IP Whitelist</h2>
          <p className="text-sm text-gray-400 mt-1">
            Restrict access to specific IP addresses or CIDR ranges. Leave empty to allow all IPs.
          </p>
        </div>

        <div className="p-6 space-y-4">
          {ipError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-sm">
              {ipError}
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={newIp}
              onChange={(e) => setNewIp(e.target.value)}
              placeholder="IP address or CIDR (e.g., 192.168.1.1 or 10.0.0.0/24)"
              className="flex-1 px-4 py-2 border border-gray-600 bg-gray-700 text-white rounded-lg"
            />
            <button
              onClick={addIpToWhitelist}
              disabled={ipLoading || !newIp.trim()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {ipLoading ? 'Adding...' : 'Add IP'}
            </button>
          </div>

          {ipWhitelist.length > 0 ? (
            <div className="border border-gray-200 rounded-lg divide-y divide-gray-200">
              {ipWhitelist.map((ip, index) => (
                <div key={index} className="flex items-center justify-between px-4 py-3">
                  <code className="font-mono text-sm">{ip}</code>
                  <button
                    onClick={() => removeIpFromWhitelist(ip)}
                    disabled={ipLoading}
                    className="text-red-600 hover:text-red-700 text-sm"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-400">
              <svg className="w-12 h-12 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p>No IP restrictions configured</p>
              <p className="text-sm">All IP addresses are currently allowed</p>
            </div>
          )}
        </div>
      </div>

      {/* Active Sessions */}
      <div className="bg-gray-800 rounded-lg border border-gray-700">
        <div className="p-6 border-b border-gray-700">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Active Sessions</h2>
              <p className="text-sm text-gray-400 mt-1">
                View and manage your active login sessions
              </p>
            </div>
            <button
              onClick={() => {
                setShowSessions(!showSessions);
                if (!showSessions) fetchSessions();
              }}
              className="text-blue-600 hover:text-blue-700 text-sm font-medium"
            >
              {showSessions ? 'Hide Sessions' : 'View Sessions'}
            </button>
          </div>
        </div>

        {showSessions && (
          <div className="p-6">
            {sessionsLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              </div>
            ) : sessions.length > 0 ? (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    onClick={revokeAllSessions}
                    className="text-red-600 hover:text-red-700 text-sm font-medium"
                  >
                    Revoke All Other Sessions
                  </button>
                </div>
                <div className="border border-gray-200 rounded-lg divide-y divide-gray-200">
                  {sessions.map((session) => (
                    <div key={session.id} className="flex items-center justify-between px-4 py-3">
                      <div className="flex items-center gap-4">
                        <div className={`p-2 rounded-lg ${session.isCurrent ? 'bg-green-100' : 'bg-gray-100'}`}>
                          <svg className={`w-5 h-5 ${session.isCurrent ? 'text-green-600' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-white">
                              {parseUserAgent(session.userAgent)}
                            </p>
                            {session.isCurrent && (
                              <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                                Current
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-gray-400">
                            {session.ipAddress || 'Unknown IP'} &bull; Last active {formatDate(session.lastActiveAt)}
                          </p>
                        </div>
                      </div>
                      {!session.isCurrent && (
                        <button
                          onClick={() => revokeSession(session.id)}
                          className="text-red-600 hover:text-red-700 text-sm font-medium"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-400">
                <p>No active sessions found</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Security Recommendations */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-blue-900 mb-3">Security Recommendations</h3>
        <ul className="space-y-2">
          {!overview?.totp?.enabled && (
            <li className="flex items-start gap-2 text-blue-800">
              <svg className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>Enable two-factor authentication to protect your account from unauthorized access.</span>
            </li>
          )}
          {!overview?.ipWhitelist?.enabled && (
            <li className="flex items-start gap-2 text-blue-800">
              <svg className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Consider adding IP restrictions if you access the admin panel from known locations.</span>
            </li>
          )}
          <li className="flex items-start gap-2 text-blue-800">
            <svg className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <span>Regularly review your active sessions and revoke any that you don't recognize.</span>
          </li>
        </ul>
      </div>
      </div>
    </PlatformAdminLayout>
  );
}
