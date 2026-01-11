import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface RemediationPlan {
  id: string;
  title: string;
  description: string;
  priority: string;
  effortEstimate: string;
  estimatedHours: number | null;
  status: string;
  aiGenerated: boolean;
  aiConfidence: number | null;
  aiReasoning: string | null;
  implementationSteps: string[];
  resources: string[];
  dueDate: string | null;
  acceptedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  effectivenessScore: number | null;
  effectivenessNotes: string | null;
  createdAt: string;
  audit?: { name: string; id: string } | null;
  risk?: { title: string; id: string } | null;
  prediction?: { title: string; id: string } | null;
  control?: { name: string; code: string } | null;
  assignedTo?: { fullName: string } | null;
  acceptedBy?: { fullName: string } | null;
  completedBy?: { fullName: string } | null;
}

interface EffectivenessData {
  week: string;
  plansClosed: number;
  avgScore: number;
  risksReduced: number;
}

const priorityColors = {
  critical: 'bg-red-100 text-red-700 border-red-200',
  high: 'bg-orange-100 text-orange-700 border-orange-200',
  medium: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  low: 'bg-blue-100 text-blue-700 border-blue-200',
};

const statusColors = {
  proposed: 'bg-gray-100 text-gray-700',
  accepted: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-indigo-100 text-indigo-700',
  completed: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  deferred: 'bg-yellow-100 text-yellow-700',
};

const effortLabels = {
  small: '1-4 hours',
  medium: '1-2 days',
  large: '3-5 days',
  xlarge: '1-2 weeks',
};

const effortIcons = {
  small: '1-4h',
  medium: '1-2d',
  large: '3-5d',
  xlarge: '1-2w',
};

export function Remediation() {
  const { token, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [plans, setPlans] = useState<RemediationPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<RemediationPlan | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [effectiveness, setEffectiveness] = useState<EffectivenessData[]>([]);
  const [showEffectivenessModal, setShowEffectivenessModal] = useState(false);
  const [effectivenessForm, setEffectivenessForm] = useState({
    score: 80,
    notes: '',
  });

  // Filters
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [priorityFilter, setPriorityFilter] = useState(searchParams.get('priority') || 'all');
  const [sourceFilter, setSourceFilter] = useState(searchParams.get('source') || 'all');

  const fetchPlans = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (priorityFilter !== 'all') params.append('priority', priorityFilter);

      const response = await fetch(`${API_URL}/api/remediation?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        setPlans(data.plans || []);
      } else {
        setError('Failed to load remediation plans');
      }
    } catch (err) {
      setError('Failed to load remediation plans');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, priorityFilter]);

  const fetchEffectiveness = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/remediation/effectiveness`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setEffectiveness(data);
      }
    } catch (err) {
      console.error('Failed to load effectiveness data:', err);
    }
  }, [token]);

  useEffect(() => {
    fetchPlans();
    fetchEffectiveness();
  }, [fetchPlans, fetchEffectiveness]);

  // Update URL when filters change
  useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (priorityFilter !== 'all') params.set('priority', priorityFilter);
    if (sourceFilter !== 'all') params.set('source', sourceFilter);
    setSearchParams(params, { replace: true });
  }, [statusFilter, priorityFilter, sourceFilter, setSearchParams]);

  const handleAction = async (planId: string, action: string, body?: object) => {
    setActionLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_URL}/api/remediation/${planId}/${action}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      });

      if (response.ok) {
        setSuccess(`Plan ${action}ed successfully`);
        setShowDetailModal(false);
        setShowEffectivenessModal(false);
        fetchPlans();
        setTimeout(() => setSuccess(null), 3000);
      } else {
        const data = await response.json();
        setError(data.error || `Failed to ${action} plan`);
      }
    } catch (err) {
      setError(`Failed to ${action} plan`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleComplete = (plan: RemediationPlan) => {
    setSelectedPlan(plan);
    setEffectivenessForm({ score: 80, notes: '' });
    setShowEffectivenessModal(true);
  };

  const submitComplete = () => {
    if (selectedPlan) {
      handleAction(selectedPlan.id, 'complete', effectivenessForm);
    }
  };

  const filteredPlans = plans.filter((plan) => {
    if (sourceFilter === 'audit' && !plan.audit) return false;
    if (sourceFilter === 'risk' && !plan.risk) return false;
    if (sourceFilter === 'prediction' && !plan.prediction) return false;
    return true;
  });

  const canModify = user?.role !== 'viewer';

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="h-64 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Smart Remediation</h1>
            <p className="text-gray-600 mt-1">AI-powered remediation plans for compliance gaps</p>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg text-green-700">
            {success}
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{plans.length}</p>
                <p className="text-sm text-gray-500">Total Plans</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-100 rounded-lg">
                <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">
                  {plans.filter((p) => p.status === 'in_progress').length}
                </p>
                <p className="text-sm text-gray-500">In Progress</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">
                  {plans.filter((p) => p.status === 'completed').length}
                </p>
                <p className="text-sm text-gray-500">Completed</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-100 rounded-lg">
                <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">
                  {effectiveness.length > 0 ? Math.round(effectiveness[0]?.avgScore || 0) : 0}%
                </p>
                <p className="text-sm text-gray-500">Avg Effectiveness</p>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
          <div className="flex flex-wrap gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-primary focus:border-primary"
              >
                <option value="all">All Statuses</option>
                <option value="proposed">Proposed</option>
                <option value="accepted">Accepted</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="rejected">Rejected</option>
                <option value="deferred">Deferred</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-primary focus:border-primary"
              >
                <option value="all">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Source</label>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-primary focus:border-primary"
              >
                <option value="all">All Sources</option>
                <option value="audit">From Audits</option>
                <option value="risk">From Risks</option>
                <option value="prediction">From Predictions</option>
              </select>
            </div>
          </div>
        </div>

        {/* Plans List */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          {filteredPlans.length === 0 ? (
            <div className="text-center py-12">
              <svg className="w-12 h-12 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <h3 className="text-lg font-medium text-gray-900 mb-2">No remediation plans</h3>
              <p className="text-gray-500 mb-4">
                Generate remediation plans from audits, risks, or AI predictions
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Plan
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Source
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Priority
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Effort
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredPlans.map((plan) => (
                    <tr key={plan.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="flex items-start gap-3">
                          {plan.aiGenerated && (
                            <span className="flex-shrink-0 p-1 bg-purple-100 rounded" title="AI Generated">
                              <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                              </svg>
                            </span>
                          )}
                          <div>
                            <p className="font-medium text-gray-900">{plan.title}</p>
                            <p className="text-sm text-gray-500 line-clamp-1">{plan.description}</p>
                            {plan.control && (
                              <span className="text-xs text-gray-400 mt-1 inline-block">
                                Control: {plan.control.code}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {plan.audit && (
                          <Link to={`/audits/${plan.audit.id}`} className="text-sm text-primary hover:underline">
                            Audit: {plan.audit.name}
                          </Link>
                        )}
                        {plan.risk && (
                          <Link to={`/risks/${plan.risk.id}`} className="text-sm text-primary hover:underline">
                            Risk: {plan.risk.title}
                          </Link>
                        )}
                        {plan.prediction && (
                          <span className="text-sm text-gray-600">
                            Prediction: {plan.prediction.title}
                          </span>
                        )}
                        {!plan.audit && !plan.risk && !plan.prediction && (
                          <span className="text-sm text-gray-400">Manual</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded text-xs font-medium capitalize ${priorityColors[plan.priority as keyof typeof priorityColors]}`}>
                          {plan.priority}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-gray-600">
                            {effortIcons[plan.effortEstimate as keyof typeof effortIcons]}
                          </span>
                          {plan.estimatedHours && (
                            <span className="text-xs text-gray-400">
                              ({plan.estimatedHours}h)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${statusColors[plan.status as keyof typeof statusColors]}`}>
                          {plan.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setSelectedPlan(plan);
                              setShowDetailModal(true);
                            }}
                            className="text-primary hover:text-primary/80 text-sm"
                          >
                            View
                          </button>
                          {canModify && plan.status === 'proposed' && (
                            <>
                              <button
                                onClick={() => handleAction(plan.id, 'accept')}
                                disabled={actionLoading}
                                className="text-green-600 hover:text-green-700 text-sm"
                              >
                                Accept
                              </button>
                              <button
                                onClick={() => handleAction(plan.id, 'reject')}
                                disabled={actionLoading}
                                className="text-red-600 hover:text-red-700 text-sm"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {canModify && plan.status === 'accepted' && (
                            <button
                              onClick={() => handleAction(plan.id, 'start')}
                              disabled={actionLoading}
                              className="text-indigo-600 hover:text-indigo-700 text-sm"
                            >
                              Start
                            </button>
                          )}
                          {canModify && plan.status === 'in_progress' && (
                            <button
                              onClick={() => handleComplete(plan)}
                              disabled={actionLoading}
                              className="text-green-600 hover:text-green-700 text-sm"
                            >
                              Complete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Detail Modal */}
        {showDetailModal && selectedPlan && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6 border-b border-gray-200">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">{selectedPlan.title}</h2>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2 py-1 rounded text-xs font-medium capitalize ${priorityColors[selectedPlan.priority as keyof typeof priorityColors]}`}>
                        {selectedPlan.priority}
                      </span>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${statusColors[selectedPlan.status as keyof typeof statusColors]}`}>
                        {selectedPlan.status.replace('_', ' ')}
                      </span>
                      {selectedPlan.aiGenerated && (
                        <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs font-medium">
                          AI Generated ({Math.round((selectedPlan.aiConfidence || 0) * 100)}% confidence)
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => setShowDetailModal(false)}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-6">
                {/* Description */}
                <div>
                  <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Description</h3>
                  <p className="text-gray-900">{selectedPlan.description}</p>
                </div>

                {/* AI Reasoning */}
                {selectedPlan.aiReasoning && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">AI Reasoning</h3>
                    <p className="text-gray-700 text-sm bg-purple-50 p-3 rounded-lg">{selectedPlan.aiReasoning}</p>
                  </div>
                )}

                {/* Effort Estimate */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Effort Estimate</h3>
                    <p className="text-gray-900">
                      {effortLabels[selectedPlan.effortEstimate as keyof typeof effortLabels]}
                      {selectedPlan.estimatedHours && ` (${selectedPlan.estimatedHours} hours)`}
                    </p>
                  </div>
                  {selectedPlan.dueDate && (
                    <div>
                      <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Due Date</h3>
                      <p className="text-gray-900">{new Date(selectedPlan.dueDate).toLocaleDateString()}</p>
                    </div>
                  )}
                </div>

                {/* Implementation Steps */}
                {selectedPlan.implementationSteps.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Implementation Steps</h3>
                    <ol className="list-decimal list-inside space-y-2">
                      {selectedPlan.implementationSteps.map((step, idx) => (
                        <li key={idx} className="text-gray-900">{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Resources */}
                {selectedPlan.resources.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Resources Needed</h3>
                    <ul className="list-disc list-inside space-y-1">
                      {selectedPlan.resources.map((resource, idx) => (
                        <li key={idx} className="text-gray-700">{resource}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Source Info */}
                <div>
                  <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Source</h3>
                  {selectedPlan.audit && (
                    <Link to={`/audits/${selectedPlan.audit.id}`} className="text-primary hover:underline">
                      Audit: {selectedPlan.audit.name}
                    </Link>
                  )}
                  {selectedPlan.risk && (
                    <Link to={`/risks/${selectedPlan.risk.id}`} className="text-primary hover:underline">
                      Risk: {selectedPlan.risk.title}
                    </Link>
                  )}
                  {selectedPlan.control && (
                    <p className="text-gray-700 mt-1">Control: {selectedPlan.control.code} - {selectedPlan.control.name}</p>
                  )}
                </div>

                {/* Effectiveness Score (if completed) */}
                {selectedPlan.status === 'completed' && selectedPlan.effectivenessScore !== null && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Effectiveness</h3>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-3 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-green-500 rounded-full"
                          style={{ width: `${selectedPlan.effectivenessScore}%` }}
                        />
                      </div>
                      <span className="font-medium text-gray-900">{selectedPlan.effectivenessScore}%</span>
                    </div>
                    {selectedPlan.effectivenessNotes && (
                      <p className="text-gray-600 text-sm mt-2">{selectedPlan.effectivenessNotes}</p>
                    )}
                  </div>
                )}

                {/* Timeline */}
                <div>
                  <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Timeline</h3>
                  <div className="space-y-2 text-sm">
                    <p className="text-gray-600">
                      Created: {new Date(selectedPlan.createdAt).toLocaleString()}
                    </p>
                    {selectedPlan.acceptedAt && (
                      <p className="text-gray-600">
                        Accepted: {new Date(selectedPlan.acceptedAt).toLocaleString()}
                        {selectedPlan.acceptedBy && ` by ${selectedPlan.acceptedBy.fullName}`}
                      </p>
                    )}
                    {selectedPlan.startedAt && (
                      <p className="text-gray-600">
                        Started: {new Date(selectedPlan.startedAt).toLocaleString()}
                      </p>
                    )}
                    {selectedPlan.completedAt && (
                      <p className="text-gray-600">
                        Completed: {new Date(selectedPlan.completedAt).toLocaleString()}
                        {selectedPlan.completedBy && ` by ${selectedPlan.completedBy.fullName}`}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions */}
              {canModify && (
                <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
                  {selectedPlan.status === 'proposed' && (
                    <>
                      <button
                        onClick={() => handleAction(selectedPlan.id, 'defer')}
                        disabled={actionLoading}
                        className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                      >
                        Defer
                      </button>
                      <button
                        onClick={() => handleAction(selectedPlan.id, 'reject')}
                        disabled={actionLoading}
                        className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleAction(selectedPlan.id, 'accept')}
                        disabled={actionLoading}
                        className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90"
                      >
                        Accept
                      </button>
                    </>
                  )}
                  {selectedPlan.status === 'accepted' && (
                    <button
                      onClick={() => handleAction(selectedPlan.id, 'start')}
                      disabled={actionLoading}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                    >
                      Start Work
                    </button>
                  )}
                  {selectedPlan.status === 'in_progress' && (
                    <button
                      onClick={() => handleComplete(selectedPlan)}
                      disabled={actionLoading}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                    >
                      Mark Complete
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Effectiveness Modal */}
        {showEffectivenessModal && selectedPlan && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-xl font-semibold text-gray-900">Complete Remediation</h2>
                <p className="text-gray-600 mt-1">Rate the effectiveness of this remediation</p>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Effectiveness Score: {effectivenessForm.score}%
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={effectivenessForm.score}
                    onChange={(e) => setEffectivenessForm({ ...effectivenessForm, score: parseInt(e.target.value) })}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>Not Effective</span>
                    <span>Highly Effective</span>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Notes (Optional)
                  </label>
                  <textarea
                    value={effectivenessForm.notes}
                    onChange={(e) => setEffectivenessForm({ ...effectivenessForm, notes: e.target.value })}
                    rows={3}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-primary focus:border-primary"
                    placeholder="Any observations about the remediation effectiveness..."
                  />
                </div>
              </div>
              <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
                <button
                  onClick={() => setShowEffectivenessModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={submitComplete}
                  disabled={actionLoading}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  {actionLoading ? 'Completing...' : 'Complete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Remediation;
