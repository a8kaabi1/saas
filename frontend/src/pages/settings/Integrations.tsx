import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PasswordConfirmModal } from '../../components/PasswordConfirmModal';
import { API_URL } from '../../utils/api';

interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  createdBy?: {
    fullName: string;
    email: string;
  };
}

interface Subscription {
  package?: {
    slug: string;
    name: string;
  };
}

interface SlackConfig {
  channelName: string;
  notificationTriggers: string[];
  isActive: boolean;
  hasWebhookUrl: boolean;
}

export function Integrations() {
  const { user, logout, token } = useAuth();
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [apiKeyName, setApiKeyName] = useState('');
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [showSsoModal, setShowSsoModal] = useState(false);
  const [ssoConfig, setSsoConfig] = useState<any>(null);
  const [ssoForm, setSsoForm] = useState({
    provider: 'azure_ad' as string,
    clientId: '',
    tenantId: '',
    clientSecret: '',
    isActive: false,
    jitProvisioningEnabled: false,
    jitDefaultRole: 'viewer',
    scimEnabled: false,
    allowedDomains: '',
    enforceOnlySSO: false,
    samlEntityId: '',
    samlMetadataUrl: '',
  });
  const [ssoSaving, setSsoSaving] = useState(false);

  // Slack integration state
  const [showSlackModal, setShowSlackModal] = useState(false);
  const [slackConfig, setSlackConfig] = useState<SlackConfig | null>(null);
  const [slackForm, setSlackForm] = useState({
    webhookUrl: '',
    channelName: '',
    notificationTriggers: ['audit_complete', 'risk_created'] as string[],
  });
  const [slackSaving, setSlackSaving] = useState(false);
  const [slackTesting, setSlackTesting] = useState(false);

  // Check if organization has Enterprise tier
  const isEnterpriseTier = subscription?.package?.slug === 'enterprise';

  // Fetch SSO configuration
  useEffect(() => {
    const fetchSsoConfig = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/sso/configuration', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const data = await response.json();
          if (data.configured) {
            setSsoConfig(data);
            setSsoForm({
              provider: data.provider || 'azure_ad',
              clientId: data.clientId || '',
              tenantId: data.tenantId || '',
              clientSecret: '',
              isActive: data.isActive || false,
              jitProvisioningEnabled: data.jitProvisioningEnabled || false,
              jitDefaultRole: data.jitDefaultRole || 'viewer',
              scimEnabled: data.scimEnabled || false,
              allowedDomains: (data.allowedDomains || []).join(', '),
              enforceOnlySSO: data.enforceOnlySSO || false,
              samlEntityId: data.samlEntityId || '',
              samlMetadataUrl: data.samlMetadataUrl || '',
            });
          }
        }
      } catch (error) {
        console.error('Failed to fetch SSO config:', error);
      }
    };
    if (token && isEnterpriseTier) {
      fetchSsoConfig();
    }
  }, [token, isEnterpriseTier]);

  const handleSaveSsoConfig = async () => {
    setSsoSaving(true);
    try {
      const response = await fetch('http://localhost:3001/api/sso/configuration', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...ssoForm,
          allowedDomains: ssoForm.allowedDomains.split(',').map(d => d.trim()).filter(Boolean),
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setSsoConfig(data);
        setMessage({ type: 'success', text: 'SSO configuration saved successfully!' });
        setShowSsoModal(false);
      } else {
        const error = await response.json();
        setMessage({ type: 'error', text: error.error || 'Failed to save SSO configuration' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to save SSO configuration' });
    } finally {
      setSsoSaving(false);
    }
  };

  useEffect(() => {
    // Fetch organization subscription info
    const fetchSubscription = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/organizations/current', {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          setSubscription(data.organization?.subscription || null);
        }
      } catch (error) {
        console.error('Failed to fetch subscription:', error);
      }
    };
    fetchSubscription();
  }, [token]);

  // Fetch Slack configuration
  useEffect(() => {
    const fetchSlackConfig = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/slack/config', {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          if (data.configured) {
            setSlackConfig(data.config);
            setSlackForm({
              webhookUrl: '', // Don't expose webhook URL
              channelName: data.config.channelName || '',
              notificationTriggers: data.config.notificationTriggers || [],
            });
          }
        }
      } catch (error) {
        console.error('Failed to fetch Slack config:', error);
      }
    };
    if (token) {
      fetchSlackConfig();
    }
  }, [token]);

  // Fetch API keys
  const fetchApiKeys = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/api-keys', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (response.ok) {
        const data = await response.json();
        setApiKeys(data.apiKeys || []);
      }
    } catch (error) {
      console.error('Failed to fetch API keys:', error);
    }
  };

  useEffect(() => {
    if (token) {
      fetchApiKeys();
    }
  }, [token]);

  const handleGenerateApiKey = async (password: string) => {
    const response = await fetch('http://localhost:3001/api/api-keys', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ name: apiKeyName, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to generate API key');
    }

    setGeneratedKey(data.apiKey);
    setApiKeyName('');
    setMessage({ type: 'success', text: 'API key generated successfully. Make sure to copy it now - you won\'t be able to see it again!' });
    // Refresh the API keys list
    fetchApiKeys();
  };

  const handleRevokeApiKey = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to revoke the API key "${name}"? This action cannot be undone.`)) {
      return;
    }
    try {
      const response = await fetch(`http://localhost:3001/api/api-keys/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (response.ok) {
        setMessage({ type: 'success', text: 'API key revoked successfully' });
        fetchApiKeys();
      } else {
        const data = await response.json();
        setMessage({ type: 'error', text: data.message || 'Failed to revoke API key' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to revoke API key' });
    }
  };

  const handleOpenGenerateModal = () => {
    if (!apiKeyName.trim()) {
      setMessage({ type: 'error', text: 'Please enter a name for the API key' });
      return;
    }
    setShowApiKeyModal(true);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setMessage({ type: 'success', text: 'API key copied to clipboard!' });
  };

  const handleSaveSlackConfig = async () => {
    if (!slackForm.channelName.trim()) {
      setMessage({ type: 'error', text: 'Please enter a channel name' });
      return;
    }
    if (!slackConfig && !slackForm.webhookUrl.trim()) {
      setMessage({ type: 'error', text: 'Please enter a webhook URL' });
      return;
    }

    setSlackSaving(true);
    try {
      const response = await fetch('http://localhost:3001/api/slack/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...(slackForm.webhookUrl && { webhookUrl: slackForm.webhookUrl }),
          channelName: slackForm.channelName,
          notificationTriggers: slackForm.notificationTriggers,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Failed to save Slack configuration');
      }

      setSlackConfig(data.config);
      setSlackForm(prev => ({ ...prev, webhookUrl: '' })); // Clear webhook URL after save
      setMessage({ type: 'success', text: 'Slack integration saved successfully!' });
      setShowSlackModal(false);
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Failed to save Slack configuration' });
    } finally {
      setSlackSaving(false);
    }
  };

  const handleTestSlack = async () => {
    setSlackTesting(true);
    try {
      const response = await fetch('http://localhost:3001/api/slack/test', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Failed to test Slack integration');
      }

      setMessage({ type: 'success', text: data.message });
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Failed to test Slack integration' });
    } finally {
      setSlackTesting(false);
    }
  };

  const toggleNotificationTrigger = (trigger: string) => {
    setSlackForm(prev => ({
      ...prev,
      notificationTriggers: prev.notificationTriggers.includes(trigger)
        ? prev.notificationTriggers.filter(t => t !== trigger)
        : [...prev.notificationTriggers, trigger],
    }));
  };

  const notificationTriggerOptions = [
    { id: 'audit_complete', label: 'Audit Completed', description: 'When an audit is marked complete' },
    { id: 'audit_started', label: 'Audit Started', description: 'When a new audit begins' },
    { id: 'risk_created', label: 'New Risk Created', description: 'When a new risk is identified' },
    { id: 'policy_review', label: 'Policy Review Due', description: 'When policies need review' },
  ];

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
                <Link to="/settings/integrations" className="text-sm font-medium text-gray-900">Settings</Link>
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
                className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg"
              >
                Integrations
              </Link>
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900">Integrations</h2>
              <p className="mt-1 text-sm text-gray-600">
                Connect AuditAI with your favorite tools.
              </p>
            </div>

            {message && (
              <div
                className={`mb-6 p-4 rounded-md ${
                  message.type === 'success'
                    ? 'bg-green-50 text-green-800 border border-green-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {message.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              {/* Slack Integration */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center mb-4">
                  <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                    <svg className="w-6 h-6 text-purple-600" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"/>
                    </svg>
                  </div>
                  <div className="ml-4 flex-1">
                    <h3 className="text-lg font-semibold text-gray-900">Slack</h3>
                    <p className="text-sm text-gray-600">
                      {slackConfig ? `Connected to #${slackConfig.channelName}` : 'Get notified in Slack'}
                    </p>
                  </div>
                  {slackConfig && (
                    <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded-full">
                      Connected
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowSlackModal(true)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    {slackConfig ? 'Configure' : 'Connect Slack'}
                  </button>
                  {slackConfig && (
                    <button
                      onClick={handleTestSlack}
                      disabled={slackTesting}
                      className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50"
                    >
                      {slackTesting ? 'Testing...' : 'Test'}
                    </button>
                  )}
                </div>
              </div>

              {/* Azure AD SSO */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center mb-4">
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                    <svg className="w-6 h-6 text-blue-600" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M11.55 21L1.5 18.45v-2.1l10.05 2.5v2.15zm.9 0v-2.15L22.5 16.3v2.1L12.45 21zm-1.8-2.85L.6 15.6V4.4l10.05 2.55v11.2zm1.8 0V6.95L22.5 4.4v11.2l-10.05 2.55z"/>
                    </svg>
                  </div>
                  <div className="ml-4">
                    <h3 className="text-lg font-semibold text-gray-900">Azure AD SSO</h3>
                    <p className="text-sm text-gray-600">Enterprise single sign-on</p>
                  </div>
                  {!isEnterpriseTier && (
                    <span className="ml-auto px-2 py-1 text-xs font-medium bg-amber-100 text-amber-800 rounded-full">
                      Enterprise
                    </span>
                  )}
                </div>
                {isEnterpriseTier ? (
                  <button
                    onClick={() => setShowSsoModal(true)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    Configure SSO
                  </button>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <p className="text-sm text-amber-800 mb-3">
                      Azure AD SSO is available exclusively for Enterprise tier customers.
                      Upgrade to unlock single sign-on capabilities for your organization.
                    </p>
                    <Link
                      to="/settings/billing"
                      className="inline-flex items-center px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors text-sm font-medium"
                    >
                      Upgrade to Enterprise
                    </Link>
                  </div>
                )}
              </div>
            </div>

            {/* API Keys Section */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                    <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                    </svg>
                  </div>
                  <div className="ml-4">
                    <h3 className="text-lg font-semibold text-gray-900">API Keys</h3>
                    <p className="text-sm text-gray-600">Programmatic access to AuditAI</p>
                  </div>
                </div>
              </div>

              {/* Generated Key Display */}
              {generatedKey && (
                <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-sm font-medium text-yellow-800 mb-2">
                    Your new API key (copy it now - it won't be shown again):
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 p-2 bg-white border border-yellow-300 rounded text-sm font-mono break-all">
                      {generatedKey}
                    </code>
                    <button
                      onClick={() => copyToClipboard(generatedKey)}
                      className="px-3 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              )}

              {/* Generate New Key Form */}
              <div className="border-t border-gray-200 pt-4">
                <h4 className="text-sm font-medium text-gray-900 mb-3">Generate New API Key</h4>
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={apiKeyName}
                    onChange={(e) => setApiKeyName(e.target.value)}
                    placeholder="API key name (e.g., Production, Development)"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                  />
                  <button
                    onClick={handleOpenGenerateModal}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors whitespace-nowrap"
                  >
                    Generate API Key
                  </button>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  API keys provide full access to the AuditAI API on behalf of your organization.
                </p>
              </div>

              {/* Existing Keys List */}
              {apiKeys.length > 0 && (
                <div className="border-t border-gray-200 mt-6 pt-4">
                  <h4 className="text-sm font-medium text-gray-900 mb-3">Existing API Keys</h4>
                  <div className="space-y-2">
                    {apiKeys.map((key) => (
                      <div key={key.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div>
                          <p className="font-medium text-gray-900">{key.name}</p>
                          <p className="text-sm text-gray-500">
                            {key.keyPrefix}... | Created: {new Date(key.createdAt).toLocaleDateString()}
                            {key.lastUsedAt && ` | Last used: ${new Date(key.lastUsedAt).toLocaleDateString()}`}
                          </p>
                        </div>
                        <button
                          onClick={() => handleRevokeApiKey(key.id, key.name)}
                          className="text-red-600 hover:text-red-800 text-sm font-medium"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Password Confirmation Modal for API Key Generation */}
      <PasswordConfirmModal
        isOpen={showApiKeyModal}
        onClose={() => setShowApiKeyModal(false)}
        onConfirm={handleGenerateApiKey}
        title="Generate API Key"
        description="Please enter your password to generate a new API key. This key will have full access to the AuditAI API."
        confirmText="Generate Key"
      />

      {/* SSO Configuration Modal (Enterprise only) */}
      {showSsoModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 transition-opacity" aria-hidden="true" onClick={() => setShowSsoModal(false)}>
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            <div className="inline-block align-bottom bg-white rounded-lg px-4 pt-5 pb-4 text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full sm:p-6 max-h-[90vh] overflow-y-auto">
              <div>
                <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-blue-100">
                  <svg className="h-6 w-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                  </svg>
                </div>
                <div className="mt-3 text-center sm:mt-5">
                  <h3 className="text-lg leading-6 font-medium text-gray-900">
                    Configure Single Sign-On
                  </h3>
                  <div className="mt-2">
                    <p className="text-sm text-gray-500">
                      Set up SSO with your identity provider for secure, seamless authentication.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-6">
                {/* Provider Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Identity Provider</label>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { id: 'azure_ad', name: 'Microsoft Azure AD', icon: '🔷' },
                      { id: 'google_workspace', name: 'Google Workspace', icon: '🔴' },
                      { id: 'okta', name: 'Okta', icon: '🔵' },
                      { id: 'saml_generic', name: 'SAML 2.0 (Generic)', icon: '🔐' },
                    ].map((provider) => (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => setSsoForm({ ...ssoForm, provider: provider.id })}
                        className={`p-3 border rounded-lg text-left flex items-center gap-2 ${
                          ssoForm.provider === provider.id
                            ? 'border-primary bg-primary/5 ring-2 ring-primary'
                            : 'border-gray-300 hover:border-gray-400'
                        }`}
                      >
                        <span className="text-xl">{provider.icon}</span>
                        <span className="text-sm font-medium">{provider.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* OAuth Configuration */}
                {['azure_ad', 'google_workspace', 'okta'].includes(ssoForm.provider) && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Client ID</label>
                      <input
                        type="text"
                        value={ssoForm.clientId}
                        onChange={(e) => setSsoForm({ ...ssoForm, clientId: e.target.value })}
                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                        placeholder="Your OAuth client ID"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Client Secret</label>
                      <input
                        type="password"
                        value={ssoForm.clientSecret}
                        onChange={(e) => setSsoForm({ ...ssoForm, clientSecret: e.target.value })}
                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                        placeholder={ssoConfig?.hasClientSecret ? '••••••••' : 'Your OAuth client secret'}
                      />
                    </div>
                    {(ssoForm.provider === 'azure_ad' || ssoForm.provider === 'okta') && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700">
                          {ssoForm.provider === 'azure_ad' ? 'Tenant ID' : 'Okta Domain'}
                        </label>
                        <input
                          type="text"
                          value={ssoForm.tenantId}
                          onChange={(e) => setSsoForm({ ...ssoForm, tenantId: e.target.value })}
                          className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                          placeholder={ssoForm.provider === 'okta' ? 'your-domain.okta.com' : 'Your tenant ID'}
                        />
                      </div>
                    )}
                  </>
                )}

                {/* SAML Configuration */}
                {ssoForm.provider === 'saml_generic' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Entity ID</label>
                      <input
                        type="text"
                        value={ssoForm.samlEntityId}
                        onChange={(e) => setSsoForm({ ...ssoForm, samlEntityId: e.target.value })}
                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                        placeholder="https://idp.example.com/entity"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Metadata URL</label>
                      <input
                        type="text"
                        value={ssoForm.samlMetadataUrl}
                        onChange={(e) => setSsoForm({ ...ssoForm, samlMetadataUrl: e.target.value })}
                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                        placeholder="https://idp.example.com/metadata.xml"
                      />
                    </div>
                  </>
                )}

                {/* Domain Restrictions */}
                <div>
                  <label className="block text-sm font-medium text-gray-700">Allowed Email Domains</label>
                  <input
                    type="text"
                    value={ssoForm.allowedDomains}
                    onChange={(e) => setSsoForm({ ...ssoForm, allowedDomains: e.target.value })}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                    placeholder="example.com, acme.org (comma separated)"
                  />
                  <p className="mt-1 text-xs text-gray-500">Leave empty to allow all domains</p>
                </div>

                {/* JIT Provisioning */}
                <div className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h4 className="text-sm font-medium text-gray-900">Just-in-Time Provisioning</h4>
                      <p className="text-xs text-gray-500">Automatically create users on first SSO login</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={ssoForm.jitProvisioningEnabled}
                      onChange={(e) => setSsoForm({ ...ssoForm, jitProvisioningEnabled: e.target.checked })}
                      className="h-4 w-4 text-primary border-gray-300 rounded"
                    />
                  </div>
                  {ssoForm.jitProvisioningEnabled && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Default Role</label>
                      <select
                        value={ssoForm.jitDefaultRole}
                        onChange={(e) => setSsoForm({ ...ssoForm, jitDefaultRole: e.target.value })}
                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                      >
                        <option value="viewer">Viewer</option>
                        <option value="contributor">Contributor</option>
                        <option value="audit_manager">Audit Manager</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* SCIM Provisioning */}
                {['azure_ad', 'okta'].includes(ssoForm.provider) && (
                  <div className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h4 className="text-sm font-medium text-gray-900">SCIM Provisioning</h4>
                        <p className="text-xs text-gray-500">Sync users automatically from your IdP</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={ssoForm.scimEnabled}
                        onChange={(e) => setSsoForm({ ...ssoForm, scimEnabled: e.target.checked })}
                        className="h-4 w-4 text-primary border-gray-300 rounded"
                      />
                    </div>
                  </div>
                )}

                {/* Active & Enforce SSO */}
                <div className="flex items-center gap-6">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={ssoForm.isActive}
                      onChange={(e) => setSsoForm({ ...ssoForm, isActive: e.target.checked })}
                      className="h-4 w-4 text-primary border-gray-300 rounded"
                    />
                    <span className="text-sm text-gray-700">Enable SSO</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={ssoForm.enforceOnlySSO}
                      onChange={(e) => setSsoForm({ ...ssoForm, enforceOnlySSO: e.target.checked })}
                      className="h-4 w-4 text-primary border-gray-300 rounded"
                    />
                    <span className="text-sm text-gray-700">Enforce SSO only (disable password login)</span>
                  </label>
                </div>
              </div>

              <div className="mt-6 sm:grid sm:grid-cols-2 sm:gap-3 sm:grid-flow-row-dense">
                <button
                  type="button"
                  disabled={ssoSaving}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary text-base font-medium text-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary sm:col-start-2 sm:text-sm disabled:opacity-50"
                  onClick={handleSaveSsoConfig}
                >
                  {ssoSaving ? 'Saving...' : 'Save Configuration'}
                </button>
                <button
                  type="button"
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary sm:mt-0 sm:col-start-1 sm:text-sm"
                  onClick={() => setShowSsoModal(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slack Configuration Modal */}
      {showSlackModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 transition-opacity" aria-hidden="true" onClick={() => setShowSlackModal(false)}>
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            <div className="inline-block align-bottom bg-white rounded-lg px-4 pt-5 pb-4 text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full sm:p-6">
              <div>
                <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-purple-100">
                  <svg className="w-6 h-6 text-purple-600" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"/>
                  </svg>
                </div>
                <div className="mt-3 text-center sm:mt-5">
                  <h3 className="text-lg leading-6 font-medium text-gray-900">
                    Configure Slack Integration
                  </h3>
                  <div className="mt-2">
                    <p className="text-sm text-gray-500">
                      Connect your Slack workspace to receive notifications about audits, risks, and policies.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <label htmlFor="webhookUrl" className="block text-sm font-medium text-gray-700">
                    Webhook URL {slackConfig?.hasWebhookUrl && <span className="text-green-600">(configured)</span>}
                  </label>
                  <input
                    type="text"
                    id="webhookUrl"
                    value={slackForm.webhookUrl}
                    onChange={(e) => setSlackForm({ ...slackForm, webhookUrl: e.target.value })}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
                    placeholder={slackConfig?.hasWebhookUrl ? 'Enter new URL to update' : 'https://hooks.slack.com/services/...'}
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Get this from your Slack App's Incoming Webhooks settings
                  </p>
                </div>

                <div>
                  <label htmlFor="channelName" className="block text-sm font-medium text-gray-700">
                    Channel Name
                  </label>
                  <div className="mt-1 relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-500">#</span>
                    <input
                      type="text"
                      id="channelName"
                      value={slackForm.channelName}
                      onChange={(e) => setSlackForm({ ...slackForm, channelName: e.target.value })}
                      className="block w-full pl-7 border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
                      placeholder="auditai-notifications"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Notification Triggers
                  </label>
                  <div className="space-y-2">
                    {notificationTriggerOptions.map((option) => (
                      <label
                        key={option.id}
                        className="flex items-start p-3 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50"
                      >
                        <input
                          type="checkbox"
                          checked={slackForm.notificationTriggers.includes(option.id)}
                          onChange={() => toggleNotificationTrigger(option.id)}
                          className="mt-0.5 h-4 w-4 text-purple-600 focus:ring-purple-500 border-gray-300 rounded"
                        />
                        <div className="ml-3">
                          <span className="text-sm font-medium text-gray-900">{option.label}</span>
                          <p className="text-xs text-gray-500">{option.description}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 sm:mt-6 sm:grid sm:grid-cols-2 sm:gap-3 sm:grid-flow-row-dense">
                <button
                  type="button"
                  disabled={slackSaving}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-purple-600 text-base font-medium text-white hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 sm:col-start-2 sm:text-sm disabled:opacity-50"
                  onClick={handleSaveSlackConfig}
                >
                  {slackSaving ? 'Saving...' : 'Save Configuration'}
                </button>
                <button
                  type="button"
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 sm:mt-0 sm:col-start-1 sm:text-sm"
                  onClick={() => setShowSlackModal(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Integrations;
