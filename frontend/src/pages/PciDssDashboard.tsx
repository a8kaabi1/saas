import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import {
  Shield,
  CheckCircle,
  XCircle,
  Clock,
  Plus,
  RefreshCw,
  CreditCard,
  Server,
  Network,
  FileCheck,
  BarChart3,
  ChevronRight,
  AlertTriangle,
  HelpCircle
} from 'lucide-react';

interface DashboardMetrics {
  currentAssessmentYear: number | null;
  totalRequirements: number;
  compliantRequirements: number;
  nonCompliantRequirements: number;
  inProgressRequirements: number;
  notApplicableRequirements: number;
  compliancePercentage: number;
  cdeAssetCount: number;
  networkSegmentCount: number;
  statusByCategory: Record<string, { total: number; compliant: number }>;
}

interface Assessment {
  id: string;
  assessmentYear: number;
  saqType: string;
  status: string;
  startDate: string;
  targetCompletionDate: string | null;
  qsaName: string | null;
  qsaCompany: string | null;
  hasAoc: boolean;
}

interface RequirementResult {
  id: string;
  status: string;
  updatedAt: string;
  requirement: {
    requirementNumber: string;
    title: string;
  };
}

interface MainRequirement {
  number: string;
  title: string;
  category: string;
}

interface ComplianceByRequirement {
  [key: string]: {
    status: string;
    lastAssessed: string | null;
  };
}

const SAQ_TYPE_LABELS: Record<string, string> = {
  saq_a: 'SAQ A',
  saq_a_ep: 'SAQ A-EP',
  saq_b: 'SAQ B',
  saq_b_ip: 'SAQ B-IP',
  saq_c: 'SAQ C',
  saq_c_vt: 'SAQ C-VT',
  saq_d_merchant: 'SAQ D (Merchant)',
  saq_d_service_provider: 'SAQ D (Service Provider)',
  roc: 'ROC'
};

const STATUS_COLORS: Record<string, string> = {
  compliant: 'text-green-600 bg-green-100',
  non_compliant: 'text-red-600 bg-red-100',
  in_progress: 'text-yellow-600 bg-yellow-100',
  not_started: 'text-gray-600 bg-gray-100',
  not_applicable: 'text-gray-400 bg-gray-50'
};

const STATUS_LABELS: Record<string, string> = {
  compliant: 'Compliant',
  non_compliant: 'Non-Compliant',
  in_progress: 'In Progress',
  not_started: 'Not Started',
  not_applicable: 'N/A'
};

export function PciDssDashboard() {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [currentAssessment, setCurrentAssessment] = useState<Assessment | null>(null);
  const [recentResults, setRecentResults] = useState<RequirementResult[]>([]);
  const [mainRequirements, setMainRequirements] = useState<MainRequirement[]>([]);
  const [complianceByRequirement, setComplianceByRequirement] = useState<ComplianceByRequirement>({});
  const [activeTab, setActiveTab] = useState<'dashboard' | 'requirements' | 'cde' | 'network' | 'aoc' | 'wizard'>('dashboard');

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      const response = await api.get('/api/pcidss/dashboard', token || '');
      setMetrics(response.metrics);
      setCurrentAssessment(response.currentAssessment);
      setRecentResults(response.recentResults || []);
      setMainRequirements(response.mainRequirements || []);
      setComplianceByRequirement(response.complianceByRequirement || {});
    } catch (error) {
      console.error('Error fetching PCI-DSS dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const refreshMetrics = async () => {
    setRefreshing(true);
    try {
      await api.post('/api/pcidss/dashboard/refresh', {}, token || '');
      await fetchDashboard();
    } catch (error) {
      console.error('Error refreshing metrics:', error);
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">PCI-DSS Compliance</h1>
            <p className="text-muted-foreground">
              Payment Card Industry Data Security Standard - Version 4.0
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={refreshMetrics}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {!currentAssessment && (
              <button
                onClick={() => setActiveTab('wizard')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                Start Assessment
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-border">
          <nav className="flex gap-4">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
              { id: 'requirements', label: '12 Requirements', icon: Shield },
              { id: 'cde', label: 'CDE Assets', icon: Server },
              { id: 'network', label: 'Network Segmentation', icon: Network },
              { id: 'aoc', label: 'AOC', icon: FileCheck },
              { id: 'wizard', label: 'SAQ Wizard', icon: HelpCircle }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <DashboardSection
            metrics={metrics}
            currentAssessment={currentAssessment}
            recentResults={recentResults}
            mainRequirements={mainRequirements}
            complianceByRequirement={complianceByRequirement}
          />
        )}

        {/* Requirements Tab */}
        {activeTab === 'requirements' && currentAssessment && (
          <RequirementsSection assessmentId={currentAssessment.id} />
        )}
        {activeTab === 'requirements' && !currentAssessment && (
          <NoAssessmentPlaceholder onStartAssessment={() => setActiveTab('wizard')} />
        )}

        {/* CDE Assets Tab */}
        {activeTab === 'cde' && currentAssessment && (
          <CdeAssetsSection assessmentId={currentAssessment.id} />
        )}
        {activeTab === 'cde' && !currentAssessment && (
          <NoAssessmentPlaceholder onStartAssessment={() => setActiveTab('wizard')} />
        )}

        {/* Network Segmentation Tab */}
        {activeTab === 'network' && currentAssessment && (
          <NetworkSegmentationSection assessmentId={currentAssessment.id} />
        )}
        {activeTab === 'network' && !currentAssessment && (
          <NoAssessmentPlaceholder onStartAssessment={() => setActiveTab('wizard')} />
        )}

        {/* AOC Tab */}
        {activeTab === 'aoc' && currentAssessment && (
          <AocSection assessmentId={currentAssessment.id} />
        )}
        {activeTab === 'aoc' && !currentAssessment && (
          <NoAssessmentPlaceholder onStartAssessment={() => setActiveTab('wizard')} />
        )}

        {/* SAQ Wizard Tab */}
        {activeTab === 'wizard' && (
          <SaqWizardSection onAssessmentCreated={() => { setActiveTab('dashboard'); fetchDashboard(); }} />
        )}
      </div>
    </Layout>
  );
}

// Dashboard Section
function DashboardSection({
  metrics,
  currentAssessment,
  recentResults,
  mainRequirements,
  complianceByRequirement
}: {
  metrics: DashboardMetrics | null;
  currentAssessment: Assessment | null;
  recentResults: RequirementResult[];
  mainRequirements: MainRequirement[];
  complianceByRequirement: ComplianceByRequirement;
}) {
  return (
    <div className="space-y-6">
      {/* Current Assessment Info */}
      {currentAssessment && (
        <div className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-foreground">
                {currentAssessment.assessmentYear} Assessment
              </h3>
              <p className="text-sm text-muted-foreground">
                {SAQ_TYPE_LABELS[currentAssessment.saqType] || currentAssessment.saqType}
                {currentAssessment.qsaName && ` • QSA: ${currentAssessment.qsaName}`}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-sm text-muted-foreground">Status</p>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  currentAssessment.status === 'completed' ? 'bg-green-100 text-green-800' :
                  currentAssessment.status === 'in_progress' ? 'bg-blue-100 text-blue-800' :
                  'bg-gray-100 text-gray-800'
                }`}>
                  {currentAssessment.status.replace('_', ' ').toUpperCase()}
                </span>
              </div>
              {currentAssessment.hasAoc && (
                <div className="flex items-center gap-1 text-green-600">
                  <FileCheck className="h-5 w-5" />
                  <span className="text-sm font-medium">AOC Generated</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Compliance Rate</p>
              <p className="text-3xl font-bold text-foreground">{metrics?.compliancePercentage || 0}%</p>
            </div>
            <div className="p-3 bg-green-100 rounded-full">
              <Shield className="h-6 w-6 text-green-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 text-sm">
            <span className="text-green-600">{metrics?.compliantRequirements || 0} compliant</span>
            <span className="text-muted-foreground">of {metrics?.totalRequirements || 0}</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Non-Compliant</p>
              <p className="text-3xl font-bold text-foreground">{metrics?.nonCompliantRequirements || 0}</p>
            </div>
            <div className="p-3 bg-red-100 rounded-full">
              <XCircle className="h-6 w-6 text-red-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 text-sm">
            <span className="text-yellow-600">{metrics?.inProgressRequirements || 0} in progress</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">CDE Assets</p>
              <p className="text-3xl font-bold text-foreground">{metrics?.cdeAssetCount || 0}</p>
            </div>
            <div className="p-3 bg-blue-100 rounded-full">
              <Server className="h-6 w-6 text-blue-600" />
            </div>
          </div>
          <div className="mt-4 text-sm text-muted-foreground">
            In-scope assets
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Network Segments</p>
              <p className="text-3xl font-bold text-foreground">{metrics?.networkSegmentCount || 0}</p>
            </div>
            <div className="p-3 bg-purple-100 rounded-full">
              <Network className="h-6 w-6 text-purple-600" />
            </div>
          </div>
          <div className="mt-4 text-sm text-muted-foreground">
            Documented segments
          </div>
        </div>
      </div>

      {/* 12 Requirements Overview */}
      <div className="bg-card border border-border rounded-lg p-6">
        <h3 className="font-semibold text-foreground mb-4">12 Requirements Status</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {mainRequirements.map((req) => {
            const status = complianceByRequirement[req.number]?.status || 'not_started';
            return (
              <div key={req.number} className="flex items-center gap-3 p-3 bg-accent/50 rounded-lg">
                <div className={`p-2 rounded-full ${STATUS_COLORS[status] || STATUS_COLORS.not_started}`}>
                  {status === 'compliant' ? <CheckCircle className="h-4 w-4" /> :
                   status === 'non_compliant' ? <XCircle className="h-4 w-4" /> :
                   status === 'in_progress' ? <Clock className="h-4 w-4" /> :
                   <AlertTriangle className="h-4 w-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">Req. {req.number}</p>
                  <p className="text-xs text-muted-foreground truncate">{req.title}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Activity */}
      {recentResults.length > 0 && (
        <div className="bg-card border border-border rounded-lg p-6">
          <h3 className="font-semibold text-foreground mb-4">Recent Activity</h3>
          <div className="space-y-3">
            {recentResults.map((result) => (
              <div key={result.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${STATUS_COLORS[result.status]}`}>
                    {STATUS_LABELS[result.status]}
                  </span>
                  <span className="text-sm text-foreground">
                    Req. {result.requirement.requirementNumber}: {result.requirement.title}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(result.updatedAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Requirements Section
function RequirementsSection({ assessmentId }: { assessmentId: string }) {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [requirements, setRequirements] = useState<any[]>([]);
  const [selectedRequirement, setSelectedRequirement] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState<string>('');

  useEffect(() => {
    fetchRequirements();
  }, [assessmentId, statusFilter]);

  const fetchRequirements = async () => {
    try {
      const params = statusFilter ? `?status=${statusFilter}` : '';
      const response = await api.get(`/api/pcidss/assessments/${assessmentId}/requirements${params}`, token || '');
      setRequirements(response);
    } catch (error) {
      console.error('Error fetching requirements:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateRequirement = async (requirementId: string, updates: any) => {
    try {
      await api.put(`/api/pcidss/assessments/${assessmentId}/requirements/${requirementId}`, updates, token || '');
      fetchRequirements();
      setSelectedRequirement(null);
    } catch (error) {
      console.error('Error updating requirement:', error);
    }
  };

  if (loading) {
    return <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  return (
    <div className="space-y-4">
      {/* Filter */}
      <div className="flex items-center gap-4">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-border rounded-lg bg-background text-foreground"
        >
          <option value="">All Statuses</option>
          <option value="compliant">Compliant</option>
          <option value="non_compliant">Non-Compliant</option>
          <option value="in_progress">In Progress</option>
          <option value="not_started">Not Started</option>
          <option value="not_applicable">Not Applicable</option>
        </select>
      </div>

      {/* Requirements List */}
      <div className="bg-card border border-border rounded-lg divide-y divide-border">
        {requirements.map((result) => (
          <div
            key={result.id}
            className="p-4 hover:bg-accent/50 cursor-pointer"
            onClick={() => setSelectedRequirement(result)}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className={`px-2.5 py-1 rounded text-xs font-medium ${STATUS_COLORS[result.status]}`}>
                  {STATUS_LABELS[result.status]}
                </span>
                <div>
                  <p className="font-medium text-foreground">
                    Requirement {result.requirement.requirementNumber}
                  </p>
                  <p className="text-sm text-muted-foreground">{result.requirement.title}</p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </div>
            {result.implementationNotes && (
              <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{result.implementationNotes}</p>
            )}
          </div>
        ))}
      </div>

      {/* Requirement Detail Modal */}
      {selectedRequirement && (
        <RequirementDetailModal
          result={selectedRequirement}
          onClose={() => setSelectedRequirement(null)}
          onSave={(updates) => updateRequirement(selectedRequirement.requirementId, updates)}
        />
      )}
    </div>
  );
}

// Requirement Detail Modal
function RequirementDetailModal({
  result,
  onClose,
  onSave
}: {
  result: any;
  onClose: () => void;
  onSave: (updates: any) => void;
}) {
  const [status, setStatus] = useState(result.status);
  const [implementationNotes, setImplementationNotes] = useState(result.implementationNotes || '');
  const [evidenceDescription, setEvidenceDescription] = useState(result.evidenceDescription || '');
  const [compensatingControls, setCompensatingControls] = useState(result.compensatingControls || '');
  const [notApplicableReason, setNotApplicableReason] = useState(result.notApplicableReason || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onSave({
      status,
      implementationNotes,
      evidenceDescription,
      compensatingControls,
      notApplicableReason: status === 'not_applicable' ? notApplicableReason : null
    });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-card border border-border rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-foreground">
            Requirement {result.requirement.requirementNumber}
          </h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">&times;</button>
        </div>

        <p className="text-muted-foreground mb-4">{result.requirement.title}</p>
        <p className="text-sm text-muted-foreground mb-6">{result.requirement.description}</p>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
            >
              <option value="not_started">Not Started</option>
              <option value="in_progress">In Progress</option>
              <option value="compliant">Compliant</option>
              <option value="non_compliant">Non-Compliant</option>
              <option value="not_applicable">Not Applicable</option>
            </select>
          </div>

          {status === 'not_applicable' && (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">N/A Reason</label>
              <textarea
                value={notApplicableReason}
                onChange={(e) => setNotApplicableReason(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
                placeholder="Explain why this requirement is not applicable..."
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Implementation Notes</label>
            <textarea
              value={implementationNotes}
              onChange={(e) => setImplementationNotes(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              placeholder="Describe how this requirement is implemented..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Evidence Description</label>
            <textarea
              value={evidenceDescription}
              onChange={(e) => setEvidenceDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              placeholder="Describe the evidence for compliance..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Compensating Controls</label>
            <textarea
              value={compensatingControls}
              onChange={(e) => setCompensatingControls(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              placeholder="If applicable, describe any compensating controls..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-border rounded-lg hover:bg-accent"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

// CDE Assets Section
function CdeAssetsSection({ assessmentId }: { assessmentId: string }) {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    fetchAssets();
  }, [assessmentId]);

  const fetchAssets = async () => {
    try {
      const response = await api.get(`/api/pcidss/assessments/${assessmentId}/cde-assets`, token || '');
      setAssets(response);
    } catch (error) {
      console.error('Error fetching CDE assets:', error);
    } finally {
      setLoading(false);
    }
  };

  const createAsset = async (data: any) => {
    try {
      await api.post(`/api/pcidss/assessments/${assessmentId}/cde-assets`, data, token || '');
      fetchAssets();
      setShowAddModal(false);
    } catch (error) {
      console.error('Error creating asset:', error);
    }
  };

  if (loading) {
    return <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-foreground">Cardholder Data Environment Assets</h3>
        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          Add Asset
        </button>
      </div>

      {assets.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center">
          <Server className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No CDE assets defined yet.</p>
          <button
            onClick={() => setShowAddModal(true)}
            className="mt-4 text-primary hover:underline"
          >
            Add your first asset
          </button>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg divide-y divide-border">
          {assets.map((asset) => (
            <div key={asset.id} className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-foreground">{asset.assetName}</p>
                  <p className="text-sm text-muted-foreground">{asset.assetType} • {asset.hostname || asset.ipAddress || 'N/A'}</p>
                </div>
                <span className={`px-2.5 py-1 rounded text-xs font-medium ${
                  asset.inScope ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-800'
                }`}>
                  {asset.inScope ? 'In Scope' : 'Out of Scope'}
                </span>
              </div>
              {asset.description && (
                <p className="mt-2 text-sm text-muted-foreground">{asset.description}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {showAddModal && (
        <AddCdeAssetModal
          onClose={() => setShowAddModal(false)}
          onSave={createAsset}
        />
      )}
    </div>
  );
}

// Add CDE Asset Modal
function AddCdeAssetModal({
  onClose,
  onSave
}: {
  onClose: () => void;
  onSave: (data: any) => void;
}) {
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState('server');
  const [description, setDescription] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [hostname, setHostname] = useState('');
  const [location, setLocation] = useState('');
  const [inScope, setInScope] = useState(true);
  const [scopeJustification, setScopeJustification] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onSave({
      assetName,
      assetType,
      description,
      ipAddress,
      hostname,
      location,
      inScope,
      scopeJustification: !inScope ? scopeJustification : null,
      dataTypes: []
    });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-card border border-border rounded-lg p-6 max-w-lg w-full mx-4">
        <h3 className="text-lg font-semibold text-foreground mb-4">Add CDE Asset</h3>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Asset Name *</label>
            <input
              type="text"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              placeholder="e.g., Payment Processing Server"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Asset Type</label>
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
            >
              <option value="server">Server</option>
              <option value="database">Database</option>
              <option value="application">Application</option>
              <option value="network_device">Network Device</option>
              <option value="workstation">Workstation</option>
              <option value="pos_terminal">POS Terminal</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">IP Address</label>
              <input
                type="text"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
                placeholder="192.168.1.100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Hostname</label>
              <input
                type="text"
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
                placeholder="pci-server-01"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              placeholder="e.g., Data Center Rack A1"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="inScope"
              checked={inScope}
              onChange={(e) => setInScope(e.target.checked)}
              className="rounded border-border"
            />
            <label htmlFor="inScope" className="text-sm text-foreground">In CDE Scope</label>
          </div>

          {!inScope && (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Out of Scope Justification</label>
              <textarea
                value={scopeJustification}
                onChange={(e) => setScopeJustification(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
                placeholder="Explain why this asset is out of scope..."
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 border border-border rounded-lg hover:bg-accent">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving || !assetName}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Add Asset'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Network Segmentation Section
function NetworkSegmentationSection({ assessmentId }: { assessmentId: string }) {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [segments, setSegments] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    fetchSegments();
  }, [assessmentId]);

  const fetchSegments = async () => {
    try {
      const response = await api.get(`/api/pcidss/assessments/${assessmentId}/network-segments`, token || '');
      setSegments(response);
    } catch (error) {
      console.error('Error fetching network segments:', error);
    } finally {
      setLoading(false);
    }
  };

  const createSegment = async (data: any) => {
    try {
      await api.post(`/api/pcidss/assessments/${assessmentId}/network-segments`, data, token || '');
      fetchSegments();
      setShowAddModal(false);
    } catch (error) {
      console.error('Error creating segment:', error);
    }
  };

  if (loading) {
    return <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-foreground">Network Segmentation</h3>
        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          Add Segment
        </button>
      </div>

      {segments.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center">
          <Network className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No network segments documented yet.</p>
          <button
            onClick={() => setShowAddModal(true)}
            className="mt-4 text-primary hover:underline"
          >
            Document your first segment
          </button>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg divide-y divide-border">
          {segments.map((segment) => (
            <div key={segment.id} className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-foreground">{segment.segmentName}</p>
                  <p className="text-sm text-muted-foreground">
                    {segment.segmentType} • {segment.subnetRange || segment.vlanId || 'N/A'}
                  </p>
                </div>
                <span className={`px-2.5 py-1 rounded text-xs font-medium ${
                  segment.isCde ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'
                }`}>
                  {segment.isCde ? 'CDE' : 'Non-CDE'}
                </span>
              </div>
              {segment.description && (
                <p className="mt-2 text-sm text-muted-foreground">{segment.description}</p>
              )}
              {segment.penetrationTestDate && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Last pen test: {new Date(segment.penetrationTestDate).toLocaleDateString()}
                  {segment.penetrationTestResult && ` - ${segment.penetrationTestResult}`}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {showAddModal && (
        <AddNetworkSegmentModal
          onClose={() => setShowAddModal(false)}
          onSave={createSegment}
        />
      )}
    </div>
  );
}

// Add Network Segment Modal
function AddNetworkSegmentModal({
  onClose,
  onSave
}: {
  onClose: () => void;
  onSave: (data: any) => void;
}) {
  const [segmentName, setSegmentName] = useState('');
  const [segmentType, setSegmentType] = useState('vlan');
  const [description, setDescription] = useState('');
  const [vlanId, setVlanId] = useState('');
  const [subnetRange, setSubnetRange] = useState('');
  const [isCde, setIsCde] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onSave({
      segmentName,
      segmentType,
      description,
      vlanId,
      subnetRange,
      isCde
    });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-card border border-border rounded-lg p-6 max-w-lg w-full mx-4">
        <h3 className="text-lg font-semibold text-foreground mb-4">Add Network Segment</h3>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Segment Name *</label>
            <input
              type="text"
              value={segmentName}
              onChange={(e) => setSegmentName(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              placeholder="e.g., CDE Production Network"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Segment Type</label>
            <select
              value={segmentType}
              onChange={(e) => setSegmentType(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
            >
              <option value="vlan">VLAN</option>
              <option value="subnet">Subnet</option>
              <option value="dmz">DMZ</option>
              <option value="firewall_zone">Firewall Zone</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">VLAN ID</label>
              <input
                type="text"
                value={vlanId}
                onChange={(e) => setVlanId(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
                placeholder="100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Subnet Range</label>
              <input
                type="text"
                value={subnetRange}
                onChange={(e) => setSubnetRange(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
                placeholder="10.0.1.0/24"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isCde"
              checked={isCde}
              onChange={(e) => setIsCde(e.target.checked)}
              className="rounded border-border"
            />
            <label htmlFor="isCde" className="text-sm text-foreground">Part of Cardholder Data Environment (CDE)</label>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 border border-border rounded-lg hover:bg-accent">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving || !segmentName}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Add Segment'}
          </button>
        </div>
      </div>
    </div>
  );
}

// AOC Section
function AocSection({ assessmentId }: { assessmentId: string }) {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [aoc, setAoc] = useState<any>(null);
  const [showEditModal, setShowEditModal] = useState(false);

  useEffect(() => {
    fetchAoc();
  }, [assessmentId]);

  const fetchAoc = async () => {
    try {
      const response = await api.get(`/api/pcidss/assessments/${assessmentId}/aoc`, token || '');
      setAoc(response);
    } catch {
      setAoc(null);
    } finally {
      setLoading(false);
    }
  };

  const saveAoc = async (data: any) => {
    try {
      await api.post(`/api/pcidss/assessments/${assessmentId}/aoc`, data, token || '');
      fetchAoc();
      setShowEditModal(false);
    } catch (error) {
      console.error('Error saving AOC:', error);
    }
  };

  const signAoc = async () => {
    if (!window.confirm('Are you sure you want to sign the AOC? This will complete the assessment.')) return;
    try {
      await api.post(`/api/pcidss/assessments/${assessmentId}/aoc/sign`, { executiveSignature: 'Digital Signature' }, token || '');
      fetchAoc();
    } catch (error) {
      console.error('Error signing AOC:', error);
    }
  };

  if (loading) {
    return <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-foreground">Attestation of Compliance (AOC)</h3>
        {!aoc ? (
          <button
            onClick={() => setShowEditModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Create AOC
          </button>
        ) : !aoc.signatureDate ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowEditModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              Edit AOC
            </button>
            <button
              onClick={signAoc}
              className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              <FileCheck className="h-4 w-4" />
              Sign AOC
            </button>
          </div>
        ) : null}
      </div>

      {!aoc ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center">
          <FileCheck className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No AOC created yet.</p>
          <p className="text-sm text-muted-foreground mt-2">Create an AOC to document your PCI DSS compliance attestation.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg p-6 space-y-4">
          {aoc.signatureDate && (
            <div className="flex items-center gap-2 text-green-600 bg-green-50 p-3 rounded-lg">
              <CheckCircle className="h-5 w-5" />
              <span>AOC signed on {new Date(aoc.signatureDate).toLocaleDateString()}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Merchant Name</p>
              <p className="font-medium text-foreground">{aoc.merchantName}</p>
            </div>
            {aoc.merchantDba && (
              <div>
                <p className="text-sm text-muted-foreground">DBA</p>
                <p className="font-medium text-foreground">{aoc.merchantDba}</p>
              </div>
            )}
            <div>
              <p className="text-sm text-muted-foreground">Address</p>
              <p className="font-medium text-foreground">{aoc.merchantAddress}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Contact</p>
              <p className="font-medium text-foreground">{aoc.merchantContact}</p>
              <p className="text-sm text-muted-foreground">{aoc.merchantEmail}</p>
            </div>
            {aoc.acquirerName && (
              <div>
                <p className="text-sm text-muted-foreground">Acquirer</p>
                <p className="font-medium text-foreground">{aoc.acquirerName}</p>
              </div>
            )}
            {aoc.transactionVolume && (
              <div>
                <p className="text-sm text-muted-foreground">Transaction Volume</p>
                <p className="font-medium text-foreground">{aoc.transactionVolume}</p>
              </div>
            )}
          </div>

          {aoc.paymentBrands && aoc.paymentBrands.length > 0 && (
            <div>
              <p className="text-sm text-muted-foreground mb-2">Payment Brands</p>
              <div className="flex flex-wrap gap-2">
                {aoc.paymentBrands.map((brand: string) => (
                  <span key={brand} className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-sm">
                    {brand}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {showEditModal && (
        <AocEditModal
          aoc={aoc}
          onClose={() => setShowEditModal(false)}
          onSave={saveAoc}
        />
      )}
    </div>
  );
}

// AOC Edit Modal
function AocEditModal({
  aoc,
  onClose,
  onSave
}: {
  aoc: any;
  onClose: () => void;
  onSave: (data: any) => void;
}) {
  const [merchantName, setMerchantName] = useState(aoc?.merchantName || '');
  const [merchantDba, setMerchantDba] = useState(aoc?.merchantDba || '');
  const [merchantAddress, setMerchantAddress] = useState(aoc?.merchantAddress || '');
  const [merchantUrl, setMerchantUrl] = useState(aoc?.merchantUrl || '');
  const [merchantContact, setMerchantContact] = useState(aoc?.merchantContact || '');
  const [merchantEmail, setMerchantEmail] = useState(aoc?.merchantEmail || '');
  const [merchantPhone, setMerchantPhone] = useState(aoc?.merchantPhone || '');
  const [acquirerName, setAcquirerName] = useState(aoc?.acquirerName || '');
  const [transactionVolume, setTransactionVolume] = useState(aoc?.transactionVolume || '');
  const [businessDescription, setBusinessDescription] = useState(aoc?.businessDescription || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onSave({
      merchantName,
      merchantDba,
      merchantAddress,
      merchantUrl,
      merchantContact,
      merchantEmail,
      merchantPhone,
      acquirerName,
      transactionVolume,
      businessDescription,
      paymentBrands: ['Visa', 'Mastercard'],
      serviceProviders: []
    });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-card border border-border rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold text-foreground mb-4">
          {aoc ? 'Edit' : 'Create'} Attestation of Compliance
        </h3>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Merchant Name *</label>
              <input
                type="text"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">DBA (if different)</label>
              <input
                type="text"
                value={merchantDba}
                onChange={(e) => setMerchantDba(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Business Address *</label>
            <input
              type="text"
              value={merchantAddress}
              onChange={(e) => setMerchantAddress(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Website URL</label>
            <input
              type="url"
              value={merchantUrl}
              onChange={(e) => setMerchantUrl(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              placeholder="https://"
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Contact Name *</label>
              <input
                type="text"
                value={merchantContact}
                onChange={(e) => setMerchantContact(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Email *</label>
              <input
                type="email"
                value={merchantEmail}
                onChange={(e) => setMerchantEmail(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Phone</label>
              <input
                type="tel"
                value={merchantPhone}
                onChange={(e) => setMerchantPhone(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Acquiring Bank</label>
              <input
                type="text"
                value={acquirerName}
                onChange={(e) => setAcquirerName(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Annual Transaction Volume</label>
              <input
                type="text"
                value={transactionVolume}
                onChange={(e) => setTransactionVolume(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
                placeholder="e.g., 1-6 million"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Business Description</label>
            <textarea
              value={businessDescription}
              onChange={(e) => setBusinessDescription(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              placeholder="Brief description of your business and how you process cardholder data..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 border border-border rounded-lg hover:bg-accent">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving || !merchantName || !merchantAddress || !merchantContact || !merchantEmail}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save AOC'}
          </button>
        </div>
      </div>
    </div>
  );
}

// SAQ Wizard Section
function SaqWizardSection({ onAssessmentCreated }: { onAssessmentCreated: () => void }) {
  const { token } = useAuth();
  const [step, setStep] = useState<'questions' | 'recommendation' | 'create'>('questions');
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [questions, setQuestions] = useState<any[]>([]);
  const [saqTypes, setSaqTypes] = useState<any[]>([]);
  const [recommendation, setRecommendation] = useState<any>(null);
  const [selectedSaqType, setSelectedSaqType] = useState<string>('');
  const [assessmentYear, setAssessmentYear] = useState(new Date().getFullYear());
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetchWizard();
  }, []);

  const fetchWizard = async () => {
    try {
      const response = await api.get('/api/pcidss/saq-wizard', token || '');
      setQuestions(response.questions || []);
      setSaqTypes(response.saqTypes || []);
    } catch (error) {
      console.error('Error fetching SAQ wizard:', error);
    }
  };

  const getRecommendation = async () => {
    try {
      const response = await api.post('/api/pcidss/saq-wizard/recommend', answers, token || '');
      setRecommendation(response);
      setSelectedSaqType(response.recommendation);
      setStep('recommendation');
    } catch (error) {
      console.error('Error getting recommendation:', error);
    }
  };

  const createAssessment = async () => {
    setCreating(true);
    try {
      await api.post('/api/pcidss/assessments', {
        assessmentYear,
        saqType: selectedSaqType,
        startDate
      }, token || '');
      onAssessmentCreated();
    } catch (error) {
      console.error('Error creating assessment:', error);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      {step === 'questions' && (
        <div className="bg-card border border-border rounded-lg p-6">
          <h3 className="text-lg font-semibold text-foreground mb-2">SAQ Type Questionnaire</h3>
          <p className="text-muted-foreground mb-6">
            Answer these questions to determine which Self-Assessment Questionnaire (SAQ) type applies to your organization.
          </p>

          <div className="space-y-4">
            {questions.map((q) => (
              <div key={q.id} className="flex items-start gap-3 p-3 bg-accent/50 rounded-lg">
                <input
                  type="checkbox"
                  id={q.id}
                  checked={answers[q.id] || false}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.checked })}
                  className="mt-1 rounded border-border"
                />
                <label htmlFor={q.id} className="text-sm text-foreground cursor-pointer">{q.question}</label>
              </div>
            ))}
          </div>

          <div className="flex justify-end mt-6">
            <button
              onClick={getRecommendation}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
            >
              Get Recommendation
            </button>
          </div>
        </div>
      )}

      {step === 'recommendation' && recommendation && (
        <div className="bg-card border border-border rounded-lg p-6">
          <h3 className="text-lg font-semibold text-foreground mb-2">Recommended SAQ Type</h3>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div className="flex items-center gap-2 mb-2">
              <CreditCard className="h-5 w-5 text-blue-600" />
              <span className="font-semibold text-blue-900">
                {SAQ_TYPE_LABELS[recommendation.recommendation] || recommendation.recommendation}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded ${
                recommendation.confidence === 'high' ? 'bg-green-100 text-green-800' :
                recommendation.confidence === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                'bg-gray-100 text-gray-800'
              }`}>
                {recommendation.confidence} confidence
              </span>
            </div>
            <ul className="list-disc list-inside text-sm text-blue-800">
              {recommendation.reasoning.map((reason: string, idx: number) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-foreground mb-2">
              Select SAQ Type (or change if needed)
            </label>
            <select
              value={selectedSaqType}
              onChange={(e) => setSelectedSaqType(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
            >
              {saqTypes.map((saq) => (
                <option key={saq.type} value={saq.type}>
                  {saq.name} - {saq.description.substring(0, 50)}...
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-between mt-6">
            <button
              onClick={() => setStep('questions')}
              className="px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              Back to Questions
            </button>
            <button
              onClick={() => setStep('create')}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {step === 'create' && (
        <div className="bg-card border border-border rounded-lg p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">Create Assessment</h3>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">SAQ Type</label>
              <p className="text-foreground">{SAQ_TYPE_LABELS[selectedSaqType] || selectedSaqType}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Assessment Year</label>
              <input
                type="number"
                value={assessmentYear}
                onChange={(e) => setAssessmentYear(parseInt(e.target.value))}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
                min={2020}
                max={2030}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground"
              />
            </div>
          </div>

          <div className="flex justify-between mt-6">
            <button
              onClick={() => setStep('recommendation')}
              className="px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              Back
            </button>
            <button
              onClick={createAssessment}
              disabled={creating}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Assessment'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// No Assessment Placeholder
function NoAssessmentPlaceholder({ onStartAssessment }: { onStartAssessment: () => void }) {
  return (
    <div className="bg-card border border-border rounded-lg p-8 text-center">
      <Shield className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
      <h3 className="font-semibold text-foreground mb-2">No Active Assessment</h3>
      <p className="text-muted-foreground mb-4">
        Start a new PCI-DSS assessment to begin tracking compliance requirements.
      </p>
      <button
        onClick={onStartAssessment}
        className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
      >
        <Plus className="h-4 w-4" />
        Start Assessment
      </button>
    </div>
  );
}
