import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Breadcrumb } from '../components/Breadcrumb';
import { API_URL } from '../utils/api';

interface AuditResponse {
  id: string;
  questionId: string;
  responseValue: any;
  aiScore: number | null;
  aiFeedback: string | null;
  aiRecommendations: string[] | null;
  question: {
    id: string;
    questionText: string;
    category: string;
    frameworkId: string;
    framework?: {
      name: string;
    };
  };
}

interface Audit {
  id: string;
  name: string;
  description: string | null;
  status: string;
  overallScore: number | null;
  certificationLevel: string | null;
  isTrial: boolean;
  createdAt: string;
  updatedAt: string;
  package: {
    id: string;
    name: string;
    maxFrameworks: number;
    maxAiSystemsPerAudit: number;
    maxEvidenceFiles: number;
  };
  createdBy: {
    fullName: string;
    email: string;
  };
  frameworks: Array<{
    framework: {
      id: string;
      name: string;
    };
    score: number | null;
    complianceStatus: string;
  }>;
  aiSystems: Array<{
    aiSystem: {
      id: string;
      name: string;
      description: string;
    };
  }>;
  responses: AuditResponse[];
}

const statusColors: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  questionnaire_in_progress: 'bg-blue-100 text-blue-700',
  evidence_pending: 'bg-yellow-100 text-yellow-700',
  analysis_in_progress: 'bg-purple-100 text-purple-700',
  review_pending: 'bg-orange-100 text-orange-700',
  completed: 'bg-green-100 text-green-700',
  archived: 'bg-gray-100 text-gray-500',
};

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  questionnaire_in_progress: 'In Progress',
  evidence_pending: 'Evidence Pending',
  analysis_in_progress: 'Analyzing',
  review_pending: 'Review Pending',
  completed: 'Completed',
  archived: 'Archived',
};

export function AuditDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [audit, setAudit] = useState<Audit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [certificate, setCertificate] = useState<{ id: string; certificateNumber: string } | null>(null);
  const [downloadingCertificate, setDownloadingCertificate] = useState(false);
  const [generatingCertificate, setGeneratingCertificate] = useState(false);
  const [generatingRemediation, setGeneratingRemediation] = useState(false);
  const [remediationSuccess, setRemediationSuccess] = useState<string | null>(null);

  // Analysis status state
  const [analysisStatus, setAnalysisStatus] = useState<{
    status: string;
    progress: number;
    errorMessage?: string;
    canRetry?: boolean;
    jobId?: string;
  } | null>(null);
  const [retrying, setRetrying] = useState(false);

  // Questionnaire stats state
  const [questionnaireStats, setQuestionnaireStats] = useState<{
    totalQuestions: number;
    answeredQuestions: number;
    isComplete: boolean;
  } | null>(null);
  const [startingAnalysis, setStartingAnalysis] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  const canEditAudit = user?.role === 'org_admin' || user?.role === 'audit_manager';

  useEffect(() => {
    const fetchAudit = async () => {
      try {
        const response = await fetch(`${API_URL}/api/audits/${id}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error('Audit not found');
          }
          throw new Error('Failed to fetch audit');
        }

        const data = await response.json();
        setAudit(data.audit);
      } catch (err: any) {
        setError(err.message || 'Failed to load audit');
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchAudit();
    }
  }, [id, token]);

  // Fetch certificate status when audit is loaded and completed
  useEffect(() => {
    const fetchCertificate = async () => {
      if (!audit || audit.status !== 'completed') return;

      try {
        const response = await fetch(`${API_URL}/api/certificates?auditId=${audit.id}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (response.ok) {
          const data = await response.json();
          if (data.certificates && data.certificates.length > 0) {
            setCertificate(data.certificates[0]);
          }
        }
      } catch (err) {
        console.error('Failed to fetch certificate:', err);
      }
    };

    fetchCertificate();
  }, [audit, token]);

  // Fetch questionnaire stats to check if complete
  useEffect(() => {
    const fetchQuestionnaireStats = async () => {
      if (!audit) return;
      if (!['draft', 'questionnaire_in_progress'].includes(audit.status)) return;

      try {
        const response = await fetch(`${API_URL}/api/audits/${audit.id}/questions`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (response.ok) {
          const data = await response.json();
          setQuestionnaireStats({
            totalQuestions: data.totalQuestions,
            answeredQuestions: data.answeredQuestions,
            isComplete: data.totalQuestions > 0 && data.answeredQuestions === data.totalQuestions,
          });
        }
      } catch (err) {
        console.error('Failed to fetch questionnaire stats:', err);
      }
    };

    fetchQuestionnaireStats();
  }, [audit, token]);

  // Fetch analysis status for audits in progress or with failed analysis
  useEffect(() => {
    const fetchAnalysisStatus = async () => {
      if (!audit) return;
      // Only fetch for relevant statuses
      if (!['analysis_in_progress', 'review_pending', 'questionnaire_in_progress', 'evidence_pending'].includes(audit.status)) return;

      try {
        const response = await fetch(`${API_URL}/api/audits/${audit.id}/analysis/status`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (response.ok) {
          const data = await response.json();
          setAnalysisStatus(data);
        }
      } catch (err) {
        console.error('Failed to fetch analysis status:', err);
      }
    };

    fetchAnalysisStatus();

    // Poll for status updates while analysis is in progress
    let interval: NodeJS.Timeout | null = null;
    if (audit?.status === 'analysis_in_progress') {
      interval = setInterval(async () => {
        try {
          const response = await fetch(`${API_URL}/api/audits/${audit.id}/analysis/status`, {
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          });

          if (response.ok) {
            const data = await response.json();
            setAnalysisStatus(data);

            // If analysis completed or failed, refresh the audit data
            if (data.status === 'completed' || data.status === 'failed') {
              // Refresh audit data
              const auditResponse = await fetch(`${API_URL}/api/audits/${id}`, {
                headers: {
                  'Authorization': `Bearer ${token}`,
                },
              });
              if (auditResponse.ok) {
                const auditData = await auditResponse.json();
                setAudit(auditData.audit);
              }
              if (interval) clearInterval(interval);
            }
          }
        } catch (err) {
          console.error('Failed to poll analysis status:', err);
        }
      }, 2000); // Poll every 2 seconds
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [audit?.id, audit?.status, token, id]);

  // Handle retry analysis
  const handleRetryAnalysis = async () => {
    if (!audit) return;

    setRetrying(true);
    setError('');

    try {
      const response = await fetch(`${API_URL}/api/audits/${audit.id}/analyze/retry`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to retry analysis');
      }

      const data = await response.json();
      setAnalysisStatus({
        status: 'processing',
        progress: 0,
        jobId: data.jobId,
      });

      // Update audit status locally
      setAudit((prev) => prev ? { ...prev, status: 'analysis_in_progress' } : null);

    } catch (err: any) {
      setError(err.message || 'Failed to retry analysis');
    } finally {
      setRetrying(false);
    }
  };

  // Handle starting analysis
  const handleStartAnalysis = async () => {
    if (!audit) return;

    setStartingAnalysis(true);
    setError('');

    try {
      const response = await fetch(`${API_URL}/api/audits/${audit.id}/analyze`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to start analysis');
      }

      const data = await response.json();
      setAnalysisStatus({
        status: 'processing',
        progress: 0,
        jobId: data.jobId,
      });

      // Update audit status locally
      setAudit((prev) => prev ? { ...prev, status: 'analysis_in_progress' } : null);
      setShowSubmitModal(false);

    } catch (err: any) {
      setError(err.message || 'Failed to start analysis');
    } finally {
      setStartingAnalysis(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this audit? This action cannot be undone.')) {
      return;
    }

    setDeleting(true);
    try {
      const response = await fetch(`${API_URL}/api/audits/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete audit');
      }

      navigate('/audits');
    } catch (err: any) {
      setError(err.message || 'Failed to delete audit');
      setDeleting(false);
    }
  };

  const handleDownloadReport = async () => {
    setDownloadingReport(true);
    try {
      const response = await fetch(`${API_URL}/api/reports/audit/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to download report');
      }

      // Get the blob from response
      const blob = await response.blob();

      // Create download link
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-report-${audit?.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase() || 'report'}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setError(err.message || 'Failed to download report');
    } finally {
      setDownloadingReport(false);
    }
  };

  const handleGenerateRemediation = async () => {
    if (!audit) return;

    setGeneratingRemediation(true);
    setRemediationSuccess(null);
    try {
      const response = await fetch(`${API_URL}/api/remediation/generate/audit/${audit.id}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to generate remediation plans');
      }

      const data = await response.json();
      setRemediationSuccess(`Generated ${data.length} remediation plan(s)`);
      setTimeout(() => setRemediationSuccess(null), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to generate remediation plans');
    } finally {
      setGeneratingRemediation(false);
    }
  };

  const handleGenerateCertificate = async () => {
    if (!audit || !audit.certificationLevel) return;

    setGeneratingCertificate(true);
    try {
      const response = await fetch(`${API_URL}/api/certificates`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          auditId: audit.id,
          certificationLevel: audit.certificationLevel,
          frameworks: audit.frameworks.map((f) => f.framework.name),
          aiSystems: audit.aiSystems.map((s) => s.aiSystem.name),
          overallScore: audit.overallScore,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to generate certificate');
      }

      const data = await response.json();
      setCertificate(data.certificate);
    } catch (err: any) {
      setError(err.message || 'Failed to generate certificate');
    } finally {
      setGeneratingCertificate(false);
    }
  };

  const handleDownloadCertificate = async () => {
    if (!certificate) return;

    setDownloadingCertificate(true);
    try {
      const response = await fetch(`${API_URL}/api/certificates/${certificate.id}/download`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to download certificate');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${certificate.certificateNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setError(err.message || 'Failed to download certificate');
    } finally {
      setDownloadingCertificate(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading audit...</p>
        </div>
      </div>
    );
  }

  if (error || !audit) {
    return (
      <div className="min-h-screen bg-gray-50">
        {/* Header */}
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h1 className="text-xl font-bold text-primary">AuditAI</h1>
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

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-8 text-center">
            <h2 className="text-xl font-semibold text-red-700 mb-2">Error</h2>
            <p className="text-red-600">{error || 'Audit not found'}</p>
            <Link to="/audits" className="mt-4 inline-block text-primary hover:underline">
              Back to Audits
            </Link>
          </div>
        </main>
      </div>
    );
  }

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
                <Link to="/audits" className="text-sm font-medium text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
                <Link to="/reports" className="text-sm font-medium text-gray-600 hover:text-gray-900">Reports</Link>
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
        {/* Breadcrumb and Actions */}
        <div className="mb-6 flex items-center justify-between">
          <Breadcrumb
            items={[
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'Audits', href: '/audits' },
              { label: audit.name },
            ]}
          />

          <div className="flex items-center gap-3">
            {/* Certificate Buttons - for completed audits with certification level */}
            {(audit.status === 'completed' || audit.status === 'archived') && audit.certificationLevel && (
              certificate ? (
                <button
                  onClick={handleDownloadCertificate}
                  disabled={downloadingCertificate}
                  className="inline-flex items-center px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50"
                >
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                  </svg>
                  {downloadingCertificate ? 'Downloading...' : 'Download Certificate'}
                </button>
              ) : (
                <button
                  onClick={handleGenerateCertificate}
                  disabled={generatingCertificate}
                  className="inline-flex items-center px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50"
                >
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                  </svg>
                  {generatingCertificate ? 'Generating...' : 'Generate Certificate'}
                </button>
              )
            )}

            {/* Download Report Button - available for all completed/archived audits */}
            {(audit.status === 'completed' || audit.status === 'archived') && (
              <button
                onClick={handleDownloadReport}
                disabled={downloadingReport}
                className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                {downloadingReport ? 'Generating...' : 'Download Report'}
              </button>
            )}

            {/* Generate Remediation Plans Button */}
            {(audit.status === 'completed' || audit.status === 'in_progress') && (
              <button
                onClick={handleGenerateRemediation}
                disabled={generatingRemediation}
                className="inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
                {generatingRemediation ? 'Generating...' : 'Generate Remediation'}
              </button>
            )}

            {canEditAudit && (
              <>
                <Link
                  to={`/audits/${id}/edit`}
                  className="inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
                >
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                  Edit
                </Link>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Remediation Success Message */}
        {remediationSuccess && (
          <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
            <div className="flex items-center gap-2 text-green-700">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{remediationSuccess}</span>
            </div>
            <a href="/remediation" className="text-green-700 underline hover:no-underline text-sm">
              View Plans
            </a>
          </div>
        )}

        {/* Audit Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-bold text-gray-900">{audit.name}</h2>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusColors[audit.status] || 'bg-gray-100 text-gray-700'}`}>
                  {statusLabels[audit.status] || audit.status}
                </span>
                {audit.isTrial && (
                  <span className="px-3 py-1 rounded-full text-sm font-medium bg-yellow-100 text-yellow-700">
                    Trial
                  </span>
                )}
              </div>
              {audit.description && (
                <p className="mt-2 text-gray-600">{audit.description}</p>
              )}
              <div className="mt-4 flex items-center gap-6 text-sm text-gray-500">
                <span>Created by {audit.createdBy.fullName}</span>
                <span>Package: {audit.package.name}</span>
                <span>Created: {new Date(audit.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            {audit.overallScore !== null && (
              <div className="text-center">
                <div className="text-4xl font-bold text-primary">{audit.overallScore}%</div>
                <div className="text-sm text-gray-500">Overall Score</div>
                {audit.certificationLevel && (
                  <div className={`mt-2 px-3 py-1 rounded-full text-sm font-medium inline-flex items-center gap-1 ${
                    audit.certificationLevel === 'platinum' ? 'bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-200 text-amber-800 shadow-sm' :
                    audit.certificationLevel === 'gold' ? 'bg-yellow-400 text-yellow-900' :
                    audit.certificationLevel === 'silver' ? 'bg-gradient-to-r from-gray-200 via-gray-300 to-gray-200 text-gray-700' :
                    'bg-gradient-to-r from-orange-300 to-amber-400 text-orange-800'
                  }`}>
                    {audit.certificationLevel === 'platinum' && (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    )}
                    {audit.certificationLevel === 'gold' && (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                      </svg>
                    )}
                    {audit.certificationLevel === 'silver' && (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                    {audit.certificationLevel === 'bronze' && (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                    {audit.certificationLevel.charAt(0).toUpperCase() + audit.certificationLevel.slice(1)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Analysis Status Section */}
        {(audit.status === 'analysis_in_progress' || (analysisStatus && analysisStatus.status === 'failed')) && (
          <div className={`mb-6 rounded-lg shadow-sm border p-6 ${
            analysisStatus?.status === 'failed'
              ? 'bg-red-50 border-red-200'
              : 'bg-blue-50 border-blue-200'
          }`}>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  {analysisStatus?.status === 'failed' ? (
                    <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  ) : analysisStatus?.status === 'processing' ? (
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                  ) : (
                    <svg className="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                  )}
                  <h3 className={`text-lg font-semibold ${
                    analysisStatus?.status === 'failed' ? 'text-red-700' : 'text-blue-700'
                  }`}>
                    {analysisStatus?.status === 'failed'
                      ? 'Analysis Failed'
                      : 'Analyzing Audit'}
                  </h3>
                </div>

                {analysisStatus?.status === 'failed' && analysisStatus.errorMessage && (
                  <p className="mt-2 text-sm text-red-600">
                    Error: {analysisStatus.errorMessage}
                  </p>
                )}

                {analysisStatus?.status === 'processing' && (
                  <>
                    <p className="mt-2 text-sm text-blue-600">
                      AI is analyzing your responses and generating compliance scores...
                    </p>
                    {/* Progress bar */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-blue-700">Progress</span>
                        <span className="text-blue-700 font-medium">{analysisStatus.progress}%</span>
                      </div>
                      <div className="w-full bg-blue-200 rounded-full h-2.5">
                        <div
                          className="bg-blue-600 h-2.5 rounded-full transition-all duration-500"
                          style={{ width: `${analysisStatus.progress}%` }}
                        ></div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {analysisStatus?.status === 'failed' && analysisStatus.canRetry && (
                <button
                  onClick={handleRetryAnalysis}
                  disabled={retrying}
                  className="ml-4 inline-flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {retrying ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Retrying...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Retry Analysis
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Content Grid */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Frameworks */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Frameworks</h3>
            {audit.frameworks.length === 0 ? (
              <p className="text-gray-500 text-sm">No frameworks selected.</p>
            ) : (
              <ul className="space-y-3">
                {audit.frameworks.map((f) => (
                  <li key={f.framework.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="font-medium text-gray-900">{f.framework.name}</span>
                    <div className="flex items-center gap-3">
                      {f.score !== null && (
                        <span className="text-sm font-medium text-primary">{f.score}%</span>
                      )}
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        f.complianceStatus === 'compliant' ? 'bg-green-100 text-green-700' :
                        f.complianceStatus === 'non_compliant' ? 'bg-red-100 text-red-700' :
                        f.complianceStatus === 'partial' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-gray-100 text-gray-600'
                      }`}>
                        {f.complianceStatus === 'pending' ? 'Pending' :
                         f.complianceStatus === 'compliant' ? 'Compliant' :
                         f.complianceStatus === 'non_compliant' ? 'Non-Compliant' :
                         'Partial'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* AI Systems */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">AI Systems</h3>
            {audit.aiSystems.length === 0 ? (
              <p className="text-gray-500 text-sm">No AI systems selected.</p>
            ) : (
              <ul className="space-y-3">
                {audit.aiSystems.map((s) => (
                  <li key={s.aiSystem.id} className="p-3 bg-gray-50 rounded-lg">
                    <div className="font-medium text-gray-900">{s.aiSystem.name}</div>
                    {s.aiSystem.description && (
                      <div className="text-sm text-gray-500 mt-1 line-clamp-2">{s.aiSystem.description}</div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Gaps and Recommendations - Show for completed/archived audits */}
        {(audit.status === 'completed' || audit.status === 'archived') && (
          <>
            {/* Gaps Section */}
            {(() => {
              // Filter responses with low scores (below 70%) as gaps
              const gaps = audit.responses?.filter(r => r.aiScore !== null && Number(r.aiScore) < 70) || [];
              const sortedGaps = [...gaps].sort((a, b) => (Number(a.aiScore) || 0) - (Number(b.aiScore) || 0));

              return sortedGaps.length > 0 ? (
                <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    Identified Gaps ({sortedGaps.length})
                  </h3>
                  <div className="space-y-4">
                    {sortedGaps.map((gap) => (
                      <div key={gap.id} className="p-4 bg-red-50 border border-red-200 rounded-lg">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <h4 className="font-medium text-gray-900">{gap.question.questionText}</h4>
                            <p className="text-sm text-gray-500 mt-1">Category: {gap.question.category}</p>
                            {gap.aiFeedback && (
                              <p className="text-sm text-gray-700 mt-2">{gap.aiFeedback}</p>
                            )}
                          </div>
                          <div className="ml-4 flex-shrink-0">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium ${
                              Number(gap.aiScore) < 40 ? 'bg-red-100 text-red-800' :
                              Number(gap.aiScore) < 70 ? 'bg-yellow-100 text-yellow-800' :
                              'bg-green-100 text-green-800'
                            }`}>
                              {Math.round(Number(gap.aiScore))}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null;
            })()}

            {/* Recommendations Section */}
            {(() => {
              // Collect all recommendations from responses
              const recommendations: { question: string; recommendations: string[] }[] = [];
              audit.responses?.forEach(r => {
                if (r.aiRecommendations && Array.isArray(r.aiRecommendations) && r.aiRecommendations.length > 0) {
                  recommendations.push({
                    question: r.question.questionText,
                    recommendations: r.aiRecommendations
                  });
                }
              });

              return recommendations.length > 0 ? (
                <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                    Recommendations
                  </h3>
                  <div className="space-y-4">
                    {recommendations.map((rec, index) => (
                      <div key={index} className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                        <h4 className="font-medium text-gray-900 text-sm mb-2">{rec.question}</h4>
                        <ul className="space-y-2">
                          {rec.recommendations.map((item, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                              <svg className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Recommendations</h3>
                  <p className="text-gray-500">No specific recommendations were generated for this audit.</p>
                </div>
              );
            })()}
          </>
        )}

        {/* Actions */}
        {(audit.status === 'draft' || audit.status === 'questionnaire_in_progress') && canEditAudit && (
          <div className="mt-8 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Next Steps</h3>

            {/* Show questionnaire progress if available */}
            {questionnaireStats && (
              <div className="mb-4">
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-600">Questionnaire Progress</span>
                  <span className="font-medium text-gray-900">
                    {questionnaireStats.answeredQuestions} of {questionnaireStats.totalQuestions} questions answered
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all duration-300 ${
                      questionnaireStats.isComplete ? 'bg-green-500' : 'bg-primary'
                    }`}
                    style={{ width: `${questionnaireStats.totalQuestions > 0 ? (questionnaireStats.answeredQuestions / questionnaireStats.totalQuestions) * 100 : 0}%` }}
                  ></div>
                </div>
              </div>
            )}

            {questionnaireStats?.isComplete ? (
              <>
                <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                  <div className="flex items-center gap-2 text-green-700">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span className="font-medium">Questionnaire complete! Ready for AI analysis.</span>
                  </div>
                </div>
                <p className="text-gray-600 mb-4">
                  All questions have been answered. You can submit this audit for AI-powered analysis to receive compliance scores and recommendations.
                </p>
                <button
                  onClick={() => setShowSubmitModal(true)}
                  className="inline-flex items-center px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                >
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                  Submit for AI Analysis
                </button>
                <Link
                  to={`/audits/${id}/questionnaire`}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors ml-3"
                >
                  Review Answers
                </Link>
              </>
            ) : (
              <>
                <p className="text-gray-600 mb-4">
                  {audit.status === 'draft'
                    ? 'This audit is in draft status. You can start answering the questionnaire to begin the compliance assessment.'
                    : 'Continue answering the questionnaire to complete the compliance assessment.'}
                </p>
                <Link
                  to={`/audits/${id}/questionnaire`}
                  className="inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
                >
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  {audit.status === 'draft' ? 'Start Questionnaire' : 'Continue Questionnaire'}
                </Link>
              </>
            )}
            <Link
              to={`/audits/${id}/evidence`}
              className="inline-flex items-center px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors ml-3"
            >
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              Upload Evidence
            </Link>
          </div>
        )}

        {/* Submit Analysis Confirmation Modal */}
        {showSubmitModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
              <div className="px-6 py-4 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">Submit Audit for Analysis</h3>
              </div>
              <div className="p-6">
                <p className="text-gray-600 mb-4">
                  Are you sure you want to submit this audit for AI analysis? This will:
                </p>
                <ul className="list-disc list-inside text-sm text-gray-600 space-y-1 mb-4">
                  <li>Analyze all questionnaire responses</li>
                  <li>Generate compliance scores per framework</li>
                  <li>Identify gaps and provide recommendations</li>
                  <li>Calculate overall compliance status</li>
                </ul>
                <p className="text-sm text-gray-500">
                  You can still review answers after analysis is complete.
                </p>
              </div>
              <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
                <button
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleStartAnalysis}
                  disabled={startingAnalysis}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {startingAnalysis ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Submitting...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Submit for Analysis
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AuditDetail;
