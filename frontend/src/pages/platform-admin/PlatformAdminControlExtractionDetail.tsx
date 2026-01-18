import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { PlatformAdminLayout } from './PlatformAdminLayout';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { API_URL } from '../../utils/api';

interface ExtractedControl {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string | null;
  sourceSection: string | null;
  sourcePage: number | null;
  sourceQuote: string | null;
  testProcedures: Array<{ stepNumber: number; action: string; expectedOutcome: string }>;
  evidenceRequirements: Array<{ type: string; description: string; mandatory: boolean }>;
  assessmentQuestions: Array<{ question: string; type: string; weight: number }>;
  implementationGuidance: string | null;
  riskLevel: string | null;
  priority: number | null;
  confidence: number;
  extractionRationale: string | null;
  isApproved: boolean;
  isRejected: boolean;
  reviewNotes: string | null;
}

interface SourceDocument {
  id: string;
  organizationId: string;
  organization?: {
    name: string;
  };
  fileName: string;
  fileType: string;
  fileSize: number;
  documentType: string;
  title: string | null;
  version: string | null;
  description: string | null;
  pageCount: number | null;
  wordCount: number | null;
  language: string | null;
  status: string;
  processingError: string | null;
  aiModelUsed: string | null;
  aiTokensUsed: number | null;
  aiConfidence: number | null;
  createdAt: string;
  updatedAt: string;
  extractedControls: ExtractedControl[];
}

interface Framework {
  id: string;
  name: string;
  version: string;
}

const statusColors: Record<string, string> = {
  pending: 'bg-gray-100 text-gray-700',
  uploading: 'bg-blue-100 text-blue-700',
  parsing: 'bg-yellow-100 text-yellow-700',
  extracting: 'bg-purple-100 text-purple-700',
  review: 'bg-orange-100 text-orange-700',
  approved: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
};

const riskColors: Record<string, string> = {
  critical: 'bg-red-600 text-white',
  high: 'bg-red-500 text-white',
  medium: 'bg-yellow-500 text-white',
  low: 'bg-green-500 text-white',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatElapsedTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function PlatformAdminControlExtractionDetail() {
  const { id } = useParams<{ id: string }>();
  const { token } = usePlatformAdmin();

  const [document, setDocument] = useState<SourceDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedControls, setSelectedControls] = useState<Set<string>>(new Set());
  const [expandedControls, setExpandedControls] = useState<Set<string>>(new Set());
  const [frameworks, setFrameworks] = useState<Framework[]>([]);

  // Modal states
  const [showCreateFrameworkModal, setShowCreateFrameworkModal] = useState(false);
  const [showAddToFrameworkModal, setShowAddToFrameworkModal] = useState(false);
  const [newFramework, setNewFramework] = useState({
    name: '',
    slug: '',
    version: '1.0',
    description: '',
  });
  const [selectedFrameworkId, setSelectedFrameworkId] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Multi-pass extraction state
  const [extracting, setExtracting] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState<{
    sessionId: string;
    totalPasses: number;
    extractedControls: number;
    expectedControls: number | null;
    coverage: string;
    status?: string;
  } | null>(null);

  // Timer and polling state
  const [extractionStartTime, setExtractionStartTime] = useState<Date | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (token && id) {
      fetchDocument();
      fetchFrameworks();
    }
  }, [token, id]);

  // Timer effect - updates every second while extracting
  useEffect(() => {
    if (!extracting || !extractionStartTime) return;

    const timerInterval = setInterval(() => {
      const now = new Date();
      const elapsed = Math.floor((now.getTime() - extractionStartTime.getTime()) / 1000);
      setElapsedSeconds(elapsed);
    }, 1000);

    return () => clearInterval(timerInterval);
  }, [extracting, extractionStartTime]);

  // Polling effect - polls session status every 3 seconds while extracting
  useEffect(() => {
    if (!extracting || !id || !token) return;

    const pollSessionStatus = async () => {
      try {
        const response = await fetch(`${API_URL}/api/platform-admin/control-extraction/${id}/session-status`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (response.ok) {
          const data = await response.json();

          // Update progress with live data
          if (data.session) {
            setExtractionProgress({
              sessionId: data.session.id,
              totalPasses: data.session.totalPasses,
              extractedControls: data.session.extractedControls,
              expectedControls: data.session.expectedControls,
              coverage: data.coverage?.toFixed(1) || '0',
              status: data.session.status,
            });

            // Check if extraction completed or failed
            if (data.session.status === 'completed' || data.session.status === 'failed') {
              setExtracting(false);
              // Refresh document to show new controls
              fetchDocument();
            }
          }
        }
      } catch (err) {
        console.error('Failed to poll session status:', err);
      }
    };

    // Poll immediately, then every 3 seconds
    pollSessionStatus();
    const pollInterval = setInterval(pollSessionStatus, 3000);

    return () => clearInterval(pollInterval);
  }, [extracting, id, token]);

  const fetchDocument = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/platform-admin/control-extraction/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch document');
      }

      const data = await response.json();
      // Backend returns { document, controls, statistics } - combine them
      setDocument({
        ...data.document,
        extractedControls: data.controls || [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch document');
    } finally {
      setLoading(false);
    }
  };

  const fetchFrameworks = async () => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/frameworks`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setFrameworks(data.frameworks || []);
      }
    } catch (err) {
      console.error('Failed to fetch frameworks:', err);
    }
  };

  const handleMultiPassExtraction = async () => {
    if (!document || !id) return;

    try {
      setExtracting(true);
      setError(null);
      setExtractionStartTime(new Date());
      setElapsedSeconds(0);
      setExtractionProgress(null);

      // Fire-and-forget: Start extraction without waiting for completion
      // Polling will track progress and detect completion
      fetch(`${API_URL}/api/platform-admin/control-extraction/${id}/extract-multipass`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }).then(async (response) => {
        if (!response.ok) {
          const errorData = await response.json();
          setError(errorData.error || 'Multi-pass extraction failed');
          setExtracting(false);
        }
        // Success - polling will handle the rest
      }).catch((err) => {
        setError(err instanceof Error ? err.message : 'Multi-pass extraction failed');
        setExtracting(false);
      });

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Multi-pass extraction failed');
      setExtracting(false);
    }
  };

  const handleSelectAll = () => {
    if (!document) return;

    const unapprovedControls = document.extractedControls
      .filter(c => !c.isApproved && !c.isRejected)
      .map(c => c.id);

    if (selectedControls.size === unapprovedControls.length) {
      setSelectedControls(new Set());
    } else {
      setSelectedControls(new Set(unapprovedControls));
    }
  };

  const handleSelectControl = (controlId: string) => {
    const newSelected = new Set(selectedControls);
    if (newSelected.has(controlId)) {
      newSelected.delete(controlId);
    } else {
      newSelected.add(controlId);
    }
    setSelectedControls(newSelected);
  };

  const toggleControlExpand = (controlId: string) => {
    const newExpanded = new Set(expandedControls);
    if (newExpanded.has(controlId)) {
      newExpanded.delete(controlId);
    } else {
      newExpanded.add(controlId);
    }
    setExpandedControls(newExpanded);
  };

  const handleCreateFramework = async () => {
    if (!document || selectedControls.size === 0) return;

    try {
      setActionLoading(true);
      const response = await fetch(`${API_URL}/api/platform-admin/control-extraction/${id}/create-framework`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          controlIds: Array.from(selectedControls),
          name: newFramework.name,
          slug: newFramework.slug,
          version: newFramework.version,
          description: newFramework.description,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create framework');
      }

      setShowCreateFrameworkModal(false);
      setSelectedControls(new Set());
      setNewFramework({ name: '', slug: '', version: '1.0', description: '' });
      fetchDocument();
      fetchFrameworks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create framework');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddToFramework = async () => {
    if (!document || selectedControls.size === 0 || !selectedFrameworkId) return;

    try {
      setActionLoading(true);
      const response = await fetch(`${API_URL}/api/platform-admin/control-extraction/${id}/add-to-framework`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          controlIds: Array.from(selectedControls),
          frameworkId: selectedFrameworkId,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to add to framework');
      }

      setShowAddToFrameworkModal(false);
      setSelectedControls(new Set());
      setSelectedFrameworkId('');
      fetchDocument();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add to framework');
    } finally {
      setActionLoading(false);
    }
  };

  // Single control approve
  const handleSingleApprove = async (controlId: string) => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/control-extraction/controls/${controlId}/review`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ decision: 'approved' }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to approve control');
      }

      // Update local state immediately
      if (document) {
        setDocument({
          ...document,
          extractedControls: document.extractedControls.map(c =>
            c.id === controlId ? { ...c, isApproved: true, isRejected: false } : c
          ),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve control');
    }
  };

  // Single control reject
  const handleSingleReject = async (controlId: string) => {
    const reason = prompt('Reason for rejection (optional):');

    try {
      const response = await fetch(`${API_URL}/api/platform-admin/control-extraction/controls/${controlId}/review`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ decision: 'rejected', notes: reason }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to reject control');
      }

      // Update local state immediately
      if (document) {
        setDocument({
          ...document,
          extractedControls: document.extractedControls.map(c =>
            c.id === controlId ? { ...c, isApproved: false, isRejected: true, reviewNotes: reason } : c
          ),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject control');
    }
  };

  if (loading) {
    return (
      <PlatformAdminLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
        </div>
      </PlatformAdminLayout>
    );
  }

  if (error || !document) {
    return (
      <PlatformAdminLayout>
        <div className="p-6">
          <Link
            to="/platform-admin/control-extraction"
            className="inline-flex items-center text-gray-400 hover:text-white mb-6"
          >
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Documents
          </Link>
          <div className="bg-gray-800 rounded-lg p-6 text-center">
            <svg className="w-12 h-12 mx-auto text-red-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-red-400">{error || 'Document not found'}</p>
          </div>
        </div>
      </PlatformAdminLayout>
    );
  }

  const unapprovedControls = document.extractedControls.filter(c => !c.isApproved && !c.isRejected);
  const approvedControls = document.extractedControls.filter(c => c.isApproved);
  const rejectedControls = document.extractedControls.filter(c => c.isRejected);

  return (
    <PlatformAdminLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              to="/platform-admin/control-extraction"
              className="text-gray-400 hover:text-white"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-white">{document.title || document.fileName}</h1>
              <div className="flex items-center gap-2 mt-1 text-gray-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
                <span>{document.organization?.name || 'Unknown Organization'}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleMultiPassExtraction}
              disabled={extracting || document.status === 'extracting'}
              className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium"
            >
              {extracting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Extracting...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  Extract All (Multi-Pass)
                </>
              )}
            </button>
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusColors[document.status] || 'bg-gray-100 text-gray-700'}`}>
              {document.status.charAt(0).toUpperCase() + document.status.slice(1)}
            </span>
          </div>
        </div>

        {/* Document Info */}
        <div className="bg-gray-800 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Document Information
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-sm text-gray-400">File Name</p>
              <p className="text-white">{document.fileName}</p>
            </div>
            <div>
              <p className="text-sm text-gray-400">File Type</p>
              <p className="text-white uppercase">{document.fileType}</p>
            </div>
            <div>
              <p className="text-sm text-gray-400">File Size</p>
              <p className="text-white">{formatFileSize(document.fileSize)}</p>
            </div>
            <div>
              <p className="text-sm text-gray-400">Document Type</p>
              <p className="text-white capitalize">{document.documentType}</p>
            </div>
            {document.pageCount && (
              <div>
                <p className="text-sm text-gray-400">Pages</p>
                <p className="text-white">{document.pageCount}</p>
              </div>
            )}
            {document.wordCount && (
              <div>
                <p className="text-sm text-gray-400">Word Count</p>
                <p className="text-white">{document.wordCount.toLocaleString()}</p>
              </div>
            )}
            <div>
              <p className="text-sm text-gray-400">Uploaded</p>
              <p className="text-white">{formatDate(document.createdAt)}</p>
            </div>
            {document.aiConfidence && (
              <div>
                <p className="text-sm text-gray-400">AI Confidence</p>
                <p className="text-white">{(document.aiConfidence * 100).toFixed(0)}%</p>
              </div>
            )}
          </div>
          {document.description && (
            <div className="mt-4">
              <p className="text-sm text-gray-400">Description</p>
              <p className="mt-1 text-white">{document.description}</p>
            </div>
          )}
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-gray-800 rounded-lg p-4 text-center">
            <p className="text-3xl font-bold text-white">{document.extractedControls.length}</p>
            <p className="text-sm text-gray-400">Total Controls</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 text-center">
            <p className="text-3xl font-bold text-yellow-400">{unapprovedControls.length}</p>
            <p className="text-sm text-gray-400">Pending Review</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 text-center">
            <p className="text-3xl font-bold text-green-400">{approvedControls.length}</p>
            <p className="text-sm text-gray-400">Approved</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 text-center">
            <p className="text-3xl font-bold text-red-400">{rejectedControls.length}</p>
            <p className="text-sm text-gray-400">Rejected</p>
          </div>
        </div>

        {/* Extraction Progress */}
        {extractionProgress && (
          <div className="bg-purple-900/30 border border-purple-700 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-purple-200 mb-3 flex items-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              Multi-Pass Extraction Results
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div>
                <p className="text-2xl font-bold text-purple-300">{extractionProgress.totalPasses}</p>
                <p className="text-sm text-purple-400">Passes</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-purple-300">{extractionProgress.extractedControls}</p>
                <p className="text-sm text-purple-400">Extracted</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-purple-300">{extractionProgress.expectedControls || 'N/A'}</p>
                <p className="text-sm text-purple-400">Expected</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-purple-300">{extractionProgress.coverage}%</p>
                <p className="text-sm text-purple-400">Coverage</p>
              </div>
            </div>
            {extractionProgress.expectedControls && extractionProgress.extractedControls >= extractionProgress.expectedControls && (
              <div className="mt-3 flex items-center justify-center gap-2 text-green-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="font-medium">Full extraction complete!</span>
              </div>
            )}
          </div>
        )}

        {/* Extracting Progress Indicator with Timer and Live Stats */}
        {extracting && (
          <div className="bg-purple-900/20 border border-purple-700 rounded-lg p-6">
            <div className="flex flex-col items-center gap-4">
              <div className="flex items-center gap-4">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-500"></div>
                <div className="text-center">
                  <p className="text-lg font-semibold text-purple-200">Multi-Pass Extraction in Progress</p>
                  <p className="text-sm text-purple-400">Extracting controls from document...</p>
                </div>
              </div>

              {/* Timer Display */}
              <div className="flex items-center gap-2 text-2xl font-mono text-purple-300">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>Elapsed: {formatElapsedTime(elapsedSeconds)}</span>
              </div>

              {/* Live Stats */}
              {extractionProgress && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full max-w-2xl mt-2">
                  <div className="bg-purple-900/40 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-purple-300">{extractionProgress.totalPasses}</p>
                    <p className="text-xs text-purple-400">Current Pass</p>
                  </div>
                  <div className="bg-purple-900/40 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-purple-300">{extractionProgress.extractedControls}</p>
                    <p className="text-xs text-purple-400">Extracted</p>
                  </div>
                  <div className="bg-purple-900/40 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-purple-300">{extractionProgress.expectedControls || '—'}</p>
                    <p className="text-xs text-purple-400">Expected</p>
                  </div>
                  <div className="bg-purple-900/40 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-purple-300">{extractionProgress.coverage}%</p>
                    <p className="text-xs text-purple-400">Coverage</p>
                  </div>
                </div>
              )}

              {/* Status Text */}
              {extractionProgress?.status && (
                <p className="text-sm text-purple-400 mt-2">
                  Status: <span className="capitalize font-medium">{extractionProgress.status.replace('_', ' ')}</span>
                </p>
              )}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        {selectedControls.size > 0 && (
          <div className="bg-indigo-900/50 border border-indigo-700 rounded-lg p-4 flex items-center justify-between">
            <span className="text-indigo-200">
              {selectedControls.size} control(s) selected
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setShowCreateFrameworkModal(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Create New Framework
              </button>
              {frameworks.length > 0 && (
                <button
                  onClick={() => setShowAddToFrameworkModal(true)}
                  className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg"
                >
                  Add to Existing Framework
                </button>
              )}
            </div>
          </div>
        )}

        {/* Extracted Controls */}
        <div className="bg-gray-800 rounded-lg">
          <div className="p-4 border-b border-gray-700 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Extracted Controls</h2>
              <p className="text-sm text-gray-400">Review and manage controls extracted from this document</p>
            </div>
            {unapprovedControls.length > 0 && (
              <button
                onClick={handleSelectAll}
                className="text-indigo-400 hover:text-indigo-300 text-sm"
              >
                {selectedControls.size === unapprovedControls.length ? 'Deselect All' : 'Select All Pending'}
              </button>
            )}
          </div>

          <div className="p-4">
            {document.extractedControls.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <svg className="w-12 h-12 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <p>No controls have been extracted yet.</p>
                {document.status === 'parsing' && (
                  <p className="mt-2">Document is being parsed...</p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {document.extractedControls.map((control) => (
                  <div
                    key={control.id}
                    className={`border rounded-lg overflow-hidden ${
                      control.isApproved ? 'border-green-700 bg-green-900/20' :
                      control.isRejected ? 'border-red-700 bg-red-900/20' :
                      'border-gray-700 bg-gray-900/50'
                    }`}
                  >
                    <div className="p-4">
                      <div className="flex items-start gap-3">
                        {!control.isApproved && !control.isRejected && (
                          <input
                            type="checkbox"
                            checked={selectedControls.has(control.id)}
                            onChange={() => handleSelectControl(control.id)}
                            className="mt-1 w-4 h-4 rounded border-gray-600 bg-gray-700 text-indigo-600 focus:ring-indigo-500"
                          />
                        )}
                        <div
                          className="flex-1 cursor-pointer"
                          onClick={() => toggleControlExpand(control.id)}
                        >
                          <div className="flex items-center gap-2">
                            <svg className={`w-4 h-4 text-gray-400 transition-transform ${expandedControls.has(control.id) ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                            <span className="font-mono text-sm font-medium text-indigo-400">
                              {control.code}
                            </span>
                            <h4 className="font-medium text-white">{control.title}</h4>
                          </div>
                          <p className="text-sm text-gray-400 mt-1 ml-6">
                            {control.description?.substring(0, 150)}
                            {control.description && control.description.length > 150 ? '...' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {control.riskLevel && (
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${riskColors[control.riskLevel] || 'bg-gray-600 text-white'}`}>
                              {control.riskLevel}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-700 text-gray-300">
                            {(control.confidence * 100).toFixed(0)}% confidence
                          </span>
                          {control.isApproved && (
                            <span className="px-2 py-0.5 rounded text-xs font-medium bg-green-700 text-green-100 flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                              </svg>
                              Approved
                            </span>
                          )}
                          {control.isRejected && (
                            <span className="px-2 py-0.5 rounded text-xs font-medium bg-red-700 text-red-100 flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              Rejected
                            </span>
                          )}
                          {/* Quick Approve/Reject Buttons */}
                          {!control.isApproved && !control.isRejected && (
                            <div className="flex items-center gap-1 ml-2">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSingleReject(control.id);
                                }}
                                className="px-2 py-1 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-900/30 border border-red-700 rounded transition-colors flex items-center gap-1"
                                title="Reject this control"
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                                Reject
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSingleApprove(control.id);
                                }}
                                className="px-2 py-1 text-xs font-medium text-green-400 hover:text-green-300 bg-green-900/30 hover:bg-green-900/50 border border-green-700 rounded transition-colors flex items-center gap-1"
                                title="Approve this control"
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                                Approve
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {expandedControls.has(control.id) && (
                      <div className="border-t border-gray-700 bg-gray-900/30 p-4 space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          {control.category && (
                            <div>
                              <p className="text-sm font-medium text-gray-400">Category</p>
                              <p className="text-white">{control.category}</p>
                            </div>
                          )}
                          {control.sourceSection && (
                            <div>
                              <p className="text-sm font-medium text-gray-400">Source Section</p>
                              <p className="text-white">{control.sourceSection}</p>
                            </div>
                          )}
                          {control.sourcePage && (
                            <div>
                              <p className="text-sm font-medium text-gray-400">Source Page</p>
                              <p className="text-white">Page {control.sourcePage}</p>
                            </div>
                          )}
                          {control.priority && (
                            <div>
                              <p className="text-sm font-medium text-gray-400">Priority</p>
                              <p className="text-white">{control.priority}</p>
                            </div>
                          )}
                        </div>

                        {control.description && (
                          <div>
                            <p className="text-sm font-medium text-gray-400">Full Description</p>
                            <p className="mt-1 text-white whitespace-pre-wrap">{control.description}</p>
                          </div>
                        )}

                        {control.sourceQuote && (
                          <div>
                            <p className="text-sm font-medium text-gray-400">Source Quote</p>
                            <blockquote className="mt-1 pl-4 border-l-2 border-gray-600 italic text-gray-300">
                              "{control.sourceQuote}"
                            </blockquote>
                          </div>
                        )}

                        {control.testProcedures && control.testProcedures.length > 0 && (
                          <div>
                            <p className="text-sm font-medium text-gray-400">Test Procedures</p>
                            <ol className="mt-1 list-decimal list-inside space-y-2 text-gray-300">
                              {control.testProcedures.map((proc, i) => (
                                <li key={i} className="text-sm">
                                  <span className="font-medium">{proc.action}</span>
                                  {proc.expectedOutcome && (
                                    <span className="text-gray-400 ml-2">→ {proc.expectedOutcome}</span>
                                  )}
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}

                        {control.evidenceRequirements && control.evidenceRequirements.length > 0 && (
                          <div>
                            <p className="text-sm font-medium text-gray-400">Evidence Requirements</p>
                            <ul className="mt-1 space-y-2 text-gray-300">
                              {control.evidenceRequirements.map((req, i) => (
                                <li key={i} className="text-sm flex items-start gap-2">
                                  <span className={`px-1.5 py-0.5 rounded text-xs ${req.mandatory ? 'bg-red-900/50 text-red-300' : 'bg-gray-700 text-gray-400'}`}>
                                    {req.type}
                                  </span>
                                  <span>{req.description}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {control.implementationGuidance && (
                          <div>
                            <p className="text-sm font-medium text-gray-400">Implementation Guidance</p>
                            <p className="mt-1 text-gray-300 whitespace-pre-wrap">{control.implementationGuidance}</p>
                          </div>
                        )}

                        {control.extractionRationale && (
                          <div>
                            <p className="text-sm font-medium text-gray-400">Extraction Rationale</p>
                            <p className="mt-1 text-sm text-gray-400 italic">{control.extractionRationale}</p>
                          </div>
                        )}

                        {control.reviewNotes && (
                          <div>
                            <p className="text-sm font-medium text-gray-400">Review Notes</p>
                            <p className="mt-1 text-gray-300">{control.reviewNotes}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Create Framework Modal */}
        {showCreateFrameworkModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg w-full max-w-md p-6">
              <h3 className="text-lg font-semibold text-white mb-2">Create New Framework</h3>
              <p className="text-sm text-gray-400 mb-4">
                Create a new framework from {selectedControls.size} selected control(s)
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Framework Name</label>
                  <input
                    type="text"
                    value={newFramework.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      const autoSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                      setNewFramework({ ...newFramework, name, slug: autoSlug });
                    }}
                    placeholder="e.g., ISO 27001:2022"
                    className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Slug</label>
                  <input
                    type="text"
                    value={newFramework.slug}
                    onChange={(e) => setNewFramework({ ...newFramework, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                    placeholder="e.g., iso-27001-2022"
                    className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">URL-friendly identifier (lowercase, no spaces)</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Version</label>
                  <input
                    type="text"
                    value={newFramework.version}
                    onChange={(e) => setNewFramework({ ...newFramework, version: e.target.value })}
                    placeholder="e.g., 1.0"
                    className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Description</label>
                  <textarea
                    value={newFramework.description}
                    onChange={(e) => setNewFramework({ ...newFramework, description: e.target.value })}
                    placeholder="Describe the framework..."
                    rows={3}
                    className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button
                  onClick={() => setShowCreateFrameworkModal(false)}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateFramework}
                  disabled={!newFramework.name || !newFramework.slug || actionLoading}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg flex items-center gap-2"
                >
                  {actionLoading && (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  )}
                  {actionLoading ? 'Creating...' : 'Create Framework'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Add to Framework Modal */}
        {showAddToFrameworkModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg w-full max-w-md p-6">
              <h3 className="text-lg font-semibold text-white mb-2">Add to Existing Framework</h3>
              <p className="text-sm text-gray-400 mb-4">
                Add {selectedControls.size} selected control(s) to an existing framework
              </p>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Select Framework</label>
                <select
                  value={selectedFrameworkId}
                  onChange={(e) => setSelectedFrameworkId(e.target.value)}
                  className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select a framework...</option>
                  {frameworks.map((fw) => (
                    <option key={fw.id} value={fw.id}>
                      {fw.name} (v{fw.version})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button
                  onClick={() => setShowAddToFrameworkModal(false)}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddToFramework}
                  disabled={!selectedFrameworkId || actionLoading}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg flex items-center gap-2"
                >
                  {actionLoading && (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  )}
                  {actionLoading ? 'Adding...' : 'Add to Framework'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
