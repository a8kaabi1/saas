import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';

interface Report {
  id: string;
  auditId: string;
  auditName: string;
  type: 'full' | 'executive' | 'gap_analysis' | 'remediation';
  status: 'pending' | 'generated' | 'failed';
  generatedAt: string | null;
  framework: string;
  certificationLevel: string | null;
  overallScore: number | null;
}

interface Audit {
  id: string;
  name: string;
  status: string;
  completedAt: string | null;
  overallScore: number | null;
  certificationLevel: string | null;
  frameworks: Array<{
    framework: {
      id: string;
      name: string;
    };
  }>;
}

const reportTypeLabels: Record<string, string> = {
  full: 'Full Report',
  executive: 'Executive Summary',
  gap_analysis: 'Gap Analysis',
  remediation: 'Remediation Plan',
};

const reportTypeDescriptions: Record<string, string> = {
  full: 'Comprehensive audit report with all findings and recommendations',
  executive: 'High-level summary for stakeholders and leadership',
  gap_analysis: 'Detailed analysis of compliance gaps and deficiencies',
  remediation: 'Step-by-step remediation plan with action items',
};

export function Reports() {
  const { user, logout, token } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [completedAudits, setCompletedAudits] = useState<Audit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generatingReport, setGeneratingReport] = useState<string | null>(null);
  const [selectedAudit, setSelectedAudit] = useState<string>('');
  const [reportType, setReportType] = useState<string>('full');

  const isAdmin = user?.role === 'org_admin';

  useEffect(() => {
    fetchCompletedAudits();
  }, [token]);

  const fetchCompletedAudits = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/audits?status=completed', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch audits');
      }

      const data = await response.json();
      setCompletedAudits(data.audits || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load audits');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateReport = async () => {
    if (!selectedAudit) return;

    setGeneratingReport(selectedAudit);
    try {
      const response = await fetch(`http://localhost:3001/api/reports/audit/${selectedAudit}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ type: reportType }),
      });

      if (!response.ok) {
        throw new Error('Failed to generate report');
      }

      // Refresh the page or show success
      alert('Report generated successfully!');
      setSelectedAudit('');
    } catch (err: any) {
      alert(err.message || 'Failed to generate report');
    } finally {
      setGeneratingReport(null);
    }
  };

  const handleDownloadReport = async (auditId: string, type: string) => {
    try {
      const response = await fetch(`http://localhost:3001/api/reports/audit/${auditId}?type=${type}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Report not found');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-report-${auditId}-${type}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    } catch (err: any) {
      alert(err.message || 'Failed to download report');
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-primary">AuditAI</h1>
              <nav className="hidden md:flex items-center gap-6 ml-8">
                <Link to="/dashboard" className="text-sm font-medium text-gray-600 hover:text-gray-900">Dashboard</Link>
                <Link to="/audits" className="text-sm font-medium text-gray-600 hover:text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
                <Link to="/reports" className="text-sm font-medium text-gray-900">Reports</Link>

                {/* Settings Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setSettingsOpen(!settingsOpen)}
                    className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900"
                  >
                    Settings
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {settingsOpen && (
                    <div className="absolute left-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-50">
                      <div className="py-1">
                        <Link
                          to="/settings/profile"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          Profile
                        </Link>
                        <Link
                          to="/settings/organization"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          Organization
                        </Link>

                        {/* Admin-only settings */}
                        {isAdmin && (
                          <>
                            <div className="border-t border-gray-100 my-1"></div>
                            <Link
                              to="/settings/billing"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              Billing
                            </Link>
                            <Link
                              to="/settings/users"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              Users
                            </Link>
                            <Link
                              to="/settings/integrations"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              Integrations
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </nav>
            </div>

            <div className="flex items-center gap-4">
              <NotificationBell />
              <span className="text-sm text-gray-600">{user?.fullName} ({user?.role?.replace('_', ' ')})</span>
              <button
                onClick={logout}
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-foreground">Reports</h2>
          <p className="text-muted-foreground mt-1">Generate and download compliance audit reports</p>
        </div>

        {/* Generate New Report Card */}
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-8">
          <h3 className="text-lg font-semibold text-foreground mb-4">Generate New Report</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="audit" className="block text-sm font-medium text-gray-700 mb-1">
                Select Audit
              </label>
              <select
                id="audit"
                value={selectedAudit}
                onChange={(e) => setSelectedAudit(e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Choose a completed audit...</option>
                {completedAudits.map((audit) => (
                  <option key={audit.id} value={audit.id}>
                    {audit.name} - {audit.frameworks?.map(f => f.framework.name).join(', ') || 'No framework'} ({audit.overallScore ?? 0}%)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="type" className="block text-sm font-medium text-gray-700 mb-1">
                Report Type
              </label>
              <select
                id="type"
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {Object.entries(reportTypeLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                onClick={handleGenerateReport}
                disabled={!selectedAudit || generatingReport !== null}
                className="w-full bg-primary text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {generatingReport ? 'Generating...' : 'Generate Report'}
              </button>
            </div>
          </div>

          {reportType && (
            <p className="text-sm text-muted-foreground mt-3">
              {reportTypeDescriptions[reportType]}
            </p>
          )}
        </div>

        {/* Report Types Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {Object.entries(reportTypeLabels).map(([type, label]) => (
            <div key={type} className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <h4 className="font-medium text-foreground">{label}</h4>
              </div>
              <p className="text-sm text-muted-foreground">{reportTypeDescriptions[type]}</p>
            </div>
          ))}
        </div>

        {/* Completed Audits List */}
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-foreground">Completed Audits</h3>
            <p className="text-sm text-muted-foreground">Download reports for completed audits</p>
          </div>

          {loading ? (
            <div className="p-8 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
              <p className="text-muted-foreground mt-2">Loading audits...</p>
            </div>
          ) : error ? (
            <div className="p-8 text-center text-red-600">{error}</div>
          ) : completedAudits.length === 0 ? (
            <div className="p-8 text-center">
              <svg className="w-12 h-12 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-muted-foreground">No completed audits yet</p>
              <p className="text-sm text-muted-foreground mt-1">Complete an audit to generate reports</p>
              <Link to="/audits/new" className="inline-block mt-4 text-primary hover:text-primary/80 text-sm font-medium">
                Start New Audit →
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {completedAudits.map((audit) => (
                <div key={audit.id} className="px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <Link to={`/audits/${audit.id}`} className="font-medium text-foreground hover:text-primary">
                        {audit.name}
                      </Link>
                      <div className="flex items-center gap-4 mt-1">
                        <span className="text-sm text-muted-foreground">{audit.frameworks?.map(f => f.framework.name).join(', ') || 'No framework'}</span>
                        {audit.overallScore !== null && (
                          <span className="text-sm font-medium text-primary">{audit.overallScore}%</span>
                        )}
                        {audit.certificationLevel && (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            audit.certificationLevel === 'platinum' ? 'bg-purple-100 text-purple-700' :
                            audit.certificationLevel === 'gold' ? 'bg-yellow-100 text-yellow-700' :
                            audit.certificationLevel === 'silver' ? 'bg-gray-100 text-gray-700' :
                            'bg-orange-100 text-orange-700'
                          }`}>
                            {audit.certificationLevel.charAt(0).toUpperCase() + audit.certificationLevel.slice(1)}
                          </span>
                        )}
                        {audit.completedAt && (
                          <span className="text-sm text-muted-foreground">
                            Completed {new Date(audit.completedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDownloadReport(audit.id, 'full')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-primary border border-primary rounded-md hover:bg-primary/5"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                        </svg>
                        Download Report
                      </button>
                      <Link
                        to={`/audits/${audit.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50"
                      >
                        View Details
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
