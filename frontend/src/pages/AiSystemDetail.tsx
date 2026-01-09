import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Breadcrumb } from '../components/Breadcrumb';

interface Framework {
  id: string;
  name: string;
  version: string;
  description: string;
}

interface AiSystemFramework {
  id: string;
  frameworkId: string;
  complianceStatus: string;
  lastAssessedAt: string | null;
  framework: Framework;
}

interface Audit {
  id: string;
  name: string;
  status: string;
  overallScore: number | null;
  completedAt: string | null;
}

interface AuditAiSystem {
  audit: Audit;
}

interface Risk {
  id: string;
  title: string;
  category: string;
  likelihood: string;
  impact: string;
  riskScore: number;
  status: string;
}

interface Vendor {
  id: string;
  name: string;
  category: string;
  status: string;
}

interface AiSystem {
  id: string;
  name: string;
  description: string | null;
  systemOwner: string | null;
  businessUnit: string | null;
  deploymentStage: string;
  environment: string;
  isThirdParty: boolean;
  vendorName: string | null;
  modelProvider: string | null;
  modelVersion: string | null;
  dataSourcesDescription: string | null;
  dataSensitivity: string | null;
  riskTier: string;
  euAiActCategory: string | null;
  impactDomain: string | null;
  lifecycleStatus: string;
  lastAuditDate: string | null;
  lastAuditScore: number | null;
  createdAt: string;
  frameworks: AiSystemFramework[];
  auditAiSystems: AuditAiSystem[];
  riskAiSystemLinks: { risk: Risk }[];
  vendorAiSystemLinks: { vendor: Vendor }[];
}

const complianceStatusColors: Record<string, { bg: string; text: string; label: string }> = {
  not_assessed: { bg: 'bg-gray-100', text: 'text-gray-700', label: 'Not Assessed' },
  in_progress: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'In Progress' },
  compliant: { bg: 'bg-green-100', text: 'text-green-700', label: 'Compliant' },
  non_compliant: { bg: 'bg-red-100', text: 'text-red-700', label: 'Non-Compliant' },
};

const riskTierColors: Record<string, string> = {
  low: 'bg-green-100 text-green-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

const deploymentStageLabels: Record<string, string> = {
  research: 'Research',
  development: 'Development',
  pilot: 'Pilot',
  production: 'Production',
  deprecated: 'Deprecated',
};

const lifecycleStatusConfig: Record<string, { bg: string; text: string; label: string; description: string }> = {
  active: { bg: 'bg-green-100', text: 'text-green-700', label: 'Active', description: 'System is in active use' },
  deprecated: { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Deprecated', description: 'System is being phased out' },
  retired: { bg: 'bg-gray-100', text: 'text-gray-500', label: 'Retired', description: 'System is no longer in use' },
};

const auditStatusColors: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  questionnaire_in_progress: 'bg-blue-100 text-blue-700',
  evidence_pending: 'bg-yellow-100 text-yellow-700',
  analysis_in_progress: 'bg-purple-100 text-purple-700',
  review_pending: 'bg-orange-100 text-orange-700',
  completed: 'bg-green-100 text-green-700',
  archived: 'bg-gray-100 text-gray-500',
};

export function AiSystemDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { token, user } = useAuth();

  const [aiSystem, setAiSystem] = useState<AiSystem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Lifecycle status management
  const [showLifecycleModal, setShowLifecycleModal] = useState(false);
  const [targetLifecycleStatus, setTargetLifecycleStatus] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Check if user can modify AI systems
  const canModify = user?.role && user.role !== 'viewer';

  useEffect(() => {
    const fetchAiSystem = async () => {
      try {
        const response = await fetch(`http://localhost:3001/api/ai-systems/${id}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error('AI system not found');
          }
          throw new Error('Failed to fetch AI system');
        }

        const data = await response.json();
        setAiSystem(data.aiSystem);
      } catch (err: any) {
        setError(err.message || 'Failed to load AI system');
      } finally {
        setLoading(false);
      }
    };

    if (token && id) {
      fetchAiSystem();
    }
  }, [token, id]);

  // Handle lifecycle status change request
  const handleLifecycleStatusChange = (newStatus: string) => {
    if (newStatus === 'deprecated' || newStatus === 'retired') {
      setTargetLifecycleStatus(newStatus);
      setShowLifecycleModal(true);
    } else {
      updateLifecycleStatus(newStatus);
    }
  };

  // Perform the actual status update
  const updateLifecycleStatus = async (newStatus: string) => {
    setUpdatingStatus(true);
    setStatusMessage(null);

    try {
      const response = await fetch(`http://localhost:3001/api/ai-systems/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ lifecycleStatus: newStatus }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to update lifecycle status');
      }

      const data = await response.json();
      setAiSystem(prev => prev ? { ...prev, lifecycleStatus: newStatus } : null);
      setStatusMessage({
        type: 'success',
        text: `Lifecycle status updated to ${lifecycleStatusConfig[newStatus]?.label || newStatus}`,
      });
      setShowLifecycleModal(false);
      setTargetLifecycleStatus(null);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to update lifecycle status',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Confirm lifecycle status change
  const confirmLifecycleChange = () => {
    if (targetLifecycleStatus) {
      updateLifecycleStatus(targetLifecycleStatus);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="text-gray-600">Loading AI system...</p>
        </div>
      </div>
    );
  }

  if (error || !aiSystem) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M12 2a10 10 0 100 20 10 10 0 000-20z" />
          </svg>
          <h3 className="mt-2 text-sm font-medium text-gray-900">{error || 'AI system not found'}</h3>
          <div className="mt-6">
            <Link
              to="/ai-systems"
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-primary hover:bg-primary-dark"
            >
              Back to AI Systems
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const complianceSummary = {
    total: aiSystem.frameworks.length,
    compliant: aiSystem.frameworks.filter(f => f.complianceStatus === 'compliant').length,
    nonCompliant: aiSystem.frameworks.filter(f => f.complianceStatus === 'non_compliant').length,
    inProgress: aiSystem.frameworks.filter(f => f.complianceStatus === 'in_progress').length,
    notAssessed: aiSystem.frameworks.filter(f => f.complianceStatus === 'not_assessed').length,
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link
                to="/ai-systems"
                className="text-gray-500 hover:text-gray-700"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </Link>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">{aiSystem.name}</h1>
                <div className="flex items-center gap-3 mt-1">
                  <span className={`px-2 py-1 text-xs font-medium rounded-full ${riskTierColors[aiSystem.riskTier] || 'bg-gray-100 text-gray-700'}`}>
                    {aiSystem.riskTier?.toUpperCase()} Risk
                  </span>
                  <span className="text-sm text-gray-500">
                    {deploymentStageLabels[aiSystem.deploymentStage] || aiSystem.deploymentStage}
                  </span>
                  {aiSystem.isThirdParty && (
                    <span className="px-2 py-1 text-xs font-medium rounded-full bg-purple-100 text-purple-700">
                      Third Party
                    </span>
                  )}
                </div>
              </div>
            </div>
            {canModify && (
              <Link
                to={`/ai-systems/${id}/edit`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Edit
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Breadcrumb */}
        <div className="mb-6">
          <Breadcrumb
            items={[
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'AI Systems', href: '/ai-systems' },
              { label: aiSystem.name },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Framework Compliance Status */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Framework Compliance Status</h2>

              {aiSystem.frameworks.length === 0 ? (
                <div className="text-center py-8">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <p className="mt-2 text-sm text-gray-600">No frameworks mapped to this AI system</p>
                  <p className="text-xs text-gray-500 mt-1">Map frameworks to track compliance status</p>
                </div>
              ) : (
                <>
                  {/* Compliance Summary */}
                  <div className="grid grid-cols-4 gap-4 mb-6">
                    <div className="text-center p-3 bg-green-50 rounded-lg">
                      <div className="text-2xl font-bold text-green-700">{complianceSummary.compliant}</div>
                      <div className="text-xs text-green-600">Compliant</div>
                    </div>
                    <div className="text-center p-3 bg-blue-50 rounded-lg">
                      <div className="text-2xl font-bold text-blue-700">{complianceSummary.inProgress}</div>
                      <div className="text-xs text-blue-600">In Progress</div>
                    </div>
                    <div className="text-center p-3 bg-red-50 rounded-lg">
                      <div className="text-2xl font-bold text-red-700">{complianceSummary.nonCompliant}</div>
                      <div className="text-xs text-red-600">Non-Compliant</div>
                    </div>
                    <div className="text-center p-3 bg-gray-50 rounded-lg">
                      <div className="text-2xl font-bold text-gray-700">{complianceSummary.notAssessed}</div>
                      <div className="text-xs text-gray-600">Not Assessed</div>
                    </div>
                  </div>

                  {/* Framework List */}
                  <div className="space-y-3">
                    {aiSystem.frameworks.map((fw) => {
                      const status = complianceStatusColors[fw.complianceStatus] || complianceStatusColors.not_assessed;
                      return (
                        <div
                          key={fw.id}
                          className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          <div className="flex-1">
                            <div className="flex items-center gap-3">
                              <h3 className="font-medium text-gray-900">{fw.framework.name}</h3>
                              {fw.framework.version && (
                                <span className="text-xs text-gray-500">v{fw.framework.version}</span>
                              )}
                            </div>
                            {fw.framework.description && (
                              <p className="text-sm text-gray-600 mt-1 line-clamp-1">{fw.framework.description}</p>
                            )}
                            {fw.lastAssessedAt && (
                              <p className="text-xs text-gray-500 mt-1">
                                Last assessed: {new Date(fw.lastAssessedAt).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                          <div className={`px-3 py-1.5 rounded-full text-sm font-medium ${status.bg} ${status.text}`}>
                            {status.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Related Audits */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Related Audits</h2>

              {aiSystem.auditAiSystems.length === 0 ? (
                <div className="text-center py-8">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  <p className="mt-2 text-sm text-gray-600">No audits for this AI system</p>
                  <Link
                    to="/audits/new"
                    className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-primary hover:bg-primary-dark"
                  >
                    Start New Audit
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {aiSystem.auditAiSystems.map(({ audit }) => (
                    <Link
                      key={audit.id}
                      to={`/audits/${audit.id}`}
                      className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      <div>
                        <h3 className="font-medium text-gray-900">{audit.name}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${auditStatusColors[audit.status] || 'bg-gray-100 text-gray-700'}`}>
                            {audit.status.replace(/_/g, ' ')}
                          </span>
                          {audit.completedAt && (
                            <span className="text-xs text-gray-500">
                              Completed: {new Date(audit.completedAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                      {audit.overallScore !== null && (
                        <div className="text-right">
                          <div className={`text-lg font-bold ${
                            audit.overallScore >= 80 ? 'text-green-600' :
                            audit.overallScore >= 60 ? 'text-yellow-600' :
                            'text-red-600'
                          }`}>
                            {audit.overallScore}%
                          </div>
                          <div className="text-xs text-gray-500">Score</div>
                        </div>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Associated Risks */}
            {aiSystem.riskAiSystemLinks.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Associated Risks</h2>
                <div className="space-y-3">
                  {aiSystem.riskAiSystemLinks.map(({ risk }) => (
                    <Link
                      key={risk.id}
                      to={`/risks/${risk.id}`}
                      className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      <div>
                        <h3 className="font-medium text-gray-900">{risk.title}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-gray-500">{risk.category}</span>
                          <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                            risk.status === 'mitigated' ? 'bg-green-100 text-green-700' :
                            risk.status === 'accepted' ? 'bg-blue-100 text-blue-700' :
                            risk.status === 'open' ? 'bg-red-100 text-red-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {risk.status}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`text-lg font-bold ${
                          risk.riskScore >= 15 ? 'text-red-600' :
                          risk.riskScore >= 8 ? 'text-orange-600' :
                          risk.riskScore >= 4 ? 'text-yellow-600' :
                          'text-green-600'
                        }`}>
                          {risk.riskScore}
                        </div>
                        <div className="text-xs text-gray-500">Risk Score</div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* System Details */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">System Details</h2>
              <dl className="space-y-4">
                {aiSystem.description && (
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Description</dt>
                    <dd className="mt-1 text-sm text-gray-900">{aiSystem.description}</dd>
                  </div>
                )}
                {aiSystem.systemOwner && (
                  <div>
                    <dt className="text-sm font-medium text-gray-500">System Owner</dt>
                    <dd className="mt-1 text-sm text-gray-900">{aiSystem.systemOwner}</dd>
                  </div>
                )}
                {aiSystem.businessUnit && (
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Business Unit</dt>
                    <dd className="mt-1 text-sm text-gray-900">{aiSystem.businessUnit}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-sm font-medium text-gray-500">Environment</dt>
                  <dd className="mt-1 text-sm text-gray-900 capitalize">{aiSystem.environment}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-500 mb-2">Lifecycle Status</dt>
                  <dd>
                    {canModify ? (
                      <div className="space-y-2">
                        <select
                          value={aiSystem.lifecycleStatus}
                          onChange={(e) => handleLifecycleStatusChange(e.target.value)}
                          disabled={updatingStatus}
                          className={`w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary disabled:opacity-50 ${
                            lifecycleStatusConfig[aiSystem.lifecycleStatus]?.bg || 'bg-gray-100'
                          } ${lifecycleStatusConfig[aiSystem.lifecycleStatus]?.text || 'text-gray-700'}`}
                        >
                          <option value="active">Active</option>
                          <option value="deprecated">Deprecated</option>
                          <option value="retired">Retired</option>
                        </select>
                        <p className="text-xs text-gray-500">
                          {lifecycleStatusConfig[aiSystem.lifecycleStatus]?.description || 'Select a lifecycle status'}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className={`px-3 py-1 text-sm font-medium rounded-full ${
                          lifecycleStatusConfig[aiSystem.lifecycleStatus]?.bg || 'bg-gray-100'
                        } ${lifecycleStatusConfig[aiSystem.lifecycleStatus]?.text || 'text-gray-700'}`}>
                          {lifecycleStatusConfig[aiSystem.lifecycleStatus]?.label || aiSystem.lifecycleStatus}
                        </span>
                      </div>
                    )}
                  </dd>
                </div>
                {aiSystem.modelProvider && (
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Model Provider</dt>
                    <dd className="mt-1 text-sm text-gray-900">{aiSystem.modelProvider}</dd>
                  </div>
                )}
                {aiSystem.modelVersion && (
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Model Version</dt>
                    <dd className="mt-1 text-sm text-gray-900">{aiSystem.modelVersion}</dd>
                  </div>
                )}
                {aiSystem.dataSensitivity && (
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Data Sensitivity</dt>
                    <dd className="mt-1 text-sm text-gray-900 capitalize">{aiSystem.dataSensitivity.replace(/_/g, ' ')}</dd>
                  </div>
                )}
                {aiSystem.euAiActCategory && (
                  <div>
                    <dt className="text-sm font-medium text-gray-500">EU AI Act Category</dt>
                    <dd className="mt-1 text-sm text-gray-900 capitalize">{aiSystem.euAiActCategory.replace(/_/g, ' ')}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-sm font-medium text-gray-500">Created</dt>
                  <dd className="mt-1 text-sm text-gray-900">{new Date(aiSystem.createdAt).toLocaleDateString()}</dd>
                </div>
              </dl>
            </div>

            {/* Last Audit Summary */}
            {aiSystem.lastAuditDate && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Last Audit</h2>
                <div className="text-center">
                  {aiSystem.lastAuditScore !== null && (
                    <div className={`text-4xl font-bold ${
                      aiSystem.lastAuditScore >= 80 ? 'text-green-600' :
                      aiSystem.lastAuditScore >= 60 ? 'text-yellow-600' :
                      'text-red-600'
                    }`}>
                      {aiSystem.lastAuditScore}%
                    </div>
                  )}
                  <p className="text-sm text-gray-500 mt-2">
                    {new Date(aiSystem.lastAuditDate).toLocaleDateString()}
                  </p>
                </div>
              </div>
            )}

            {/* Associated Vendors */}
            {aiSystem.vendorAiSystemLinks.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Associated Vendors</h2>
                <div className="space-y-3">
                  {aiSystem.vendorAiSystemLinks.map(({ vendor }) => (
                    <Link
                      key={vendor.id}
                      to={`/vendors/${vendor.id}`}
                      className="block p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      <h3 className="font-medium text-gray-900">{vendor.name}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs text-gray-500">{vendor.category}</span>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                          vendor.status === 'approved' ? 'bg-green-100 text-green-700' :
                          vendor.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                          vendor.status === 'rejected' ? 'bg-red-100 text-red-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {vendor.status}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Lifecycle Status Change Confirmation Modal */}
      {showLifecycleModal && targetLifecycleStatus && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
                targetLifecycleStatus === 'retired' ? 'bg-red-100' : 'bg-yellow-100'
              }`}>
                <svg className={`w-6 h-6 ${targetLifecycleStatus === 'retired' ? 'text-red-600' : 'text-yellow-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900">
                  {targetLifecycleStatus === 'retired' ? 'Retire AI System?' : 'Deprecate AI System?'}
                </h3>
                <div className="mt-2 text-sm text-gray-600">
                  {targetLifecycleStatus === 'retired' ? (
                    <>
                      <p className="mb-2">Are you sure you want to retire <strong>{aiSystem.name}</strong>?</p>
                      <ul className="list-disc list-inside space-y-1 text-gray-500">
                        <li>The system will be marked as no longer in use</li>
                        <li>It will be removed from active system counts</li>
                        <li>Historical audit data will be preserved</li>
                        <li>This action can be reversed by changing the status back</li>
                      </ul>
                    </>
                  ) : (
                    <>
                      <p className="mb-2">Are you sure you want to deprecate <strong>{aiSystem.name}</strong>?</p>
                      <ul className="list-disc list-inside space-y-1 text-gray-500">
                        <li>The system will be flagged as being phased out</li>
                        <li>Users should transition to alternative systems</li>
                        <li>Audits can still be performed on this system</li>
                        <li>This is a reversible action</li>
                      </ul>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowLifecycleModal(false);
                  setTargetLifecycleStatus(null);
                }}
                disabled={updatingStatus}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmLifecycleChange}
                disabled={updatingStatus}
                className={`px-4 py-2 text-white rounded-lg disabled:opacity-50 ${
                  targetLifecycleStatus === 'retired'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-yellow-600 hover:bg-yellow-700'
                }`}
              >
                {updatingStatus ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Updating...
                  </span>
                ) : targetLifecycleStatus === 'retired' ? (
                  'Retire System'
                ) : (
                  'Deprecate System'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Status Message Toast */}
      {statusMessage && (
        <div className="fixed bottom-4 right-4 z-50">
          <div className={`flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg ${
            statusMessage.type === 'success'
              ? 'bg-green-50 text-green-800 border border-green-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}>
            {statusMessage.type === 'success' ? (
              <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            )}
            <span className="text-sm font-medium">{statusMessage.text}</span>
            <button
              onClick={() => setStatusMessage(null)}
              className="ml-2 text-gray-400 hover:text-gray-600"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default AiSystemDetail;
