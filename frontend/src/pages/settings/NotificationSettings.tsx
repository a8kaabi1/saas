import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../utils/api';

interface NotificationPreferences {
  emailNotifications: boolean;
  auditComplete: boolean;
  riskAlerts: boolean;
  policyUpdates: boolean;
  trialExpiring: boolean;
  weeklyDigest: boolean;
}

export function NotificationSettings() {
  const { user, token } = useAuth();
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    emailNotifications: true,
    auditComplete: true,
    riskAlerts: true,
    policyUpdates: true,
    trialExpiring: true,
    weeklyDigest: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPreferences();
  }, [token]);

  const fetchPreferences = async () => {
    try {
      setLoading(true);
      const response = await fetch('http://localhost:3001/api/notifications/preferences', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (response.ok) {
        const data = await response.json();
        setPreferences(data.preferences);
      }
    } catch (err) {
      console.error('Failed to fetch preferences:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = (key: keyof NotificationPreferences) => {
    setPreferences(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(`${API_URL}/api/notifications/preferences`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(preferences),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to save preferences');
      }

      setSuccess('Notification preferences saved successfully!');
      // Update local preferences with server response
      if (data.preferences) {
        setPreferences(prev => ({ ...prev, ...data.preferences }));
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const preferenceItems = [
    {
      key: 'emailNotifications' as const,
      label: 'Email Notifications',
      description: 'Receive notifications via email',
      isParent: true,
    },
    {
      key: 'auditComplete' as const,
      label: 'Audit Completion',
      description: 'Get notified when an audit is completed',
    },
    {
      key: 'riskAlerts' as const,
      label: 'Risk Alerts',
      description: 'Receive alerts for new or critical risks',
    },
    {
      key: 'policyUpdates' as const,
      label: 'Policy Updates',
      description: 'Get notified when policies are updated or need review',
    },
    {
      key: 'trialExpiring' as const,
      label: 'Trial Expiration Reminders',
      description: 'Receive reminders before your trial expires',
    },
    {
      key: 'weeklyDigest' as const,
      label: 'Weekly Digest',
      description: 'Receive a weekly summary of activity',
    },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading preferences...</p>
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
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
                <Link to="/reports" className="text-sm font-medium text-gray-600 hover:text-gray-900">Reports</Link>
              </nav>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.fullName}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Breadcrumb */}
        <nav className="mb-6">
          <ol className="flex items-center space-x-2 text-sm">
            <li>
              <Link to="/settings/profile" className="text-gray-500 hover:text-gray-700">Settings</Link>
            </li>
            <li className="text-gray-400">/</li>
            <li className="text-gray-900 font-medium">Notification Preferences</li>
          </ol>
        </nav>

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

        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Notification Preferences</h2>
            <p className="text-sm text-gray-600 mt-1">Configure how and when you receive notifications</p>
          </div>

          <div className="p-6 space-y-6">
            {preferenceItems.map((item) => (
              <div
                key={item.key}
                className={`flex items-center justify-between ${item.isParent ? 'pb-4 border-b border-gray-200' : ''}`}
              >
                <div className={item.isParent ? '' : 'pl-4'}>
                  <label
                    htmlFor={item.key}
                    className={`block font-medium ${item.isParent ? 'text-gray-900' : 'text-gray-700'}`}
                  >
                    {item.label}
                  </label>
                  <p className="text-sm text-gray-500">{item.description}</p>
                </div>
                <button
                  id={item.key}
                  type="button"
                  role="switch"
                  aria-checked={preferences[item.key]}
                  onClick={() => handleToggle(item.key)}
                  disabled={!item.isParent && !preferences.emailNotifications}
                  className={`
                    relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent
                    transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2
                    ${preferences[item.key] ? 'bg-primary' : 'bg-gray-200'}
                    ${!item.isParent && !preferences.emailNotifications ? 'opacity-50 cursor-not-allowed' : ''}
                  `}
                >
                  <span className="sr-only">Toggle {item.label}</span>
                  <span
                    className={`
                      pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0
                      transition duration-200 ease-in-out
                      ${preferences[item.key] ? 'translate-x-5' : 'translate-x-0'}
                    `}
                  />
                </button>
              </div>
            ))}
          </div>

          <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
            <Link
              to="/settings/profile"
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </Link>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default NotificationSettings;
