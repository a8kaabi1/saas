import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface AiSystem {
  id: string;
  name: string;
  deploymentStage: string;
  riskTier: string;
  lifecycleStatus: string;
  createdAt: string;
}

interface Audit {
  id: string;
  name: string;
  status: string;
  overallScore: number | null;
  certificationLevel: string | null;
  isTrial: boolean;
  createdAt: string;
  completedAt: string | null;
  package: { name: string } | null;
  auditFrameworks: Array<{
    framework: { name: string };
    score: number | null;
  }>;
}

interface Invoice {
  id: string;
  amount: number;
  status: string;
  createdAt: string;
  paidAt: string | null;
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  country: string | null;
  createdAt: string;
  publicRegistryOptIn: boolean;
  aiCreditsBalance: number;
  aiCreditsMonthlyAllowance: number;
  subscription: {
    status: string;
    trialEndsAt: string | null;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
    package: {
      id: string;
      name: string;
      priceMonthly: number;
    } | null;
    invoices: Invoice[];
  } | null;
  users: User[];
  aiSystems: AiSystem[];
  audits: Audit[];
  aiCreditsHistory: Array<{
    id: string;
    type: string;
    amount: number;
    description: string;
    createdAt: string;
  }>;
  aiUsageStats: {
    totalRequests: number;
    totalCreditsUsed: number;
    totalTokensInput: number;
    totalTokensOutput: number;
  };
  aiUsageByMonth: Array<{
    month: string;
    total: number;
  }>;
  _count: {
    audits: number;
    aiSystems: number;
    certificates: number;
    policies: number;
    risks: number;
    vendors: number;
  };
}

export function PlatformAdminOrganizationDetail() {
  const { id } = useParams<{ id: string }>();
  const { token } = usePlatformAdmin();
  const navigate = useNavigate();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'audits' | 'ai-usage' | 'billing'>('overview');

  useEffect(() => {
    const fetchOrganization = async () => {
      if (!id) return;
      setLoading(true);
      try {
        const response = await fetch(`${API_URL}/api/platform-admin/organizations/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const data = await response.json();
          setOrganization(data.organization);
        } else {
          console.error('Failed to fetch organization');
        }
      } catch (error) {
        console.error('Error fetching organization:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchOrganization();
  }, [id, token]);

  const handleImpersonate = async () => {
    if (!id) return;
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations/${id}/impersonate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        // Store both token and impersonation info
        localStorage.setItem('accessToken', data.token);
        localStorage.setItem('impersonation', JSON.stringify({
          isImpersonating: true,
          adminId: data.impersonation.adminId,
          adminName: data.impersonation.adminName,
          adminEmail: data.impersonation.adminEmail,
          expiresAt: data.impersonation.expiresAt,
          impersonatedUserId: data.user.id,
          impersonatedUserEmail: data.user.email,
          organizationId: data.user.organizationId,
          organizationName: data.user.organizationName,
        }));
        // Open in new tab
        window.open('/dashboard', '_blank');
      }
    } catch (error) {
      console.error('Impersonation failed:', error);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatDateTime = (dateString: string | null) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-900/50 text-green-400';
      case 'trial':
        return 'bg-yellow-900/50 text-yellow-400';
      case 'past_due':
        return 'bg-red-900/50 text-red-400';
      case 'canceled':
        return 'bg-gray-700 text-gray-400';
      default:
        return 'bg-gray-700 text-gray-400';
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'org_admin':
        return 'bg-purple-900/50 text-purple-400';
      case 'audit_manager':
        return 'bg-blue-900/50 text-blue-400';
      case 'contributor':
        return 'bg-green-900/50 text-green-400';
      case 'risk_vendor_manager':
        return 'bg-orange-900/50 text-orange-400';
      case 'viewer':
        return 'bg-gray-700 text-gray-400';
      default:
        return 'bg-gray-700 text-gray-400';
    }
  };

  const getAuditStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-900/50 text-green-400';
      case 'analysis_in_progress':
        return 'bg-blue-900/50 text-blue-400';
      case 'draft':
        return 'bg-gray-700 text-gray-400';
      case 'questionnaire_in_progress':
        return 'bg-yellow-900/50 text-yellow-400';
      default:
        return 'bg-gray-700 text-gray-400';
    }
  };

  if (loading) {
    return (
      <PlatformAdminLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-gray-400">Loading organization details...</div>
        </div>
      </PlatformAdminLayout>
    );
  }

  if (!organization) {
    return (
      <PlatformAdminLayout>
        <div className="flex flex-col items-center justify-center h-64">
          <div className="text-gray-400 mb-4">Organization not found</div>
          <Link to="/platform-admin/organizations" className="text-indigo-400 hover:text-indigo-300">
            Back to Organizations
          </Link>
        </div>
      </PlatformAdminLayout>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'users', label: `Users (${organization?.users?.length || 0})` },
    { id: 'audits', label: `Audits (${organization?._count?.audits || 0})` },
    { id: 'ai-usage', label: 'AI Usage' },
    { id: 'billing', label: 'Billing' },
  ] as const;

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Link to="/platform-admin/organizations" className="hover:text-white">
            Organizations
          </Link>
          <span>/</span>
          <span className="text-white">{organization.name}</span>
        </div>

        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">{organization.name}</h1>
            <p className="text-gray-400 text-sm mt-1">Slug: {organization.slug}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleImpersonate}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              Impersonate
            </button>
            <button
              onClick={() => navigate('/platform-admin/organizations')}
              className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
            >
              Back
            </button>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          <div className="bg-gray-800 rounded-xl p-4">
            <div className="text-gray-400 text-sm">Status</div>
            <div className="mt-1">
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(organization.subscription?.status || 'none')}`}>
                {organization.subscription?.status || 'No Subscription'}
              </span>
            </div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4">
            <div className="text-gray-400 text-sm">Package</div>
            <div className="text-white font-medium mt-1">
              {organization.subscription?.package?.name || '-'}
            </div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4">
            <div className="text-gray-400 text-sm">Users</div>
            <div className="text-white font-medium mt-1">{organization.users?.length || 0}</div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4">
            <div className="text-gray-400 text-sm">Audits</div>
            <div className="text-white font-medium mt-1">{organization._count?.audits || 0}</div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4">
            <div className="text-gray-400 text-sm">AI Systems</div>
            <div className="text-white font-medium mt-1">{organization._count?.aiSystems || 0}</div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4">
            <div className="text-gray-400 text-sm">AI Credits</div>
            <div className={`font-medium mt-1 ${
              (organization.aiCreditsBalance || 0) < 100 ? 'text-red-400' :
              (organization.aiCreditsBalance || 0) < 500 ? 'text-yellow-400' : 'text-green-400'
            }`}>
              {(organization.aiCreditsBalance || 0).toLocaleString()}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-700">
          <nav className="flex gap-4">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  activeTab === tab.id
                    ? 'border-indigo-500 text-indigo-400'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="bg-gray-800 rounded-xl p-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Organization Details */}
                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">Organization Details</h3>
                  <dl className="space-y-3">
                    <div className="flex justify-between">
                      <dt className="text-gray-400">Industry</dt>
                      <dd className="text-white">{organization.industry || '-'}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-400">Country</dt>
                      <dd className="text-white">{organization.country || '-'}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-400">Created</dt>
                      <dd className="text-white">{formatDate(organization.createdAt)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-400">Public Registry</dt>
                      <dd className="text-white">{organization.publicRegistryOptIn ? 'Yes' : 'No'}</dd>
                    </div>
                  </dl>
                </div>

                {/* Subscription Details */}
                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">Subscription</h3>
                  {organization.subscription ? (
                    <dl className="space-y-3">
                      <div className="flex justify-between">
                        <dt className="text-gray-400">Status</dt>
                        <dd>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(organization.subscription.status)}`}>
                            {organization.subscription.status}
                          </span>
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-gray-400">Package</dt>
                        <dd className="text-white">{organization.subscription.package?.name || '-'}</dd>
                      </div>
                      {organization.subscription.status === 'trial' && organization.subscription.trialEndsAt && (
                        <div className="flex justify-between">
                          <dt className="text-gray-400">Trial Ends</dt>
                          <dd className="text-yellow-400">{formatDate(organization.subscription.trialEndsAt)}</dd>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <dt className="text-gray-400">Current Period</dt>
                        <dd className="text-white">
                          {formatDate(organization.subscription.currentPeriodStart)} - {formatDate(organization.subscription.currentPeriodEnd)}
                        </dd>
                      </div>
                      {organization.subscription.cancelAtPeriodEnd && (
                        <div className="text-red-400 text-sm mt-2">
                          Subscription will be canceled at period end
                        </div>
                      )}
                    </dl>
                  ) : (
                    <p className="text-gray-400">No active subscription</p>
                  )}
                </div>
              </div>

              {/* Resource Counts */}
              <div>
                <h3 className="text-lg font-semibold text-white mb-4">Resources</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                  <div className="bg-gray-900 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-white">{organization._count?.audits || 0}</div>
                    <div className="text-gray-400 text-sm">Audits</div>
                  </div>
                  <div className="bg-gray-900 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-white">{organization._count?.aiSystems || 0}</div>
                    <div className="text-gray-400 text-sm">AI Systems</div>
                  </div>
                  <div className="bg-gray-900 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-white">{organization._count?.certificates || 0}</div>
                    <div className="text-gray-400 text-sm">Certificates</div>
                  </div>
                  <div className="bg-gray-900 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-white">{organization._count?.policies || 0}</div>
                    <div className="text-gray-400 text-sm">Policies</div>
                  </div>
                  <div className="bg-gray-900 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-white">{organization._count?.risks || 0}</div>
                    <div className="text-gray-400 text-sm">Risks</div>
                  </div>
                  <div className="bg-gray-900 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-white">{organization._count?.vendors || 0}</div>
                    <div className="text-gray-400 text-sm">Vendors</div>
                  </div>
                </div>
              </div>

              {/* Recent AI Systems */}
              {(organization.aiSystems?.length || 0) > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">Recent AI Systems</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="text-left text-gray-400 text-sm">
                          <th className="pb-2">Name</th>
                          <th className="pb-2">Stage</th>
                          <th className="pb-2">Risk</th>
                          <th className="pb-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(organization.aiSystems || []).slice(0, 5).map((system) => (
                          <tr key={system.id} className="border-t border-gray-700">
                            <td className="py-2 text-white">{system.name}</td>
                            <td className="py-2 text-gray-300">{system.deploymentStage}</td>
                            <td className="py-2">
                              <span className={`px-2 py-0.5 rounded text-xs ${
                                system.riskTier === 'high' ? 'bg-red-900/50 text-red-400' :
                                system.riskTier === 'medium' ? 'bg-yellow-900/50 text-yellow-400' :
                                'bg-green-900/50 text-green-400'
                              }`}>
                                {system.riskTier}
                              </span>
                            </td>
                            <td className="py-2 text-gray-300">{system.lifecycleStatus}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'users' && (
            <div>
              <h3 className="text-lg font-semibold text-white mb-4">Users</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-gray-400 text-sm">
                      <th className="pb-3">User</th>
                      <th className="pb-3">Role</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3">Last Login</th>
                      <th className="pb-3">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(organization.users || []).map((user) => (
                      <tr key={user.id} className="border-t border-gray-700">
                        <td className="py-3">
                          <div>
                            <div className="text-white font-medium">{user.fullName}</div>
                            <div className="text-gray-500 text-sm">{user.email}</div>
                          </div>
                        </td>
                        <td className="py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${getRoleColor(user.role)}`}>
                            {user.role.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            user.emailVerified ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'
                          }`}>
                            {user.emailVerified ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 text-gray-300">{formatDateTime(user.lastLoginAt)}</td>
                        <td className="py-3 text-gray-300">{formatDate(user.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'audits' && (
            <div>
              <h3 className="text-lg font-semibold text-white mb-4">Audit History</h3>
              {(organization.audits?.length || 0) > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-left text-gray-400 text-sm">
                        <th className="pb-3">Audit</th>
                        <th className="pb-3">Package</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3">Score</th>
                        <th className="pb-3">Frameworks</th>
                        <th className="pb-3">Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(organization.audits || []).map((audit) => (
                        <tr key={audit.id} className="border-t border-gray-700">
                          <td className="py-3">
                            <div>
                              <div className="text-white font-medium">{audit.name}</div>
                              {audit.isTrial && (
                                <span className="text-xs text-yellow-400">Trial</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 text-gray-300">{audit.package?.name || '-'}</td>
                          <td className="py-3">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getAuditStatusColor(audit.status)}`}>
                              {audit.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-3">
                            {audit.overallScore !== null ? (
                              <div>
                                <span className={`font-medium ${
                                  audit.overallScore >= 80 ? 'text-green-400' :
                                  audit.overallScore >= 60 ? 'text-yellow-400' : 'text-red-400'
                                }`}>
                                  {audit.overallScore}%
                                </span>
                                {audit.certificationLevel && (
                                  <span className="text-gray-400 text-xs ml-1">
                                    ({audit.certificationLevel})
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-gray-500">-</span>
                            )}
                          </td>
                          <td className="py-3">
                            <div className="flex flex-wrap gap-1">
                              {audit.auditFrameworks.map((af, idx) => (
                                <span key={idx} className="text-xs bg-gray-700 px-2 py-0.5 rounded text-gray-300">
                                  {af.framework.name}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 text-gray-300">{formatDate(audit.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-gray-400">No audits found</p>
              )}
            </div>
          )}

          {activeTab === 'ai-usage' && (
            <div className="space-y-6">
              {/* AI Usage Stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-gray-900 rounded-lg p-4">
                  <div className="text-gray-400 text-sm">Current Balance</div>
                  <div className={`text-2xl font-bold ${
                    (organization.aiCreditsBalance || 0) < 100 ? 'text-red-400' :
                    (organization.aiCreditsBalance || 0) < 500 ? 'text-yellow-400' : 'text-green-400'
                  }`}>
                    {(organization.aiCreditsBalance || 0).toLocaleString()}
                  </div>
                </div>
                <div className="bg-gray-900 rounded-lg p-4">
                  <div className="text-gray-400 text-sm">Monthly Allowance</div>
                  <div className="text-2xl font-bold text-white">
                    {(organization.aiCreditsMonthlyAllowance || 0).toLocaleString()}
                  </div>
                </div>
                <div className="bg-gray-900 rounded-lg p-4">
                  <div className="text-gray-400 text-sm">Total Requests</div>
                  <div className="text-2xl font-bold text-white">
                    {(organization.aiUsageStats?.totalRequests || 0).toLocaleString()}
                  </div>
                </div>
                <div className="bg-gray-900 rounded-lg p-4">
                  <div className="text-gray-400 text-sm">Total Credits Used</div>
                  <div className="text-2xl font-bold text-white">
                    {(organization.aiUsageStats?.totalCreditsUsed || 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Usage Chart */}
              {(organization.aiUsageByMonth?.length || 0) > 0 && (
                <div>
                  <h4 className="text-white font-medium mb-4">Credits Usage (Last 6 Months)</h4>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={organization.aiUsageByMonth || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                        <XAxis
                          dataKey="month"
                          stroke="#9CA3AF"
                          tickFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'short' })}
                        />
                        <YAxis stroke="#9CA3AF" />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#1F2937', border: 'none', borderRadius: '8px' }}
                          labelFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                        />
                        <Area
                          type="monotone"
                          dataKey="total"
                          stroke="#6366F1"
                          fill="#6366F1"
                          fillOpacity={0.3}
                          name="Credits Used"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Credits History */}
              <div>
                <h4 className="text-white font-medium mb-4">Recent Transactions</h4>
                {(organization.aiCreditsHistory?.length || 0) > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="text-left text-gray-400 text-sm">
                          <th className="pb-3">Type</th>
                          <th className="pb-3">Amount</th>
                          <th className="pb-3">Description</th>
                          <th className="pb-3">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(organization.aiCreditsHistory || []).map((tx) => (
                          <tr key={tx.id} className="border-t border-gray-700">
                            <td className="py-2">
                              <span className={`px-2 py-0.5 rounded text-xs ${
                                tx.type === 'credit' || tx.type === 'purchase' || tx.type === 'monthly_reset'
                                  ? 'bg-green-900/50 text-green-400'
                                  : 'bg-red-900/50 text-red-400'
                              }`}>
                                {tx.type}
                              </span>
                            </td>
                            <td className={`py-2 font-medium ${
                              tx.amount > 0 ? 'text-green-400' : 'text-red-400'
                            }`}>
                              {tx.amount > 0 ? '+' : ''}{tx.amount}
                            </td>
                            <td className="py-2 text-gray-300">{tx.description || '-'}</td>
                            <td className="py-2 text-gray-400">{formatDateTime(tx.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-gray-400">No transactions found</p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'billing' && (
            <div className="space-y-6">
              {/* Subscription Info */}
              <div>
                <h3 className="text-lg font-semibold text-white mb-4">Subscription Details</h3>
                {organization.subscription ? (
                  <div className="bg-gray-900 rounded-lg p-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <div className="text-gray-400 text-sm">Package</div>
                        <div className="text-white font-medium">{organization.subscription.package?.name || '-'}</div>
                      </div>
                      <div>
                        <div className="text-gray-400 text-sm">Status</div>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(organization.subscription.status)}`}>
                          {organization.subscription.status}
                        </span>
                      </div>
                      <div>
                        <div className="text-gray-400 text-sm">Monthly Price</div>
                        <div className="text-white font-medium">
                          ${((organization.subscription.package?.priceMonthly || 0) / 100).toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <div className="text-gray-400 text-sm">Renewal Date</div>
                        <div className="text-white">{formatDate(organization.subscription.currentPeriodEnd)}</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-gray-400">No active subscription</p>
                )}
              </div>

              {/* Invoice History */}
              <div>
                <h3 className="text-lg font-semibold text-white mb-4">Invoice History</h3>
                {organization.subscription?.invoices && organization.subscription.invoices.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="text-left text-gray-400 text-sm">
                          <th className="pb-3">Invoice</th>
                          <th className="pb-3">Amount</th>
                          <th className="pb-3">Status</th>
                          <th className="pb-3">Date</th>
                          <th className="pb-3">Paid At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {organization.subscription.invoices.map((invoice) => (
                          <tr key={invoice.id} className="border-t border-gray-700">
                            <td className="py-2 text-white font-mono text-sm">
                              {invoice.id.slice(0, 8)}...
                            </td>
                            <td className="py-2 text-white font-medium">
                              ${(invoice.amount / 100).toFixed(2)}
                            </td>
                            <td className="py-2">
                              <span className={`px-2 py-0.5 rounded text-xs ${
                                invoice.status === 'paid' ? 'bg-green-900/50 text-green-400' :
                                invoice.status === 'pending' ? 'bg-yellow-900/50 text-yellow-400' :
                                'bg-red-900/50 text-red-400'
                              }`}>
                                {invoice.status}
                              </span>
                            </td>
                            <td className="py-2 text-gray-300">{formatDate(invoice.createdAt)}</td>
                            <td className="py-2 text-gray-300">{formatDate(invoice.paidAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-gray-400">No invoices found</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </PlatformAdminLayout>
  );
}
