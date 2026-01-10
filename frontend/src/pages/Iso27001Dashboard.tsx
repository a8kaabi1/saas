import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// API helper
const api = {
  get: async (url: string, token: string) => {
    const res = await fetch(`${API_URL}/api${url}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) throw new Error('API error');
    return res.json();
  },
  post: async (url: string, data: any, token: string) => {
    const res = await fetch(`${API_URL}/api${url}`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error('API error');
    return res.json();
  },
  put: async (url: string, data: any, token: string) => {
    const res = await fetch(`${API_URL}/api${url}`, {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error('API error');
    return res.json();
  },
  delete: async (url: string, token: string) => {
    const res = await fetch(`${API_URL}/api${url}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) throw new Error('API error');
    return res.json();
  }
};

type TabType = 'dashboard' | 'controls' | 'soa' | 'scope' | 'audits' | 'readiness';

interface Metrics {
  totalControls: number;
  implementedControls: number;
  partialControls: number;
  notImplementedControls: number;
  notApplicableControls: number;
  implementationRate: number;
  avgEffectiveness: number;
  soaStatus: string;
  certificationReadiness: number;
  nextAudit: any;
  openFindings: number;
  controlsByDomain: Record<string, { total: number; implemented: number }>;
}

interface Control {
  id: string;
  number: string;
  title: string;
  domain: string;
  category: string;
  description: string;
  objective: string;
  implementation?: {
    id: string;
    status: string;
    implementationDetails: string;
    effectivenessScore: number | null;
    lastReviewDate: string | null;
    nextReviewDate: string | null;
  };
}

interface SoaEntry {
  id: string;
  controlNumber: string;
  controlTitle: string;
  applicability: string;
  justification: string;
  implementationDetails: string;
  responsibleParty: string;
  targetDate: string | null;
}

interface Soa {
  id: string;
  version: string;
  status: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  entries: SoaEntry[];
}

interface IsmsScope {
  id: string;
  name: string;
  description: string;
  boundaries: string;
  exclusions: string;
  interestedParties: string;
  version: string;
  effectiveDate: string;
  createdAt: string;
}

interface InternalAudit {
  id: string;
  name: string;
  description: string;
  auditType: string;
  scope: string;
  leadAuditor: string;
  auditTeam: string[];
  scheduledDate: string;
  completedDate: string | null;
  status: string;
  findings: AuditFinding[];
  createdAt: string;
}

interface AuditFinding {
  id: string;
  findingNumber: string;
  title: string;
  description: string;
  severity: string;
  controlNumber: string;
  status: string;
  dueDate: string | null;
  closedDate: string | null;
  rootCause: string;
  correctiveAction: string;
  evidence: string;
}

interface CertificationReadiness {
  id: string;
  assessmentDate: string;
  overallScore: number;
  documentationScore: number;
  implementationScore: number;
  effectivenessScore: number;
  gaps: string[];
  recommendations: string[];
  estimatedReadinessDate: string | null;
  createdAt: string;
}

// Dashboard Section
function DashboardSection({ token }: { token: string }) {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadMetrics();
  }, []);

  const loadMetrics = async () => {
    try {
      const data = await api.get('/iso27001/dashboard', token);
      setMetrics(data);
    } catch (err) {
      console.error('Failed to load metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-6">Loading metrics...</div>;
  if (!metrics) return <div className="p-6">Failed to load metrics</div>;

  const statusColors: Record<string, string> = {
    'IMPLEMENTED': 'bg-green-100 text-green-800',
    'PARTIAL': 'bg-yellow-100 text-yellow-800',
    'NOT_IMPLEMENTED': 'bg-red-100 text-red-800',
    'NOT_APPLICABLE': 'bg-gray-100 text-gray-800'
  };

  return (
    <div className="space-y-6">
      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Implementation Rate</div>
          <div className="text-3xl font-bold text-blue-600">{(metrics.implementationRate ?? 0).toFixed(1)}%</div>
          <div className="text-xs text-gray-500">{metrics.implementedControls ?? 0}/{metrics.totalControls ?? 0} controls</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Avg Effectiveness</div>
          <div className="text-3xl font-bold text-green-600">{(metrics.avgEffectiveness ?? 0).toFixed(1)}%</div>
          <div className="text-xs text-gray-500">Control effectiveness score</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Certification Readiness</div>
          <div className="text-3xl font-bold text-purple-600">{(metrics.certificationReadiness ?? 0).toFixed(1)}%</div>
          <div className="text-xs text-gray-500">Overall readiness score</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Open Findings</div>
          <div className="text-3xl font-bold text-red-600">{metrics.openFindings}</div>
          <div className="text-xs text-gray-500">Audit findings to resolve</div>
        </div>
      </div>

      {/* Control Status Distribution */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4">Control Implementation Status</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-4 bg-green-50 rounded-lg">
            <div className="text-2xl font-bold text-green-600">{metrics.implementedControls}</div>
            <div className="text-sm text-gray-600">Implemented</div>
          </div>
          <div className="text-center p-4 bg-yellow-50 rounded-lg">
            <div className="text-2xl font-bold text-yellow-600">{metrics.partialControls}</div>
            <div className="text-sm text-gray-600">Partial</div>
          </div>
          <div className="text-center p-4 bg-red-50 rounded-lg">
            <div className="text-2xl font-bold text-red-600">{metrics.notImplementedControls}</div>
            <div className="text-sm text-gray-600">Not Implemented</div>
          </div>
          <div className="text-center p-4 bg-gray-50 rounded-lg">
            <div className="text-2xl font-bold text-gray-600">{metrics.notApplicableControls}</div>
            <div className="text-sm text-gray-600">Not Applicable</div>
          </div>
        </div>
      </div>

      {/* Controls by Domain */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4">Controls by Domain</h3>
        <div className="space-y-3">
          {Object.entries(metrics.controlsByDomain || {}).map(([domain, stats]) => (
            <div key={domain} className="flex items-center">
              <div className="w-48 font-medium text-gray-700">{domain}</div>
              <div className="flex-1">
                <div className="w-full bg-gray-200 rounded-full h-4">
                  <div
                    className="bg-blue-600 h-4 rounded-full"
                    style={{ width: `${(stats.implemented / stats.total) * 100}%` }}
                  />
                </div>
              </div>
              <div className="w-20 text-right text-sm text-gray-600">
                {stats.implemented}/{stats.total}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Next Audit & SoA Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4">Statement of Applicability</h3>
          <div className="flex items-center justify-between">
            <span className="text-gray-600">Status:</span>
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
              metrics.soaStatus === 'APPROVED' ? 'bg-green-100 text-green-800' :
              metrics.soaStatus === 'DRAFT' ? 'bg-yellow-100 text-yellow-800' :
              'bg-gray-100 text-gray-800'
            }`}>
              {metrics.soaStatus || 'Not Created'}
            </span>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4">Next Internal Audit</h3>
          {metrics.nextAudit ? (
            <div className="space-y-2">
              <div className="font-medium">{metrics.nextAudit.name}</div>
              <div className="text-sm text-gray-600">
                Scheduled: {new Date(metrics.nextAudit.scheduledDate).toLocaleDateString()}
              </div>
            </div>
          ) : (
            <div className="text-gray-500">No audits scheduled</div>
          )}
        </div>
      </div>
    </div>
  );
}

// Controls Section
function ControlsSection({ token }: { token: string }) {
  const [controls, setControls] = useState<Control[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDomain, setSelectedDomain] = useState<string>('all');
  const [selectedControl, setSelectedControl] = useState<Control | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [implementationDetails, setImplementationDetails] = useState('');
  const [status, setStatus] = useState('NOT_IMPLEMENTED');
  const [effectiveness, setEffectiveness] = useState(0);

  useEffect(() => {
    loadControls();
  }, []);

  const loadControls = async () => {
    try {
      const data = await api.get('/iso27001/controls', token);
      setControls(data);
    } catch (err) {
      console.error('Failed to load controls:', err);
    } finally {
      setLoading(false);
    }
  };

  const domains = ['all', ...new Set(controls.map(c => c.domain))];
  const filteredControls = selectedDomain === 'all'
    ? controls
    : controls.filter(c => c.domain === selectedDomain);

  const openImplementation = (control: Control) => {
    setSelectedControl(control);
    setImplementationDetails(control.implementation?.implementationDetails || '');
    setStatus(control.implementation?.status || 'NOT_IMPLEMENTED');
    setEffectiveness(control.implementation?.effectivenessScore || 0);
    setShowModal(true);
  };

  const saveImplementation = async () => {
    if (!selectedControl) return;
    try {
      await api.post(`/iso27001/controls/${selectedControl.id}/implementation`, {
        status,
        implementationDetails,
        effectivenessScore: effectiveness
      }, token);
      await loadControls();
      setShowModal(false);
    } catch (err) {
      console.error('Failed to save implementation:', err);
    }
  };

  const statusColors: Record<string, string> = {
    'IMPLEMENTED': 'bg-green-100 text-green-800',
    'PARTIAL': 'bg-yellow-100 text-yellow-800',
    'NOT_IMPLEMENTED': 'bg-red-100 text-red-800',
    'NOT_APPLICABLE': 'bg-gray-100 text-gray-800'
  };

  if (loading) return <div className="p-6">Loading controls...</div>;

  return (
    <div className="space-y-4">
      {/* Domain Filter */}
      <div className="flex items-center gap-4">
        <label className="text-sm font-medium text-gray-700">Filter by Domain:</label>
        <select
          value={selectedDomain}
          onChange={(e) => setSelectedDomain(e.target.value)}
          className="border rounded-lg px-3 py-2"
        >
          {domains.map(d => (
            <option key={d} value={d}>{d === 'all' ? 'All Domains' : d}</option>
          ))}
        </select>
        <span className="text-sm text-gray-500">{filteredControls.length} controls</span>
      </div>

      {/* Controls Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Control</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Domain</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Effectiveness</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredControls.map((control) => (
              <tr key={control.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{control.number}</td>
                <td className="px-4 py-3 text-gray-700">{control.title}</td>
                <td className="px-4 py-3 text-sm text-gray-500">{control.domain}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    statusColors[control.implementation?.status || 'NOT_IMPLEMENTED']
                  }`}>
                    {(control.implementation?.status || 'NOT_IMPLEMENTED').replace('_', ' ')}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {control.implementation?.effectivenessScore != null ? (
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full"
                          style={{ width: `${control.implementation.effectivenessScore}%` }}
                        />
                      </div>
                      <span className="text-sm text-gray-600">{control.implementation.effectivenessScore}%</span>
                    </div>
                  ) : (
                    <span className="text-sm text-gray-400">N/A</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => openImplementation(control)}
                    className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Implementation Modal */}
      {showModal && selectedControl && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold">
                {selectedControl.number}: {selectedControl.title}
              </h3>
              <p className="text-sm text-gray-600 mt-1">{selectedControl.domain} - {selectedControl.category}</p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded">{selectedControl.description}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Objective</label>
                <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded">{selectedControl.objective}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Implementation Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2"
                >
                  <option value="NOT_IMPLEMENTED">Not Implemented</option>
                  <option value="PARTIAL">Partial</option>
                  <option value="IMPLEMENTED">Implemented</option>
                  <option value="NOT_APPLICABLE">Not Applicable</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Implementation Details</label>
                <textarea
                  value={implementationDetails}
                  onChange={(e) => setImplementationDetails(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 h-32"
                  placeholder="Describe how this control is implemented..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Effectiveness Score: {effectiveness}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={effectiveness}
                  onChange={(e) => setEffectiveness(parseInt(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
            <div className="p-6 border-t flex justify-end gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={saveImplementation}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Save Implementation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Statement of Applicability Section
function SoaSection({ token }: { token: string }) {
  const [soa, setSoa] = useState<Soa | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<SoaEntry | null>(null);
  const [version, setVersion] = useState('1.0');

  useEffect(() => {
    loadSoa();
  }, []);

  const loadSoa = async () => {
    try {
      const data = await api.get('/iso27001/soa', token);
      setSoa(data);
    } catch (err) {
      console.error('Failed to load SoA:', err);
    } finally {
      setLoading(false);
    }
  };

  const createSoa = async () => {
    try {
      await api.post('/iso27001/soa', { version }, token);
      await loadSoa();
      setShowCreateModal(false);
    } catch (err) {
      console.error('Failed to create SoA:', err);
    }
  };

  const updateEntry = async (entryId: string, data: Partial<SoaEntry>) => {
    try {
      await api.put(`/iso27001/soa/entries/${entryId}`, data, token);
      await loadSoa();
      setShowEntryModal(false);
    } catch (err) {
      console.error('Failed to update entry:', err);
    }
  };

  const approveSoa = async () => {
    if (!soa) return;
    try {
      await api.post(`/iso27001/soa/${soa.id}/approve`, {}, token);
      await loadSoa();
    } catch (err) {
      console.error('Failed to approve SoA:', err);
    }
  };

  const applicabilityColors: Record<string, string> = {
    'APPLICABLE': 'bg-green-100 text-green-800',
    'NOT_APPLICABLE': 'bg-gray-100 text-gray-800',
    'PLANNED': 'bg-blue-100 text-blue-800'
  };

  if (loading) return <div className="p-6">Loading Statement of Applicability...</div>;

  return (
    <div className="space-y-4">
      {!soa ? (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <h3 className="text-lg font-semibold mb-2">No Statement of Applicability</h3>
          <p className="text-gray-600 mb-4">Create a Statement of Applicability to document which controls apply to your organization.</p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Create SoA
          </button>
        </div>
      ) : (
        <>
          {/* SoA Header */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold">Statement of Applicability v{soa.version}</h3>
                <p className="text-sm text-gray-600">Created: {new Date(soa.createdAt).toLocaleDateString()}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                  soa.status === 'APPROVED' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                }`}>
                  {soa.status}
                </span>
                {soa.status !== 'APPROVED' && (
                  <button
                    onClick={approveSoa}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                  >
                    Approve SoA
                  </button>
                )}
              </div>
            </div>
            {soa.approvedBy && (
              <p className="text-sm text-gray-500 mt-2">
                Approved by {soa.approvedBy} on {new Date(soa.approvedAt!).toLocaleDateString()}
              </p>
            )}
          </div>

          {/* SoA Entries */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Control</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Applicability</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Justification</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Responsible</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {soa.entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{entry.controlNumber}</td>
                    <td className="px-4 py-3 text-gray-700">{entry.controlTitle}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        applicabilityColors[entry.applicability]
                      }`}>
                        {entry.applicability.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500 max-w-xs truncate">
                      {entry.justification || '-'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {entry.responsibleParty || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => { setSelectedEntry(entry); setShowEntryModal(true); }}
                        className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Create SoA Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold">Create Statement of Applicability</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Version</label>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2"
                  placeholder="1.0"
                />
              </div>
              <p className="text-sm text-gray-600">
                This will create entries for all 93 Annex A controls. You can then update the applicability and justification for each control.
              </p>
            </div>
            <div className="p-6 border-t flex justify-end gap-3">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={createSoa}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Create SoA
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Entry Modal */}
      {showEntryModal && selectedEntry && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold">{selectedEntry.controlNumber}: {selectedEntry.controlTitle}</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Applicability</label>
                <select
                  value={selectedEntry.applicability}
                  onChange={(e) => setSelectedEntry({...selectedEntry, applicability: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                >
                  <option value="APPLICABLE">Applicable</option>
                  <option value="NOT_APPLICABLE">Not Applicable</option>
                  <option value="PLANNED">Planned</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Justification</label>
                <textarea
                  value={selectedEntry.justification}
                  onChange={(e) => setSelectedEntry({...selectedEntry, justification: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-24"
                  placeholder="Explain why this control is or isn't applicable..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Responsible Party</label>
                <input
                  type="text"
                  value={selectedEntry.responsibleParty}
                  onChange={(e) => setSelectedEntry({...selectedEntry, responsibleParty: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                  placeholder="e.g., CISO, IT Security Team"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Implementation Details</label>
                <textarea
                  value={selectedEntry.implementationDetails}
                  onChange={(e) => setSelectedEntry({...selectedEntry, implementationDetails: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-24"
                  placeholder="How is this control implemented?"
                />
              </div>
            </div>
            <div className="p-6 border-t flex justify-end gap-3">
              <button
                onClick={() => setShowEntryModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => updateEntry(selectedEntry.id, selectedEntry)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ISMS Scope Section
function ScopeSection({ token }: { token: string }) {
  const [scopes, setScopes] = useState<IsmsScope[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    boundaries: '',
    exclusions: '',
    interestedParties: '',
    version: '1.0',
    effectiveDate: ''
  });

  useEffect(() => {
    loadScopes();
  }, []);

  const loadScopes = async () => {
    try {
      const data = await api.get('/iso27001/scope', token);
      setScopes(data);
    } catch (err) {
      console.error('Failed to load scopes:', err);
    } finally {
      setLoading(false);
    }
  };

  const createScope = async () => {
    try {
      await api.post('/iso27001/scope', form, token);
      await loadScopes();
      setShowModal(false);
      setForm({ name: '', description: '', boundaries: '', exclusions: '', interestedParties: '', version: '1.0', effectiveDate: '' });
    } catch (err) {
      console.error('Failed to create scope:', err);
    }
  };

  if (loading) return <div className="p-6">Loading ISMS scope...</div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">ISMS Scope Definitions</h3>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Define Scope
        </button>
      </div>

      {scopes.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <p className="text-gray-600">No ISMS scope defined. Define your scope to establish the boundaries of your Information Security Management System.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {scopes.map((scope) => (
            <div key={scope.id} className="bg-white rounded-lg shadow p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h4 className="text-lg font-semibold">{scope.name}</h4>
                  <p className="text-sm text-gray-500">Version {scope.version} - Effective: {new Date(scope.effectiveDate).toLocaleDateString()}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h5 className="font-medium text-gray-700 mb-1">Description</h5>
                  <p className="text-sm text-gray-600">{scope.description}</p>
                </div>
                <div>
                  <h5 className="font-medium text-gray-700 mb-1">Boundaries</h5>
                  <p className="text-sm text-gray-600">{scope.boundaries}</p>
                </div>
                <div>
                  <h5 className="font-medium text-gray-700 mb-1">Exclusions</h5>
                  <p className="text-sm text-gray-600">{scope.exclusions || 'None'}</p>
                </div>
                <div>
                  <h5 className="font-medium text-gray-700 mb-1">Interested Parties</h5>
                  <p className="text-sm text-gray-600">{scope.interestedParties}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Scope Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold">Define ISMS Scope</h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Scope Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({...form, name: e.target.value})}
                    className="w-full border rounded-lg px-3 py-2"
                    placeholder="e.g., Enterprise ISMS"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Version</label>
                  <input
                    type="text"
                    value={form.version}
                    onChange={(e) => setForm({...form, version: e.target.value})}
                    className="w-full border rounded-lg px-3 py-2"
                    placeholder="1.0"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({...form, description: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-24"
                  placeholder="Describe the ISMS scope..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Boundaries</label>
                <textarea
                  value={form.boundaries}
                  onChange={(e) => setForm({...form, boundaries: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-24"
                  placeholder="Define the organizational, technical, and physical boundaries..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Exclusions (if any)</label>
                <textarea
                  value={form.exclusions}
                  onChange={(e) => setForm({...form, exclusions: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-20"
                  placeholder="List any exclusions and justifications..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Interested Parties</label>
                <textarea
                  value={form.interestedParties}
                  onChange={(e) => setForm({...form, interestedParties: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-20"
                  placeholder="Employees, Customers, Regulators, Partners..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Effective Date</label>
                <input
                  type="date"
                  value={form.effectiveDate}
                  onChange={(e) => setForm({...form, effectiveDate: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>
            </div>
            <div className="p-6 border-t flex justify-end gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={createScope}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Create Scope
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Internal Audits Section
function AuditsSection({ token }: { token: string }) {
  const [audits, setAudits] = useState<InternalAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showFindingModal, setShowFindingModal] = useState(false);
  const [selectedAudit, setSelectedAudit] = useState<InternalAudit | null>(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    auditType: 'FULL',
    scope: '',
    leadAuditor: '',
    scheduledDate: ''
  });
  const [findingForm, setFindingForm] = useState({
    title: '',
    description: '',
    severity: 'MINOR',
    controlNumber: '',
    rootCause: '',
    correctiveAction: ''
  });

  useEffect(() => {
    loadAudits();
  }, []);

  const loadAudits = async () => {
    try {
      const data = await api.get('/iso27001/audits', token);
      setAudits(data);
    } catch (err) {
      console.error('Failed to load audits:', err);
    } finally {
      setLoading(false);
    }
  };

  const createAudit = async () => {
    try {
      await api.post('/iso27001/audits', form, token);
      await loadAudits();
      setShowModal(false);
      setForm({ name: '', description: '', auditType: 'FULL', scope: '', leadAuditor: '', scheduledDate: '' });
    } catch (err) {
      console.error('Failed to create audit:', err);
    }
  };

  const updateAuditStatus = async (auditId: string, status: string) => {
    try {
      await api.put(`/iso27001/audits/${auditId}`, { status }, token);
      await loadAudits();
    } catch (err) {
      console.error('Failed to update audit:', err);
    }
  };

  const createFinding = async () => {
    if (!selectedAudit) return;
    try {
      await api.post(`/iso27001/audits/${selectedAudit.id}/findings`, findingForm, token);
      await loadAudits();
      setShowFindingModal(false);
      setFindingForm({ title: '', description: '', severity: 'MINOR', controlNumber: '', rootCause: '', correctiveAction: '' });
    } catch (err) {
      console.error('Failed to create finding:', err);
    }
  };

  const statusColors: Record<string, string> = {
    'PLANNED': 'bg-blue-100 text-blue-800',
    'IN_PROGRESS': 'bg-yellow-100 text-yellow-800',
    'COMPLETED': 'bg-green-100 text-green-800',
    'CANCELLED': 'bg-gray-100 text-gray-800'
  };

  const severityColors: Record<string, string> = {
    'OBSERVATION': 'bg-gray-100 text-gray-800',
    'MINOR': 'bg-yellow-100 text-yellow-800',
    'MAJOR': 'bg-orange-100 text-orange-800',
    'CRITICAL': 'bg-red-100 text-red-800'
  };

  if (loading) return <div className="p-6">Loading audits...</div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Internal Audits</h3>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Schedule Audit
        </button>
      </div>

      {audits.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <p className="text-gray-600">No internal audits scheduled. Schedule audits to verify ISMS effectiveness.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {audits.map((audit) => (
            <div key={audit.id} className="bg-white rounded-lg shadow p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h4 className="text-lg font-semibold">{audit.name}</h4>
                  <p className="text-sm text-gray-500">Lead Auditor: {audit.leadAuditor}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusColors[audit.status]}`}>
                    {audit.status.replace('_', ' ')}
                  </span>
                  {audit.status === 'PLANNED' && (
                    <button
                      onClick={() => updateAuditStatus(audit.id, 'IN_PROGRESS')}
                      className="px-3 py-1 text-sm bg-yellow-500 text-white rounded-lg hover:bg-yellow-600"
                    >
                      Start
                    </button>
                  )}
                  {audit.status === 'IN_PROGRESS' && (
                    <button
                      onClick={() => updateAuditStatus(audit.id, 'COMPLETED')}
                      className="px-3 py-1 text-sm bg-green-500 text-white rounded-lg hover:bg-green-600"
                    >
                      Complete
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                <div>
                  <span className="text-sm text-gray-500">Type</span>
                  <p className="font-medium">{audit.auditType}</p>
                </div>
                <div>
                  <span className="text-sm text-gray-500">Scheduled</span>
                  <p className="font-medium">{new Date(audit.scheduledDate).toLocaleDateString()}</p>
                </div>
                <div>
                  <span className="text-sm text-gray-500">Completed</span>
                  <p className="font-medium">{audit.completedDate ? new Date(audit.completedDate).toLocaleDateString() : '-'}</p>
                </div>
                <div>
                  <span className="text-sm text-gray-500">Findings</span>
                  <p className="font-medium">{audit.findings?.length || 0}</p>
                </div>
              </div>

              {/* Findings */}
              {audit.findings && audit.findings.length > 0 && (
                <div className="border-t pt-4 mt-4">
                  <h5 className="font-medium mb-2">Audit Findings</h5>
                  <div className="space-y-2">
                    {audit.findings.map((finding) => (
                      <div key={finding.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div>
                          <span className="font-medium">{finding.findingNumber}:</span> {finding.title}
                          <span className="text-sm text-gray-500 ml-2">({finding.controlNumber})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${severityColors[finding.severity]}`}>
                            {finding.severity}
                          </span>
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            finding.status === 'CLOSED' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                          }`}>
                            {finding.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {audit.status !== 'CANCELLED' && (
                <div className="border-t pt-4 mt-4">
                  <button
                    onClick={() => { setSelectedAudit(audit); setShowFindingModal(true); }}
                    className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                  >
                    + Add Finding
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Schedule Audit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold">Schedule Internal Audit</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Audit Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({...form, name: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                  placeholder="e.g., Q1 2024 ISMS Audit"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Audit Type</label>
                <select
                  value={form.auditType}
                  onChange={(e) => setForm({...form, auditType: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                >
                  <option value="FULL">Full ISMS Audit</option>
                  <option value="PARTIAL">Partial Audit</option>
                  <option value="SURVEILLANCE">Surveillance Audit</option>
                  <option value="FOLLOW_UP">Follow-up Audit</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Scope</label>
                <textarea
                  value={form.scope}
                  onChange={(e) => setForm({...form, scope: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-24"
                  placeholder="Define the scope of this audit..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Lead Auditor</label>
                <input
                  type="text"
                  value={form.leadAuditor}
                  onChange={(e) => setForm({...form, leadAuditor: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                  placeholder="Name of lead auditor"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Scheduled Date</label>
                <input
                  type="date"
                  value={form.scheduledDate}
                  onChange={(e) => setForm({...form, scheduledDate: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>
            </div>
            <div className="p-6 border-t flex justify-end gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={createAudit}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Schedule Audit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Finding Modal */}
      {showFindingModal && selectedAudit && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold">Add Audit Finding</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={findingForm.title}
                  onChange={(e) => setFindingForm({...findingForm, title: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                  placeholder="Finding title"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Control Number</label>
                <input
                  type="text"
                  value={findingForm.controlNumber}
                  onChange={(e) => setFindingForm({...findingForm, controlNumber: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                  placeholder="e.g., 5.1, 8.2"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
                <select
                  value={findingForm.severity}
                  onChange={(e) => setFindingForm({...findingForm, severity: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2"
                >
                  <option value="OBSERVATION">Observation</option>
                  <option value="MINOR">Minor Non-conformity</option>
                  <option value="MAJOR">Major Non-conformity</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={findingForm.description}
                  onChange={(e) => setFindingForm({...findingForm, description: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-24"
                  placeholder="Describe the finding..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Root Cause</label>
                <textarea
                  value={findingForm.rootCause}
                  onChange={(e) => setFindingForm({...findingForm, rootCause: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-20"
                  placeholder="What is the root cause?"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Corrective Action</label>
                <textarea
                  value={findingForm.correctiveAction}
                  onChange={(e) => setFindingForm({...findingForm, correctiveAction: e.target.value})}
                  className="w-full border rounded-lg px-3 py-2 h-20"
                  placeholder="Proposed corrective action..."
                />
              </div>
            </div>
            <div className="p-6 border-t flex justify-end gap-3">
              <button
                onClick={() => setShowFindingModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={createFinding}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Add Finding
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Certification Readiness Section
function ReadinessSection({ token }: { token: string }) {
  const [assessments, setAssessments] = useState<CertificationReadiness[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAssessments();
  }, []);

  const loadAssessments = async () => {
    try {
      const data = await api.get('/iso27001/readiness', token);
      setAssessments(data);
    } catch (err) {
      console.error('Failed to load assessments:', err);
    } finally {
      setLoading(false);
    }
  };

  const runAssessment = async () => {
    try {
      await api.post('/iso27001/readiness', {}, token);
      await loadAssessments();
    } catch (err) {
      console.error('Failed to run assessment:', err);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  if (loading) return <div className="p-6">Loading readiness assessments...</div>;

  const latestAssessment = assessments[0];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Certification Readiness</h3>
        <button
          onClick={runAssessment}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Run Assessment
        </button>
      </div>

      {!latestAssessment ? (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <p className="text-gray-600">No readiness assessment has been run. Run an assessment to evaluate your certification readiness.</p>
        </div>
      ) : (
        <>
          {/* Latest Assessment Summary */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h4 className="text-xl font-semibold">Current Readiness Score</h4>
                <p className="text-sm text-gray-500">Assessed: {new Date(latestAssessment.assessmentDate).toLocaleDateString()}</p>
              </div>
              <div className={`text-5xl font-bold ${getScoreColor(latestAssessment.overallScore)}`}>
                {latestAssessment.overallScore}%
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="text-center p-4 bg-gray-50 rounded-lg">
                <div className={`text-3xl font-bold ${getScoreColor(latestAssessment.documentationScore)}`}>
                  {latestAssessment.documentationScore}%
                </div>
                <div className="text-sm text-gray-600 mt-1">Documentation</div>
                <div className="text-xs text-gray-400">Policies, procedures, records</div>
              </div>
              <div className="text-center p-4 bg-gray-50 rounded-lg">
                <div className={`text-3xl font-bold ${getScoreColor(latestAssessment.implementationScore)}`}>
                  {latestAssessment.implementationScore}%
                </div>
                <div className="text-sm text-gray-600 mt-1">Implementation</div>
                <div className="text-xs text-gray-400">Control implementation status</div>
              </div>
              <div className="text-center p-4 bg-gray-50 rounded-lg">
                <div className={`text-3xl font-bold ${getScoreColor(latestAssessment.effectivenessScore)}`}>
                  {latestAssessment.effectivenessScore}%
                </div>
                <div className="text-sm text-gray-600 mt-1">Effectiveness</div>
                <div className="text-xs text-gray-400">Control effectiveness scores</div>
              </div>
            </div>

            {latestAssessment.estimatedReadinessDate && (
              <div className="mt-6 p-4 bg-blue-50 rounded-lg">
                <span className="font-medium">Estimated Certification Ready:</span>{' '}
                {new Date(latestAssessment.estimatedReadinessDate).toLocaleDateString()}
              </div>
            )}
          </div>

          {/* Gaps & Recommendations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-lg shadow p-6">
              <h4 className="text-lg font-semibold mb-4">Identified Gaps</h4>
              {latestAssessment.gaps.length === 0 ? (
                <p className="text-gray-500">No significant gaps identified.</p>
              ) : (
                <ul className="space-y-2">
                  {latestAssessment.gaps.map((gap, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-red-500 mt-1">•</span>
                      <span className="text-gray-700">{gap}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="bg-white rounded-lg shadow p-6">
              <h4 className="text-lg font-semibold mb-4">Recommendations</h4>
              {latestAssessment.recommendations.length === 0 ? (
                <p className="text-gray-500">No recommendations at this time.</p>
              ) : (
                <ul className="space-y-2">
                  {latestAssessment.recommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-blue-500 mt-1">•</span>
                      <span className="text-gray-700">{rec}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Historical Assessments */}
          {assessments.length > 1 && (
            <div className="bg-white rounded-lg shadow p-6">
              <h4 className="text-lg font-semibold mb-4">Assessment History</h4>
              <div className="space-y-2">
                {assessments.slice(1).map((assessment) => (
                  <div key={assessment.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span>{new Date(assessment.assessmentDate).toLocaleDateString()}</span>
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-500">Overall: <span className={`font-medium ${getScoreColor(assessment.overallScore)}`}>{assessment.overallScore}%</span></span>
                      <span className="text-sm text-gray-500">Doc: {assessment.documentationScore}%</span>
                      <span className="text-sm text-gray-500">Impl: {assessment.implementationScore}%</span>
                      <span className="text-sm text-gray-500">Eff: {assessment.effectivenessScore}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Main Dashboard Component
export function Iso27001Dashboard() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'controls', label: 'Annex A Controls', icon: '🔐' },
    { id: 'soa', label: 'Statement of Applicability', icon: '📋' },
    { id: 'scope', label: 'ISMS Scope', icon: '🎯' },
    { id: 'audits', label: 'Internal Audits', icon: '🔍' },
    { id: 'readiness', label: 'Certification Readiness', icon: '✅' }
  ] as const;

  if (!token) {
    return <div className="p-6">Please log in to access ISO 27001 dashboard.</div>;
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">ISO 27001 Compliance</h1>
              <p className="text-sm text-gray-600">Information Security Management System (ISMS)</p>
            </div>
            <Link
              to="/dashboard"
              className="text-blue-600 hover:text-blue-800 font-medium"
            >
              ← Back to Dashboard
            </Link>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4">
          <nav className="flex space-x-8">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <span className="mr-2">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        {activeTab === 'dashboard' && <DashboardSection token={token} />}
        {activeTab === 'controls' && <ControlsSection token={token} />}
        {activeTab === 'soa' && <SoaSection token={token} />}
        {activeTab === 'scope' && <ScopeSection token={token} />}
        {activeTab === 'audits' && <AuditsSection token={token} />}
        {activeTab === 'readiness' && <ReadinessSection token={token} />}
      </div>
    </div>
  );
}

export default Iso27001Dashboard;
