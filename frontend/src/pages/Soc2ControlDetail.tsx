import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import {
  Shield,
  ChevronLeft,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  FileText,
  Plus,
  RefreshCw,
  Upload,
  Play,
  BarChart3,
  Server,
  Lock,
  Database,
  Eye
} from 'lucide-react';

interface Control {
  id: string;
  trustServiceCategory: string;
  criteriaCode: string;
  controlId: string;
  title: string;
  description: string;
  objectives: string[];
  testProcedures: string[];
  evidenceRequirements: string[];
  evidenceFrequency: string;
  status: string;
  implementationNotes: string;
  ownerId: string | null;
  lastTestedAt: string | null;
  lastTestResult: string | null;
  nextTestDueAt: string | null;
  riskLevel: string;
  evidenceRecords: Evidence[];
  testResults: TestExecution[];
  gaps: Gap[];
}

interface Evidence {
  id: string;
  title: string;
  description: string;
  evidenceType: string;
  collectionMethod: string;
  frequency: string;
  collectedAt: string;
  validFrom: string;
  validUntil: string | null;
  isAutomated: boolean;
  automationSource: string | null;
  reviewedAt: string | null;
}

interface TestExecution {
  id: string;
  testName: string;
  testProcedure: string;
  testType: string;
  result: string;
  sampleSize: number | null;
  populationSize: number | null;
  exceptionCount: number;
  findings: string | null;
  recommendations: string | null;
  testedAt: string;
  reviewStatus: string;
}

interface Gap {
  id: string;
  title: string;
  description: string;
  gapType: string;
  severity: string;
  status: string;
  remediationPlan: string | null;
  dueDate: string | null;
  createdAt: string;
}

const CATEGORY_INFO: Record<string, { name: string; icon: any; color: string }> = {
  security: { name: 'Security', icon: Shield, color: 'text-blue-600 bg-blue-100' },
  availability: { name: 'Availability', icon: Server, color: 'text-green-600 bg-green-100' },
  processing_integrity: { name: 'Processing Integrity', icon: Database, color: 'text-purple-600 bg-purple-100' },
  confidentiality: { name: 'Confidentiality', icon: Lock, color: 'text-orange-600 bg-orange-100' },
  privacy: { name: 'Privacy', icon: Eye, color: 'text-pink-600 bg-pink-100' }
};

const STATUS_BADGES: Record<string, { label: string; color: string }> = {
  not_implemented: { label: 'Not Implemented', color: 'bg-gray-100 text-gray-700' },
  partially_implemented: { label: 'Partial', color: 'bg-yellow-100 text-yellow-700' },
  implemented: { label: 'Implemented', color: 'bg-blue-100 text-blue-700' },
  tested: { label: 'Tested', color: 'bg-green-100 text-green-700' },
  deficient: { label: 'Deficient', color: 'bg-red-100 text-red-700' }
};

export function Soc2ControlDetail() {
  const { token } = useAuth();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [control, setControl] = useState<Control | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'evidence' | 'tests' | 'gaps'>('overview');
  const [showTestModal, setShowTestModal] = useState(false);
  const [showEvidenceModal, setShowEvidenceModal] = useState(false);
  const [showGapModal, setShowGapModal] = useState(false);

  useEffect(() => {
    if (id) {
      fetchControl();
    }
  }, [id]);

  const fetchControl = async () => {
    try {
      const response = await api.get(`/api/soc2/controls/${id}`, token || '');
      setControl(response.data);
    } catch (error) {
      console.error('Error fetching control:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    try {
      await api.put(`/api/soc2/controls/${id}`, { status: newStatus }, token || '');
      await fetchControl();
    } catch (error) {
      console.error('Error updating status:', error);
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

  if (!control) {
    return (
      <Layout>
        <div className="text-center py-12">
          <h2 className="text-xl font-semibold text-foreground">Control not found</h2>
          <button
            onClick={() => navigate('/soc2')}
            className="mt-4 text-primary hover:underline"
          >
            Return to SOC 2 Dashboard
          </button>
        </div>
      </Layout>
    );
  }

  const categoryInfo = CATEGORY_INFO[control.trustServiceCategory];
  const statusBadge = STATUS_BADGES[control.status];
  const CategoryIcon = categoryInfo?.icon || Shield;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-4">
            <button
              onClick={() => navigate('/soc2')}
              className="p-2 hover:bg-accent rounded-lg transition-colors"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xl font-bold">{control.criteriaCode}</span>
                <span className={`px-3 py-1 rounded-full text-sm ${statusBadge?.color || 'bg-gray-100'}`}>
                  {statusBadge?.label || control.status}
                </span>
                {categoryInfo && (
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs ${categoryInfo.color}`}>
                    <CategoryIcon className="h-3 w-3" />
                    {categoryInfo.name}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-bold text-foreground mt-2">{control.title}</h1>
              {control.description && (
                <p className="text-muted-foreground mt-1 max-w-2xl">{control.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={control.status}
              onChange={(e) => handleStatusUpdate(e.target.value)}
              className="px-4 py-2 border border-border rounded-lg bg-background"
            >
              <option value="not_implemented">Not Implemented</option>
              <option value="partially_implemented">Partially Implemented</option>
              <option value="implemented">Implemented</option>
              <option value="tested">Tested</option>
              <option value="deficient">Deficient</option>
            </select>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-card border border-border rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Evidence Records</p>
                <p className="text-2xl font-bold">{control.evidenceRecords.length}</p>
              </div>
              <FileText className="h-8 w-8 text-blue-600" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Test Executions</p>
                <p className="text-2xl font-bold">{control.testResults.length}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Open Gaps</p>
                <p className="text-2xl font-bold">{control.gaps.length}</p>
              </div>
              <AlertTriangle className="h-8 w-8 text-yellow-600" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Last Tested</p>
                <p className="text-lg font-bold">
                  {control.lastTestedAt
                    ? new Date(control.lastTestedAt).toLocaleDateString()
                    : 'Never'}
                </p>
              </div>
              <Clock className="h-8 w-8 text-purple-600" />
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-border">
          <nav className="flex gap-4">
            {[
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'evidence', label: 'Evidence', icon: FileText },
              { id: 'tests', label: 'Tests', icon: CheckCircle },
              { id: 'gaps', label: 'Gaps', icon: AlertTriangle }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
                {tab.id === 'gaps' && control.gaps.length > 0 && (
                  <span className="ml-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs">
                    {control.gaps.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Control Details */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Control Details</h3>
              <dl className="space-y-4">
                <div>
                  <dt className="text-sm text-muted-foreground">Control ID</dt>
                  <dd className="font-mono">{control.controlId}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Risk Level</dt>
                  <dd>
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      control.riskLevel === 'high' ? 'bg-red-100 text-red-700' :
                      control.riskLevel === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                      'bg-green-100 text-green-700'
                    }`}>
                      {control.riskLevel}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Evidence Frequency</dt>
                  <dd className="capitalize">{control.evidenceFrequency}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Next Test Due</dt>
                  <dd>
                    {control.nextTestDueAt
                      ? new Date(control.nextTestDueAt).toLocaleDateString()
                      : 'Not scheduled'}
                  </dd>
                </div>
                {control.implementationNotes && (
                  <div>
                    <dt className="text-sm text-muted-foreground">Implementation Notes</dt>
                    <dd className="text-sm">{control.implementationNotes}</dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Test Procedures */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Test Procedures</h3>
              {Array.isArray(control.testProcedures) && control.testProcedures.length > 0 ? (
                <ol className="list-decimal list-inside space-y-2">
                  {control.testProcedures.map((procedure, index) => (
                    <li key={index} className="text-sm">{procedure}</li>
                  ))}
                </ol>
              ) : (
                <p className="text-muted-foreground text-sm">No test procedures defined</p>
              )}
            </div>

            {/* Evidence Requirements */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Evidence Requirements</h3>
              {Array.isArray(control.evidenceRequirements) && control.evidenceRequirements.length > 0 ? (
                <ul className="list-disc list-inside space-y-2">
                  {control.evidenceRequirements.map((req, index) => (
                    <li key={index} className="text-sm">{req}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">No specific evidence requirements</p>
              )}
            </div>

            {/* Control Objectives */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Control Objectives</h3>
              {Array.isArray(control.objectives) && control.objectives.length > 0 ? (
                <ul className="list-disc list-inside space-y-2">
                  {control.objectives.map((objective, index) => (
                    <li key={index} className="text-sm">{objective}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">No objectives defined</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'evidence' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => setShowEvidenceModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                Add Evidence
              </button>
            </div>
            {control.evidenceRecords.length === 0 ? (
              <div className="bg-card border border-border rounded-lg p-8 text-center">
                <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No Evidence Collected</h3>
                <p className="text-muted-foreground mb-4">Start collecting evidence for this control.</p>
                <button
                  onClick={() => setShowEvidenceModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
                >
                  <Upload className="h-4 w-4" />
                  Upload Evidence
                </button>
              </div>
            ) : (
              <div className="bg-card border border-border rounded-lg overflow-hidden">
                <table className="w-full">
                  <thead className="bg-accent/50">
                    <tr>
                      <th className="text-left px-4 py-3 text-sm font-medium">Title</th>
                      <th className="text-left px-4 py-3 text-sm font-medium">Type</th>
                      <th className="text-left px-4 py-3 text-sm font-medium">Collection</th>
                      <th className="text-left px-4 py-3 text-sm font-medium">Collected</th>
                      <th className="text-left px-4 py-3 text-sm font-medium">Valid Until</th>
                      <th className="text-left px-4 py-3 text-sm font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {control.evidenceRecords.map((evidence) => (
                      <tr key={evidence.id} className="hover:bg-accent/30">
                        <td className="px-4 py-3">
                          <p className="font-medium">{evidence.title}</p>
                          {evidence.description && (
                            <p className="text-sm text-muted-foreground line-clamp-1">
                              {evidence.description}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 capitalize">{evidence.evidenceType}</td>
                        <td className="px-4 py-3">
                          {evidence.isAutomated ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs">
                              <RefreshCw className="h-3 w-3" />
                              Automated
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-sm">Manual</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {new Date(evidence.collectedAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {evidence.validUntil
                            ? new Date(evidence.validUntil).toLocaleDateString()
                            : '-'}
                        </td>
                        <td className="px-4 py-3">
                          {evidence.reviewedAt ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs">
                              <CheckCircle className="h-3 w-3" />
                              Reviewed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-1 bg-yellow-100 text-yellow-700 rounded-full text-xs">
                              <Clock className="h-3 w-3" />
                              Pending Review
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'tests' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => setShowTestModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
              >
                <Play className="h-4 w-4" />
                Run Test
              </button>
            </div>
            {control.testResults.length === 0 ? (
              <div className="bg-card border border-border rounded-lg p-8 text-center">
                <CheckCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No Tests Executed</h3>
                <p className="text-muted-foreground mb-4">Execute a test to validate this control.</p>
                <button
                  onClick={() => setShowTestModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
                >
                  <Play className="h-4 w-4" />
                  Run First Test
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {control.testResults.map((test) => (
                  <div
                    key={test.id}
                    className={`bg-card border rounded-lg p-6 ${
                      test.result === 'passed' ? 'border-green-200' :
                      test.result === 'failed' ? 'border-red-200' :
                      'border-yellow-200'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-4">
                        {test.result === 'passed' ? (
                          <CheckCircle className="h-6 w-6 text-green-600 mt-1" />
                        ) : test.result === 'failed' ? (
                          <XCircle className="h-6 w-6 text-red-600 mt-1" />
                        ) : (
                          <AlertTriangle className="h-6 w-6 text-yellow-600 mt-1" />
                        )}
                        <div>
                          <h4 className="font-medium">{test.testName}</h4>
                          <p className="text-sm text-muted-foreground capitalize">
                            {test.testType} • {new Date(test.testedAt).toLocaleString()}
                          </p>
                          {test.testProcedure && (
                            <p className="text-sm mt-2">{test.testProcedure}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`px-3 py-1 rounded-full text-sm ${
                          test.result === 'passed' ? 'bg-green-100 text-green-700' :
                          test.result === 'failed' ? 'bg-red-100 text-red-700' :
                          'bg-yellow-100 text-yellow-700'
                        }`}>
                          {test.result.replace('_', ' ')}
                        </span>
                        {test.sampleSize && test.populationSize && (
                          <p className="text-sm text-muted-foreground mt-2">
                            Sample: {test.sampleSize} / {test.populationSize}
                          </p>
                        )}
                        {test.exceptionCount > 0 && (
                          <p className="text-sm text-red-600 mt-1">
                            {test.exceptionCount} exception(s)
                          </p>
                        )}
                      </div>
                    </div>
                    {test.findings && (
                      <div className="mt-4 p-3 bg-accent/50 rounded-lg">
                        <p className="text-sm font-medium">Findings:</p>
                        <p className="text-sm text-muted-foreground">{test.findings}</p>
                      </div>
                    )}
                    {test.recommendations && (
                      <div className="mt-2 p-3 bg-blue-50 rounded-lg">
                        <p className="text-sm font-medium text-blue-700">Recommendations:</p>
                        <p className="text-sm text-blue-600">{test.recommendations}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'gaps' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => setShowGapModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                Add Gap
              </button>
            </div>
            {control.gaps.length === 0 ? (
              <div className="bg-card border border-border rounded-lg p-8 text-center">
                <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No Open Gaps</h3>
                <p className="text-muted-foreground">This control has no identified gaps.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {control.gaps.map((gap) => (
                  <div
                    key={gap.id}
                    className={`bg-card border rounded-lg p-6 ${
                      gap.severity === 'high' ? 'border-red-200' :
                      gap.severity === 'medium' ? 'border-yellow-200' :
                      'border-green-200'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`px-2 py-1 rounded-full text-xs ${
                            gap.status === 'open' ? 'bg-red-100 text-red-700' :
                            gap.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
                            gap.status === 'remediated' ? 'bg-green-100 text-green-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {gap.status.replace('_', ' ')}
                          </span>
                          <span className={`px-2 py-1 rounded-full text-xs ${
                            gap.severity === 'high' ? 'bg-red-100 text-red-700' :
                            gap.severity === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-green-100 text-green-700'
                          }`}>
                            {gap.severity} severity
                          </span>
                          <span className="text-xs text-muted-foreground capitalize">
                            {gap.gapType.replace('_', ' ')}
                          </span>
                        </div>
                        <h4 className="font-medium text-lg">{gap.title}</h4>
                        <p className="text-muted-foreground mt-1">{gap.description}</p>
                        {gap.remediationPlan && (
                          <div className="mt-3 p-3 bg-accent/50 rounded-lg">
                            <p className="text-sm font-medium">Remediation Plan:</p>
                            <p className="text-sm text-muted-foreground">{gap.remediationPlan}</p>
                          </div>
                        )}
                      </div>
                      <div className="text-right text-sm text-muted-foreground">
                        {gap.dueDate && (
                          <p>Due: {new Date(gap.dueDate).toLocaleDateString()}</p>
                        )}
                        <p>Created: {new Date(gap.createdAt).toLocaleDateString()}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Test Modal */}
        {showTestModal && (
          <TestModal
            controlId={control.id}
            onClose={() => setShowTestModal(false)}
            onSuccess={() => {
              setShowTestModal(false);
              fetchControl();
            }}
          />
        )}

        {/* Evidence Modal */}
        {showEvidenceModal && (
          <EvidenceModal
            controlId={control.id}
            onClose={() => setShowEvidenceModal(false)}
            onSuccess={() => {
              setShowEvidenceModal(false);
              fetchControl();
            }}
          />
        )}

        {/* Gap Modal */}
        {showGapModal && (
          <GapModal
            controlId={control.id}
            onClose={() => setShowGapModal(false)}
            onSuccess={() => {
              setShowGapModal(false);
              fetchControl();
            }}
          />
        )}
      </div>
    </Layout>
  );
}

// Test Modal Component
function TestModal({ controlId, onClose, onSuccess }: { controlId: string; onClose: () => void; onSuccess: () => void }) {
  const { token } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    testName: '',
    testProcedure: '',
    testType: 'inspection',
    result: 'passed',
    sampleSize: '',
    populationSize: '',
    exceptionCount: '0',
    findings: '',
    recommendations: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post(`/api/soc2/controls/${controlId}/tests`, {
        ...formData,
        sampleSize: formData.sampleSize ? parseInt(formData.sampleSize) : null,
        populationSize: formData.populationSize ? parseInt(formData.populationSize) : null,
        exceptionCount: parseInt(formData.exceptionCount) || 0
      }, token || '');
      onSuccess();
    } catch (error) {
      console.error('Error creating test:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background rounded-lg p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-bold mb-4">Execute Control Test</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Test Name *</label>
            <input
              type="text"
              value={formData.testName}
              onChange={(e) => setFormData({ ...formData, testName: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Test Type</label>
            <select
              value={formData.testType}
              onChange={(e) => setFormData({ ...formData, testType: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
            >
              <option value="inquiry">Inquiry</option>
              <option value="observation">Observation</option>
              <option value="inspection">Inspection</option>
              <option value="reperformance">Reperformance</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Test Procedure</label>
            <textarea
              value={formData.testProcedure}
              onChange={(e) => setFormData({ ...formData, testProcedure: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={3}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Result *</label>
            <select
              value={formData.result}
              onChange={(e) => setFormData({ ...formData, result: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            >
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
              <option value="exception_noted">Exception Noted</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Sample Size</label>
              <input
                type="number"
                value={formData.sampleSize}
                onChange={(e) => setFormData({ ...formData, sampleSize: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Population Size</label>
              <input
                type="number"
                value={formData.populationSize}
                onChange={(e) => setFormData({ ...formData, populationSize: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Exceptions</label>
              <input
                type="number"
                value={formData.exceptionCount}
                onChange={(e) => setFormData({ ...formData, exceptionCount: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Findings</label>
            <textarea
              value={formData.findings}
              onChange={(e) => setFormData({ ...formData, findings: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={3}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Recommendations</label>
            <textarea
              value={formData.recommendations}
              onChange={(e) => setFormData({ ...formData, recommendations: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={3}
            />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Test Result'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Evidence Modal Component
function EvidenceModal({ controlId, onClose, onSuccess }: { controlId: string; onClose: () => void; onSuccess: () => void }) {
  const { token } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    evidenceType: 'document',
    collectionMethod: 'manual',
    frequency: 'monthly'
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post(`/api/soc2/controls/${controlId}/evidence`, formData, token || '');
      onSuccess();
    } catch (error) {
      console.error('Error creating evidence:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background rounded-lg p-6 w-full max-w-lg">
        <h2 className="text-xl font-bold mb-4">Add Evidence Record</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Title *</label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={3}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Evidence Type</label>
              <select
                value={formData.evidenceType}
                onChange={(e) => setFormData({ ...formData, evidenceType: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              >
                <option value="document">Document</option>
                <option value="screenshot">Screenshot</option>
                <option value="log">Log File</option>
                <option value="report">Report</option>
                <option value="policy">Policy</option>
                <option value="configuration">Configuration</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Collection Method</label>
              <select
                value={formData.collectionMethod}
                onChange={(e) => setFormData({ ...formData, collectionMethod: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              >
                <option value="manual">Manual</option>
                <option value="automated">Automated</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Frequency</label>
            <select
              value={formData.frequency}
              onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
            >
              <option value="continuous">Continuous</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annually">Annually</option>
              <option value="on_demand">On Demand</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Add Evidence'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Gap Modal Component
function GapModal({ controlId, onClose, onSuccess }: { controlId: string; onClose: () => void; onSuccess: () => void }) {
  const { token } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    gapType: 'operating_effectiveness',
    severity: 'medium',
    remediationPlan: '',
    dueDate: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/api/soc2/gaps', {
        soc2ControlId: controlId,
        ...formData,
        dueDate: formData.dueDate || null
      }, token || '');
      onSuccess();
    } catch (error) {
      console.error('Error creating gap:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background rounded-lg p-6 w-full max-w-lg">
        <h2 className="text-xl font-bold mb-4">Add Gap</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Title *</label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description *</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={3}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Gap Type</label>
              <select
                value={formData.gapType}
                onChange={(e) => setFormData({ ...formData, gapType: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              >
                <option value="design">Design</option>
                <option value="operating_effectiveness">Operating Effectiveness</option>
                <option value="documentation">Documentation</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Severity</label>
              <select
                value={formData.severity}
                onChange={(e) => setFormData({ ...formData, severity: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Remediation Plan</label>
            <textarea
              value={formData.remediationPlan}
              onChange={(e) => setFormData({ ...formData, remediationPlan: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={3}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Due Date</label>
            <input
              type="date"
              value={formData.dueDate}
              onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Add Gap'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default Soc2ControlDetail;
