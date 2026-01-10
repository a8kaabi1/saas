import { useState } from 'react';
import { PlatformAdminLayout } from './PlatformAdminLayout';

interface PlatformSetting {
  id: string;
  key: string;
  label: string;
  description: string;
  type: 'text' | 'number' | 'boolean' | 'select' | 'textarea';
  value: string | number | boolean;
  options?: { value: string; label: string }[];
  category: string;
}

interface SubscriptionPackage {
  id: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  features: string[];
  limits: {
    users: number;
    audits: number;
    aiSystems: number;
    storage: number;
  };
  isActive: boolean;
  isPopular: boolean;
}

interface Framework {
  id: string;
  name: string;
  version: string;
  description: string;
  category: string;
  controlCount: number;
  isActive: boolean;
  lastUpdated: string;
}

// Mock data
const mockSettings: PlatformSetting[] = [
  { id: '1', key: 'app_name', label: 'Application Name', description: 'The name displayed across the platform', type: 'text', value: 'AuditAI', category: 'General' },
  { id: '2', key: 'support_email', label: 'Support Email', description: 'Email for customer support inquiries', type: 'text', value: 'support@auditai.com', category: 'General' },
  { id: '3', key: 'maintenance_mode', label: 'Maintenance Mode', description: 'Enable to show maintenance page to users', type: 'boolean', value: false, category: 'General' },
  { id: '4', key: 'max_file_size', label: 'Max File Upload Size (MB)', description: 'Maximum file size for uploads', type: 'number', value: 50, category: 'Limits' },
  { id: '5', key: 'session_timeout', label: 'Session Timeout (minutes)', description: 'Auto-logout after inactivity', type: 'number', value: 30, category: 'Security' },
  { id: '6', key: 'mfa_required', label: 'Require MFA', description: 'Require multi-factor authentication for all users', type: 'boolean', value: false, category: 'Security' },
  { id: '7', key: 'password_min_length', label: 'Minimum Password Length', description: 'Minimum characters required for passwords', type: 'number', value: 8, category: 'Security' },
  { id: '8', key: 'allow_registrations', label: 'Allow Public Registrations', description: 'Allow new organizations to sign up', type: 'boolean', value: true, category: 'General' },
  { id: '9', key: 'default_timezone', label: 'Default Timezone', description: 'Default timezone for new organizations', type: 'select', value: 'UTC', options: [{ value: 'UTC', label: 'UTC' }, { value: 'America/New_York', label: 'Eastern Time' }, { value: 'America/Los_Angeles', label: 'Pacific Time' }, { value: 'Europe/London', label: 'London' }], category: 'General' },
  { id: '10', key: 'audit_retention_days', label: 'Audit Log Retention (days)', description: 'Days to retain audit logs', type: 'number', value: 365, category: 'Limits' },
  { id: '11', key: 'ai_features_enabled', label: 'AI Features Enabled', description: 'Enable AI-powered features globally', type: 'boolean', value: true, category: 'Features' },
  { id: '12', key: 'welcome_message', label: 'Welcome Message', description: 'Message shown on login page', type: 'textarea', value: 'Welcome to AuditAI - Your AI Compliance Platform', category: 'General' },
];

const mockPackages: SubscriptionPackage[] = [
  {
    id: '1',
    name: 'Starter',
    description: 'Perfect for small teams getting started with AI compliance',
    monthlyPrice: 99,
    yearlyPrice: 990,
    features: ['Up to 3 users', 'Basic reporting', 'Email support', '5 AI systems', '10 audits/year'],
    limits: { users: 3, audits: 10, aiSystems: 5, storage: 5 },
    isActive: true,
    isPopular: false,
  },
  {
    id: '2',
    name: 'Professional',
    description: 'For growing teams needing advanced compliance features',
    monthlyPrice: 299,
    yearlyPrice: 2990,
    features: ['Up to 10 users', 'Advanced reporting', 'Priority support', '25 AI systems', 'Unlimited audits', 'Custom frameworks'],
    limits: { users: 10, audits: -1, aiSystems: 25, storage: 25 },
    isActive: true,
    isPopular: true,
  },
  {
    id: '3',
    name: 'Enterprise',
    description: 'Full-featured solution for large organizations',
    monthlyPrice: 799,
    yearlyPrice: 7990,
    features: ['Unlimited users', 'White-label options', 'Dedicated support', 'Unlimited AI systems', 'SSO/SAML', 'API access', 'Custom integrations'],
    limits: { users: -1, audits: -1, aiSystems: -1, storage: 100 },
    isActive: true,
    isPopular: false,
  },
  {
    id: '4',
    name: 'Legacy Basic',
    description: 'Deprecated plan - no longer available for new subscriptions',
    monthlyPrice: 49,
    yearlyPrice: 490,
    features: ['1 user', 'Basic features', 'Email support'],
    limits: { users: 1, audits: 5, aiSystems: 2, storage: 1 },
    isActive: false,
    isPopular: false,
  },
];

const mockFrameworks: Framework[] = [
  { id: '1', name: 'EU AI Act', version: '2024.1', description: 'European Union Artificial Intelligence Act compliance framework', category: 'Regulatory', controlCount: 156, isActive: true, lastUpdated: '2024-01-15' },
  { id: '2', name: 'NIST AI RMF', version: '1.0', description: 'NIST AI Risk Management Framework', category: 'Standard', controlCount: 89, isActive: true, lastUpdated: '2024-01-10' },
  { id: '3', name: 'ISO 42001', version: '2023', description: 'AI Management System Standard', category: 'Standard', controlCount: 124, isActive: true, lastUpdated: '2024-01-08' },
  { id: '4', name: 'SOC 2 + AI', version: '2.0', description: 'SOC 2 with AI-specific controls extension', category: 'Audit', controlCount: 78, isActive: true, lastUpdated: '2024-01-05' },
  { id: '5', name: 'GDPR AI', version: '1.2', description: 'GDPR requirements for AI systems', category: 'Regulatory', controlCount: 45, isActive: true, lastUpdated: '2024-01-01' },
  { id: '6', name: 'IEEE 7000', version: '2021', description: 'Model Process for Addressing Ethical Concerns', category: 'Standard', controlCount: 67, isActive: false, lastUpdated: '2023-12-15' },
  { id: '7', name: 'OECD AI Principles', version: '2019', description: 'OECD Principles on Artificial Intelligence', category: 'Guidelines', controlCount: 34, isActive: true, lastUpdated: '2023-11-20' },
];

export function PlatformAdminConfiguration() {
  const [activeTab, setActiveTab] = useState<'settings' | 'packages' | 'frameworks'>('settings');
  const [settings, setSettings] = useState<PlatformSetting[]>(mockSettings);
  const [packages, setPackages] = useState<SubscriptionPackage[]>(mockPackages);
  const [frameworks, setFrameworks] = useState<Framework[]>(mockFrameworks);
  const [showPackageModal, setShowPackageModal] = useState(false);
  const [showFrameworkModal, setShowFrameworkModal] = useState(false);
  const [editingPackage, setEditingPackage] = useState<SubscriptionPackage | null>(null);
  const [editingFramework, setEditingFramework] = useState<Framework | null>(null);
  const [settingsFilter, setSettingsFilter] = useState<string>('all');
  const [unsavedChanges, setUnsavedChanges] = useState(false);

  const categories = [...new Set(settings.map(s => s.category))];

  const filteredSettings = settingsFilter === 'all'
    ? settings
    : settings.filter(s => s.category === settingsFilter);

  const handleSettingChange = (id: string, value: string | number | boolean) => {
    setSettings(settings.map(s => s.id === id ? { ...s, value } : s));
    setUnsavedChanges(true);
  };

  const handleSaveSettings = async () => {
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1000));
    setUnsavedChanges(false);
  };

  const handleTogglePackage = (id: string) => {
    setPackages(packages.map(p => p.id === id ? { ...p, isActive: !p.isActive } : p));
  };

  const handleToggleFramework = (id: string) => {
    setFrameworks(frameworks.map(f => f.id === id ? { ...f, isActive: !f.isActive } : f));
  };

  const tabs = [
    { id: 'settings', label: 'Platform Settings', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z' },
    { id: 'packages', label: 'Subscription Packages', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
    { id: 'frameworks', label: 'Compliance Frameworks', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
  ];

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-white">Configuration</h1>
            <p className="text-gray-400 mt-1">Manage platform settings, subscription packages, and compliance frameworks</p>
          </div>
          {unsavedChanges && activeTab === 'settings' && (
            <button
              onClick={handleSaveSettings}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Save Changes
            </button>
          )}
        </div>

        {/* Tabs */}
        <nav className="flex gap-2 border-b border-gray-700 pb-2">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-t-lg transition-colors ${
                activeTab === tab.id
                  ? 'bg-gray-800 text-white border-b-2 border-indigo-500'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tab.icon} />
              </svg>
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Platform Settings Tab */}
        {activeTab === 'settings' && (
          <div className="space-y-4">
            {/* Category Filter */}
            <div className="flex gap-2">
              <button
                onClick={() => setSettingsFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                  settingsFilter === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                }`}
              >
                All
              </button>
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSettingsFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    settingsFilter === cat ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Settings Grid */}
            <div className="grid gap-4">
              {filteredSettings.map(setting => (
                <div key={setting.id} className="bg-gray-800 rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-white font-medium">{setting.label}</h3>
                        <span className="px-2 py-0.5 bg-gray-700 text-gray-400 rounded text-xs">{setting.category}</span>
                      </div>
                      <p className="text-gray-400 text-sm mt-1">{setting.description}</p>
                      <code className="text-xs text-gray-500 mt-1 block">{setting.key}</code>
                    </div>
                    <div className="ml-4 min-w-[200px]">
                      {setting.type === 'boolean' ? (
                        <button
                          onClick={() => handleSettingChange(setting.id, !setting.value)}
                          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                            setting.value
                              ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                              : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
                          }`}
                        >
                          {setting.value ? 'Enabled' : 'Disabled'}
                        </button>
                      ) : setting.type === 'select' ? (
                        <select
                          value={setting.value as string}
                          onChange={e => handleSettingChange(setting.id, e.target.value)}
                          className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                        >
                          {setting.options?.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      ) : setting.type === 'textarea' ? (
                        <textarea
                          value={setting.value as string}
                          onChange={e => handleSettingChange(setting.id, e.target.value)}
                          className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm"
                          rows={2}
                        />
                      ) : setting.type === 'number' ? (
                        <input
                          type="number"
                          value={setting.value as number}
                          onChange={e => handleSettingChange(setting.id, parseInt(e.target.value) || 0)}
                          className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                        />
                      ) : (
                        <input
                          type="text"
                          value={setting.value as string}
                          onChange={e => handleSettingChange(setting.id, e.target.value)}
                          className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Subscription Packages Tab */}
        {activeTab === 'packages' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold text-white">Subscription Packages</h2>
              <button
                onClick={() => { setEditingPackage(null); setShowPackageModal(true); }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Package
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {packages.map(pkg => (
                <div
                  key={pkg.id}
                  className={`bg-gray-800 rounded-lg p-4 border-2 transition-colors ${
                    pkg.isPopular ? 'border-indigo-500' : pkg.isActive ? 'border-gray-700' : 'border-gray-800 opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-white font-bold text-lg">{pkg.name}</h3>
                        {pkg.isPopular && (
                          <span className="px-2 py-0.5 bg-indigo-500 text-white text-xs rounded-full">Popular</span>
                        )}
                      </div>
                      {!pkg.isActive && (
                        <span className="text-xs text-red-400">Inactive</span>
                      )}
                    </div>
                    <button
                      onClick={() => { setEditingPackage(pkg); setShowPackageModal(true); }}
                      className="p-1 text-gray-400 hover:text-white"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                  </div>
                  <p className="text-gray-400 text-sm mb-3">{pkg.description}</p>
                  <div className="mb-4">
                    <div className="text-3xl font-bold text-white">${pkg.monthlyPrice}<span className="text-sm text-gray-400">/mo</span></div>
                    <div className="text-sm text-gray-500">${pkg.yearlyPrice}/yr (save {Math.round((1 - pkg.yearlyPrice / (pkg.monthlyPrice * 12)) * 100)}%)</div>
                  </div>
                  <div className="border-t border-gray-700 pt-3 mb-3">
                    <div className="text-xs text-gray-500 mb-2">LIMITS</div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div className="text-gray-400">Users: <span className="text-white">{pkg.limits.users === -1 ? '∞' : pkg.limits.users}</span></div>
                      <div className="text-gray-400">Audits: <span className="text-white">{pkg.limits.audits === -1 ? '∞' : pkg.limits.audits}</span></div>
                      <div className="text-gray-400">AI Systems: <span className="text-white">{pkg.limits.aiSystems === -1 ? '∞' : pkg.limits.aiSystems}</span></div>
                      <div className="text-gray-400">Storage: <span className="text-white">{pkg.limits.storage}GB</span></div>
                    </div>
                  </div>
                  <div className="border-t border-gray-700 pt-3">
                    <div className="text-xs text-gray-500 mb-2">FEATURES</div>
                    <ul className="text-sm text-gray-300 space-y-1">
                      {pkg.features.slice(0, 4).map((f, i) => (
                        <li key={i} className="flex items-center gap-1">
                          <svg className="w-3 h-3 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          {f}
                        </li>
                      ))}
                      {pkg.features.length > 4 && (
                        <li className="text-gray-500">+{pkg.features.length - 4} more</li>
                      )}
                    </ul>
                  </div>
                  <button
                    onClick={() => handleTogglePackage(pkg.id)}
                    className={`mt-4 w-full py-2 rounded-lg text-sm font-medium transition-colors ${
                      pkg.isActive
                        ? 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                        : 'bg-green-600 text-white hover:bg-green-700'
                    }`}
                  >
                    {pkg.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Compliance Frameworks Tab */}
        {activeTab === 'frameworks' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold text-white">Compliance Frameworks</h2>
              <button
                onClick={() => { setEditingFramework(null); setShowFrameworkModal(true); }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Framework
              </button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-4 gap-4">
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="text-gray-400 text-sm">Total Frameworks</div>
                <div className="text-2xl font-bold text-white mt-1">{frameworks.length}</div>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="text-gray-400 text-sm">Active</div>
                <div className="text-2xl font-bold text-green-400 mt-1">{frameworks.filter(f => f.isActive).length}</div>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="text-gray-400 text-sm">Total Controls</div>
                <div className="text-2xl font-bold text-white mt-1">{frameworks.reduce((sum, f) => sum + f.controlCount, 0)}</div>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="text-gray-400 text-sm">Categories</div>
                <div className="text-2xl font-bold text-white mt-1">{new Set(frameworks.map(f => f.category)).size}</div>
              </div>
            </div>

            {/* Frameworks Table */}
            <div className="bg-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="text-left p-4 text-gray-400 font-medium">Framework</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Version</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Category</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Controls</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Status</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Last Updated</th>
                    <th className="text-right p-4 text-gray-400 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {frameworks.map(framework => (
                    <tr key={framework.id} className="border-b border-gray-700/50 last:border-0">
                      <td className="p-4">
                        <div className="text-white font-medium">{framework.name}</div>
                        <div className="text-sm text-gray-400">{framework.description}</div>
                      </td>
                      <td className="p-4">
                        <span className="px-2 py-1 bg-gray-700 text-gray-300 rounded text-sm">{framework.version}</span>
                      </td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded text-sm ${
                          framework.category === 'Regulatory' ? 'bg-red-500/20 text-red-400' :
                          framework.category === 'Standard' ? 'bg-blue-500/20 text-blue-400' :
                          framework.category === 'Audit' ? 'bg-purple-500/20 text-purple-400' :
                          'bg-gray-500/20 text-gray-400'
                        }`}>
                          {framework.category}
                        </span>
                      </td>
                      <td className="p-4 text-white">{framework.controlCount}</td>
                      <td className="p-4">
                        <button
                          onClick={() => handleToggleFramework(framework.id)}
                          className={`px-3 py-1 rounded text-sm font-medium ${
                            framework.isActive
                              ? 'bg-green-500/20 text-green-400'
                              : 'bg-gray-700 text-gray-400'
                          }`}
                        >
                          {framework.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="p-4 text-gray-400">{framework.lastUpdated}</td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => { setEditingFramework(framework); setShowFrameworkModal(true); }}
                            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded"
                            title="Edit"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button
                            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded"
                            title="View Controls"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Package Modal */}
        {showPackageModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <h2 className="text-xl font-bold text-white mb-4">
                {editingPackage ? 'Edit Package' : 'New Package'}
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Package Name</label>
                  <input
                    type="text"
                    defaultValue={editingPackage?.name || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    placeholder="e.g., Professional"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Description</label>
                  <textarea
                    defaultValue={editingPackage?.description || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    rows={2}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Monthly Price ($)</label>
                    <input
                      type="number"
                      defaultValue={editingPackage?.monthlyPrice || ''}
                      className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Yearly Price ($)</label>
                    <input
                      type="number"
                      defaultValue={editingPackage?.yearlyPrice || ''}
                      className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-2">Limits</label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-gray-500">Users (-1 = unlimited)</label>
                      <input
                        type="number"
                        defaultValue={editingPackage?.limits.users || 5}
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">Audits/year</label>
                      <input
                        type="number"
                        defaultValue={editingPackage?.limits.audits || 10}
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">AI Systems</label>
                      <input
                        type="number"
                        defaultValue={editingPackage?.limits.aiSystems || 5}
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">Storage (GB)</label>
                      <input
                        type="number"
                        defaultValue={editingPackage?.limits.storage || 5}
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Features (one per line)</label>
                  <textarea
                    defaultValue={editingPackage?.features.join('\n') || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white font-mono text-sm"
                    rows={4}
                    placeholder="Up to 5 users&#10;Basic reporting&#10;Email support"
                  />
                </div>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" defaultChecked={editingPackage?.isPopular} className="rounded" />
                    <span className="text-white">Mark as Popular</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" defaultChecked={editingPackage?.isActive ?? true} className="rounded" />
                    <span className="text-white">Active</span>
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowPackageModal(false)}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setShowPackageModal(false)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
                >
                  {editingPackage ? 'Save Changes' : 'Create Package'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Framework Modal */}
        {showFrameworkModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg p-6 w-full max-w-lg">
              <h2 className="text-xl font-bold text-white mb-4">
                {editingFramework ? 'Edit Framework' : 'New Framework'}
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Framework Name</label>
                  <input
                    type="text"
                    defaultValue={editingFramework?.name || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    placeholder="e.g., EU AI Act"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Version</label>
                    <input
                      type="text"
                      defaultValue={editingFramework?.version || ''}
                      className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                      placeholder="e.g., 2024.1"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Category</label>
                    <select
                      defaultValue={editingFramework?.category || 'Standard'}
                      className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    >
                      <option value="Regulatory">Regulatory</option>
                      <option value="Standard">Standard</option>
                      <option value="Audit">Audit</option>
                      <option value="Guidelines">Guidelines</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Description</label>
                  <textarea
                    defaultValue={editingFramework?.description || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    rows={2}
                  />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Number of Controls</label>
                  <input
                    type="number"
                    defaultValue={editingFramework?.controlCount || 0}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" defaultChecked={editingFramework?.isActive ?? true} className="rounded" />
                  <span className="text-white">Active</span>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowFrameworkModal(false)}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setShowFrameworkModal(false)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
                >
                  {editingFramework ? 'Save Changes' : 'Create Framework'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
