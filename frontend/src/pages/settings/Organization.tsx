import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PasswordConfirmModal } from '../../components/PasswordConfirmModal';
import { API_URL } from '../../utils/api';

export function Organization() {
  const { user, logout, token, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [orgName, setOrgName] = useState(user?.organizationName || '');
  const [logoUrl, setLogoUrl] = useState('');
  const [publicRegistryOptIn, setPublicRegistryOptIn] = useState(true);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const isAdmin = user?.role === 'org_admin';

  // Fetch organization details on mount
  useEffect(() => {
    const fetchOrganization = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/organizations/current', {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          setOrgName(data.organization.name || '');
          setLogoUrl(data.organization.logoUrl || '');
          setPublicRegistryOptIn(data.organization.publicRegistryOptIn ?? true);
        }
      } catch (error) {
        console.error('Failed to fetch organization:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchOrganization();
  }, [token]);

  const handleUpdateOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;

    setMessage(null);
    setIsSaving(true);

    try {
      const response = await fetch('http://localhost:3001/api/organizations/current', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ name: orgName, logoUrl: logoUrl || null, publicRegistryOptIn }),
      });

      const data = await response.json();

      if (response.ok) {
        setMessage({ type: 'success', text: 'Organization updated successfully' });
        // Refresh user data to update sidebar/header
        await refreshUser();
      } else {
        setMessage({ type: 'error', text: data.message || 'Failed to update organization' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to connect to server' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteOrganization = async (password: string) => {
    const response = await fetch('http://localhost:3001/api/organizations/current', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to delete organization');
    }

    // Log out user after organization deletion
    logout();
    navigate('/');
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
                <Link to="/settings/organization" className="text-sm font-medium text-gray-900">Settings</Link>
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
                className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg"
              >
                Organization
              </Link>
              {isAdmin && (
                <>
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
                </>
              )}
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900">Organization Settings</h2>
              <p className="mt-1 text-sm text-gray-600">
                Manage your organization details and settings.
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

            {/* Organization Information */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Organization Information</h3>
              {isLoading ? (
                <div className="text-center py-4 text-gray-500">Loading...</div>
              ) : (
                <form onSubmit={handleUpdateOrganization} className="space-y-4">
                  {/* Organization Logo */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Organization Logo
                    </label>
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-lg overflow-hidden bg-gray-200 flex items-center justify-center border border-gray-300">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt="Organization logo"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                              (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
                            }}
                          />
                        ) : null}
                        <span className={`text-2xl font-medium text-gray-500 ${logoUrl ? 'hidden' : ''}`}>
                          {orgName?.charAt(0) || 'O'}
                        </span>
                      </div>
                      <div className="flex-1">
                        <input
                          type="url"
                          id="logoUrl"
                          value={logoUrl}
                          onChange={(e) => setLogoUrl(e.target.value)}
                          disabled={!isAdmin}
                          placeholder="https://example.com/logo.png"
                          className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                        />
                        <p className="mt-1 text-xs text-gray-500">
                          Enter the URL of an image to use as your organization's logo
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="orgName" className="block text-sm font-medium text-gray-700">
                      Organization Name
                    </label>
                    <input
                      type="text"
                      id="orgName"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      disabled={!isAdmin}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                    />
                    {!isAdmin && (
                      <p className="mt-1 text-sm text-gray-500">Only organization admins can edit this field.</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Organization ID
                    </label>
                    <p className="mt-1 text-sm text-gray-500 font-mono">{user?.organizationId}</p>
                  </div>
                  {isAdmin && (
                    <div className="pt-4">
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Privacy Settings */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Privacy Settings</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Public Certificate Registry</p>
                    <p className="text-sm text-gray-600">
                      When enabled, your organization name will be displayed on publicly verified certificates.
                      When disabled, certificates will show "Verified Organization" instead.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publicRegistryOptIn}
                      onChange={(e) => setPublicRegistryOptIn(e.target.checked)}
                      disabled={!isAdmin}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary peer-disabled:opacity-50 peer-disabled:cursor-not-allowed"></div>
                  </label>
                </div>
                {!isAdmin && (
                  <p className="text-sm text-gray-500">Only organization admins can change privacy settings.</p>
                )}
              </div>
            </div>

            {/* Team Members Preview */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">Team Members</h3>
                {isAdmin && (
                  <Link
                    to="/settings/users"
                    className="text-sm text-primary hover:text-primary-hover"
                  >
                    Manage Team
                  </Link>
                )}
              </div>
              <p className="text-sm text-gray-600">
                View and manage your organization's team members in the Users section.
              </p>
            </div>

            {/* Danger Zone - Only for Admins */}
            {isAdmin && (
              <div className="bg-white rounded-lg shadow-sm border border-red-200 p-6">
                <h3 className="text-lg font-semibold text-red-600 mb-4">Danger Zone</h3>
                <div className="border border-red-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">Delete Organization</p>
                      <p className="text-sm text-gray-600">
                        Permanently delete this organization and all associated data. This action cannot be undone.
                      </p>
                    </div>
                    <button
                      onClick={() => setShowDeleteModal(true)}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                    >
                      Delete Organization
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Password Confirmation Modal for Delete Organization */}
      <PasswordConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteOrganization}
        title="Delete Organization"
        description="This action is irreversible. All your organization's data, audits, AI systems, and user accounts will be permanently deleted."
        confirmText="Delete Organization"
        isDangerous
      />
    </div>
  );
}

export default Organization;
