import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../utils/api';
import {
  SearchFilterPanel,
  BulkEditModal,
  VersionDiffViewer,
  ControlMappingPanel,
  InlineControlEditor,
  defaultFilters,
  type ControlFilters,
} from '../components/control-extraction';
import { useControlExtractionShortcuts } from '../hooks/useKeyboardShortcuts';
import { KeyboardShortcutsHelp, KeyboardShortcutsHint } from '../components/KeyboardShortcutsHelp';

// Citation interface for V2 extraction
interface Citation {
  page: number;
  section: string;
  snippet: string;
}

// Validation result from backend
interface ValidationResult {
  frameworkTitle: string | null;
  frameworkVersion: string | null;
  expectedControls: number | null;
  extractedControls: number;
  expectedSubControls: number | null;
  extractedSubControls: number;
  countMatch: boolean | null;
  citationCoverage: number;
  missingCitations: number;
  detectedPattern: string | null;
  invalidCodes: string[];
  orphanSubControls: number;
  duplicateCodes: string[];
  canApprove: boolean;
  validationErrors: string[];
  validationWarnings: string[];
}

interface ExtractedControl {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string | null;
  sourceSection: string | null;
  sourcePage: number | null;
  sourceQuote: string | null;
  // V2 fields
  recordType?: string;
  parentCode?: string | null;
  citations?: Citation[];
  flags?: string[];
  applicability?: string | null;
  documentPriority?: string | null;
  testProcedures: Array<{ stepNumber: number; action: string; expectedOutcome: string }>;
  evidenceRequirements: Array<{ type: string; description: string; mandatory: boolean }>;
  assessmentQuestions: Array<{ question: string; type: string; weight: number }>;
  implementationGuidance: string | null;
  riskLevel: string | null;
  confidence: number;
  extractionRationale: string | null;
  isApproved: boolean;
  isRejected: boolean;
  reviewNotes: string | null;
  linkedControlId: string | null;
}

interface DocumentDetail {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  documentType: string;
  title: string | null;
  description: string | null;
  status: string;
  pageCount: number | null;
  wordCount: number | null;
  aiConfidence: number | null;
  processingError: string | null;
  createdAt: string;
  uploadedBy: {
    fullName: string;
    email: string;
  };
}

interface Statistics {
  total: number;
  approved: number;
  rejected: number;
  pending: number;
  avgConfidence: number;
}

const statusColors: Record<string, string> = {
  pending: 'bg-gray-100 text-gray-700',
  uploading: 'bg-blue-100 text-blue-700',
  parsing: 'bg-blue-100 text-blue-700',
  extracting: 'bg-yellow-100 text-yellow-700',
  review: 'bg-purple-100 text-purple-700',
  approved: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
};

const riskColors: Record<string, string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-yellow-100 text-yellow-700',
  low: 'bg-green-100 text-green-700',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

export function ControlExtractionDetail() {
  const { id } = useParams<{ id: string }>();
  const { token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [controls, setControls] = useState<ExtractedControl[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Selection state
  const [selectedControls, setSelectedControls] = useState<Set<string>>(new Set());
  const [expandedControl, setExpandedControl] = useState<string | null>(null);

  // Keyboard navigation state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [editingControlId, setEditingControlId] = useState<string | null>(null);

  // Action states
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [revalidating, setRevalidating] = useState(false);

  // Multi-pass extraction state
  const [extracting, setExtracting] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState<{
    sessionId: string;
    totalPasses: number;
    extractedControls: number;
    expectedControls: number | null;
    coverage: string;
  } | null>(null);

  // Phase 4: Search & Filter state
  const [filters, setFilters] = useState<ControlFilters>(() => {
    // Initialize filters from URL params
    return {
      search: searchParams.get('search') || '',
      reviewStatus: searchParams.get('reviewStatus') || '',
      riskLevel: searchParams.get('riskLevel') || '',
      category: searchParams.get('category') || '',
      flags: searchParams.get('flags')?.split(',').filter(Boolean) || [],
      minConfidence: searchParams.get('minConfidence') ? parseInt(searchParams.get('minConfidence')!) : null,
      maxConfidence: searchParams.get('maxConfidence') ? parseInt(searchParams.get('maxConfidence')!) : null,
      isDuplicate: searchParams.get('isDuplicate') === 'true' ? true : searchParams.get('isDuplicate') === 'false' ? false : null,
      isApproved: searchParams.get('isApproved') === 'true' ? true : null,
      isRejected: searchParams.get('isRejected') === 'true' ? true : null,
    };
  });
  const [filteredControls, setFilteredControls] = useState<ExtractedControl[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [totalResults, setTotalResults] = useState(0);

  // Phase 4: Modals state
  const [showBulkEditModal, setShowBulkEditModal] = useState(false);
  const [showVersionDiff, setShowVersionDiff] = useState<string | null>(null);
  const [showControlMapping, setShowControlMapping] = useState<ExtractedControl | null>(null);

  // Available categories for bulk edit
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [availableReviewers, setAvailableReviewers] = useState<Array<{ id: string; fullName: string; email: string }>>([]);

  // Keyboard shortcuts
  const { shortcuts, showHelp, setShowHelp } = useControlExtractionShortcuts({
    controls: filteredControls,
    currentIndex,
    setCurrentIndex,
    selectedIds: selectedControls,
    setSelectedIds: setSelectedControls,
    onApprove: async (ids: string[]) => {
      if (ids.length > 0) {
        await handleBulkApprove(ids);
      }
    },
    onReject: async (ids: string[]) => {
      if (ids.length > 0) {
        await handleBulkReject(ids);
      }
    },
    onEdit: (id: string) => {
      setEditingControlId(id);
      setExpandedControl(id);
    },
    enabled: !loading && !showBulkEditModal && editingControlId === null,
  });

  // Scroll to current control when navigating with keyboard
  useEffect(() => {
    if (filteredControls[currentIndex]) {
      const element = window.document.getElementById(`control-${filteredControls[currentIndex].id}`);
      element?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentIndex, filteredControls]);

  useEffect(() => {
    fetchDocument();
    fetchValidation();
    fetchReviewers();
  }, [id, token]);

  const fetchDocument = async () => {
    try {
      const response = await fetch(`${API_URL}/api/control-extraction/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch document');
      }

      const data = await response.json();
      setDocument(data.document);
      setControls(data.controls);
      setFilteredControls(data.controls);
      setTotalResults(data.controls.length);
      setStatistics(data.statistics);

      // Extract unique categories
      const categories = [...new Set(data.controls.map((c: ExtractedControl) => c.category).filter(Boolean))];
      setAvailableCategories(categories as string[]);
    } catch (err: any) {
      setError(err.message || 'Failed to load document');
    } finally {
      setLoading(false);
    }
  };

  // Fetch organization reviewers for bulk assign
  const fetchReviewers = async () => {
    try {
      const response = await fetch(`${API_URL}/api/users`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setAvailableReviewers(data.users || []);
      }
    } catch {
      // Non-critical error
    }
  };

  // Phase 4: Search & Filter with cursor-based pagination
  const handleSearch = useCallback(async () => {
    if (!id) return;

    setSearchLoading(true);

    try {
      // Build query params from filters
      const params = new URLSearchParams();
      params.append('documentId', id);
      if (filters.search) params.append('search', filters.search);
      if (filters.reviewStatus) params.append('reviewStatus', filters.reviewStatus);
      if (filters.riskLevel) params.append('riskLevel', filters.riskLevel);
      if (filters.category) params.append('category', filters.category);
      if (filters.flags.length > 0) params.append('flags', filters.flags.join(','));
      if (filters.minConfidence !== null) params.append('minConfidence', (filters.minConfidence / 100).toString());
      if (filters.maxConfidence !== null) params.append('maxConfidence', (filters.maxConfidence / 100).toString());
      if (filters.isDuplicate !== null) params.append('isDuplicate', filters.isDuplicate.toString());
      if (filters.isApproved !== null) params.append('isApproved', filters.isApproved.toString());
      if (filters.isRejected !== null) params.append('isRejected', filters.isRejected.toString());
      params.append('limit', '200');

      const response = await fetch(`${API_URL}/api/control-extraction/controls?${params}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Search failed');
      }

      const data = await response.json();
      setFilteredControls(data.items || []);
      setTotalResults(data.pageInfo?.totalCount || data.items?.length || 0);

      // Update URL with current filters
      const urlParams = new URLSearchParams();
      if (filters.search) urlParams.set('search', filters.search);
      if (filters.reviewStatus) urlParams.set('reviewStatus', filters.reviewStatus);
      if (filters.riskLevel) urlParams.set('riskLevel', filters.riskLevel);
      if (filters.category) urlParams.set('category', filters.category);
      if (filters.flags.length > 0) urlParams.set('flags', filters.flags.join(','));
      if (filters.minConfidence !== null) urlParams.set('minConfidence', filters.minConfidence.toString());
      if (filters.maxConfidence !== null) urlParams.set('maxConfidence', filters.maxConfidence.toString());
      if (filters.isDuplicate !== null) urlParams.set('isDuplicate', filters.isDuplicate.toString());
      if (filters.isApproved !== null) urlParams.set('isApproved', filters.isApproved.toString());
      if (filters.isRejected !== null) urlParams.set('isRejected', filters.isRejected.toString());
      setSearchParams(urlParams);

    } catch (err: any) {
      setError(err.message || 'Search failed');
      // Fall back to client-side filtering
      setFilteredControls(controls);
      setTotalResults(controls.length);
    } finally {
      setSearchLoading(false);
    }
  }, [id, token, filters, controls, setSearchParams]);

  // Apply initial filters when controls load
  useEffect(() => {
    if (controls.length > 0) {
      const hasActiveFilters = filters.search || filters.reviewStatus || filters.riskLevel ||
        filters.category || filters.flags.length > 0 || filters.minConfidence !== null ||
        filters.maxConfidence !== null || filters.isDuplicate !== null ||
        filters.isApproved !== null || filters.isRejected !== null;

      if (hasActiveFilters) {
        handleSearch();
      } else {
        setFilteredControls(controls);
        setTotalResults(controls.length);
      }
    }
  }, [controls]);

  // Reset filters
  const handleResetFilters = () => {
    setFilters(defaultFilters);
    setFilteredControls(controls);
    setTotalResults(controls.length);
    setSearchParams(new URLSearchParams());
  };

  const fetchValidation = async () => {
    try {
      const response = await fetch(`${API_URL}/api/control-extraction/${id}/validation`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setValidation(data);
      }
    } catch {
      // Validation may not exist yet - that's okay
    }
  };

  const handleRevalidate = async () => {
    setRevalidating(true);
    try {
      const response = await fetch(`${API_URL}/api/control-extraction/${id}/revalidate`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to revalidate');
      }

      const data = await response.json();
      setValidation(data);
    } catch (err: any) {
      setError(err.message || 'Failed to revalidate');
    } finally {
      setRevalidating(false);
    }
  };


  const handleSelectControl = (controlId: string) => {
    const newSelection = new Set(selectedControls);
    if (newSelection.has(controlId)) {
      newSelection.delete(controlId);
    } else {
      newSelection.add(controlId);
    }
    setSelectedControls(newSelection);
  };

  const handleApprove = async () => {
    if (selectedControls.size === 0) return;

    // Check if validation allows approval
    if (validation && !validation.canApprove) {
      setError(`Cannot approve: ${validation.validationErrors.join(', ')}`);
      return;
    }

    setApproving(true);
    try {
      const response = await fetch(`${API_URL}/api/control-extraction/${id}/approve`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          controlIds: Array.from(selectedControls),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Handle validation errors from API
        if (data.validationErrors) {
          setError(`Approval blocked: ${data.validationErrors.join(', ')}`);
          setValidation(prev => prev ? { ...prev, canApprove: false, validationErrors: data.validationErrors } : null);
        } else {
          throw new Error(data.error || 'Failed to approve controls');
        }
        return;
      }

      setSelectedControls(new Set());
      fetchDocument();
      fetchValidation();
    } catch (err: any) {
      setError(err.message || 'Failed to approve controls');
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    if (selectedControls.size === 0) return;

    const reason = prompt('Reason for rejection (optional):');

    setRejecting(true);
    try {
      const response = await fetch(`${API_URL}/api/control-extraction/${id}/reject`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          controlIds: Array.from(selectedControls),
          reason,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to reject controls');
      }

      setSelectedControls(new Set());
      fetchDocument();
    } catch (err: any) {
      setError(err.message || 'Failed to reject controls');
    } finally {
      setRejecting(false);
    }
  };

  // Bulk approve with array of IDs (for keyboard shortcuts)
  const handleBulkApprove = async (ids: string[]) => {
    if (ids.length === 0) return;

    if (validation && !validation.canApprove) {
      setError(`Cannot approve: ${validation.validationErrors.join(', ')}`);
      return;
    }

    setApproving(true);
    try {
      const response = await fetch(`${API_URL}/api/control-extraction/${id}/approve`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ controlIds: ids }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.validationErrors) {
          setError(`Approval blocked: ${data.validationErrors.join(', ')}`);
        } else {
          throw new Error(data.error || 'Failed to approve controls');
        }
        return;
      }

      setSelectedControls(new Set());
      fetchDocument();
      fetchValidation();
    } catch (err: any) {
      setError(err.message || 'Failed to approve controls');
    } finally {
      setApproving(false);
    }
  };

  // Bulk reject with array of IDs (for keyboard shortcuts)
  const handleBulkReject = async (ids: string[]) => {
    if (ids.length === 0) return;

    const reason = prompt('Reason for rejection (optional):');

    setRejecting(true);
    try {
      const response = await fetch(`${API_URL}/api/control-extraction/${id}/reject`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ controlIds: ids, reason }),
      });

      if (!response.ok) {
        throw new Error('Failed to reject controls');
      }

      setSelectedControls(new Set());
      fetchDocument();
    } catch (err: any) {
      setError(err.message || 'Failed to reject controls');
    } finally {
      setRejecting(false);
    }
  };

  // Single control approve
  const handleSingleApprove = async (controlId: string) => {
    try {
      const response = await fetch(`${API_URL}/api/control-extraction/controls/${controlId}/review`, {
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

      // Update local state immediately for better UX
      setControls(prev => prev.map(c =>
        c.id === controlId ? { ...c, isApproved: true, isRejected: false } : c
      ));
      setFilteredControls(prev => prev.map(c =>
        c.id === controlId ? { ...c, isApproved: true, isRejected: false } : c
      ));

      // Refresh statistics
      fetchDocument();
    } catch (err: any) {
      setError(err.message || 'Failed to approve control');
    }
  };

  // Single control reject
  const handleSingleReject = async (controlId: string) => {
    const reason = prompt('Reason for rejection (optional):');

    try {
      const response = await fetch(`${API_URL}/api/control-extraction/controls/${controlId}/review`, {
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

      // Update local state immediately for better UX
      setControls(prev => prev.map(c =>
        c.id === controlId ? { ...c, isApproved: false, isRejected: true, reviewNotes: reason } : c
      ));
      setFilteredControls(prev => prev.map(c =>
        c.id === controlId ? { ...c, isApproved: false, isRejected: true, reviewNotes: reason } : c
      ));

      // Refresh statistics
      fetchDocument();
    } catch (err: any) {
      setError(err.message || 'Failed to reject control');
    }
  };

  // Multi-pass extraction handler
  const handleMultiPassExtraction = async () => {
    if (!confirm('This will run a comprehensive multi-pass extraction to extract ALL controls from the document. This may take 3-5 minutes. Continue?')) {
      return;
    }

    setExtracting(true);
    setError('');
    setExtractionProgress(null);

    try {
      const response = await fetch(`${API_URL}/api/control-extraction/${id}/extract-multipass`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Extraction failed');
      }

      setExtractionProgress({
        sessionId: data.extraction.sessionId,
        totalPasses: data.extraction.totalPasses,
        extractedControls: data.extraction.extractedControls,
        expectedControls: data.extraction.expectedControls,
        coverage: data.extraction.coverage,
      });

      // Refresh the document data
      fetchDocument();
      fetchValidation();

      if (data.warnings?.length > 0) {
        console.warn('Extraction warnings:', data.warnings);
      }
    } catch (err: any) {
      setError(err.message || 'Multi-pass extraction failed');
    } finally {
      setExtracting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
          <div className="h-40 bg-gray-200 rounded mb-6"></div>
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <h2 className="text-xl font-semibold text-gray-900">Document not found</h2>
          <Link to="/control-extraction" className="text-indigo-600 hover:underline mt-2 inline-block">
            Back to documents
          </Link>
        </div>
      </div>
    );
  }

  const pendingControls = controls.filter(c => !c.isApproved && !c.isRejected);

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <Link to="/control-extraction" className="text-indigo-600 hover:underline text-sm mb-2 inline-block">
          &larr; Back to documents
        </Link>
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{document.title || document.fileName}</h1>
            <p className="text-gray-600 mt-1">
              {formatFileSize(document.fileSize)} | {document.pageCount} pages | {document.wordCount?.toLocaleString()} words
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleMultiPassExtraction}
              disabled={extracting}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg disabled:opacity-50 flex items-center gap-2"
            >
              {extracting ? (
                <>
                  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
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
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${statusColors[document.status]}`}>
              {document.status}
            </span>
          </div>
        </div>
      </div>

      {/* Multi-Pass Extraction Progress */}
      {extractionProgress && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
          <div className="flex items-center gap-3 mb-2">
            <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h3 className="font-semibold text-green-800">Multi-Pass Extraction Complete</h3>
          </div>
          <div className="grid grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-gray-600">Passes:</span>
              <span className="ml-2 font-medium">{extractionProgress.totalPasses}</span>
            </div>
            <div>
              <span className="text-gray-600">Extracted:</span>
              <span className="ml-2 font-medium">{extractionProgress.extractedControls}</span>
            </div>
            <div>
              <span className="text-gray-600">Expected:</span>
              <span className="ml-2 font-medium">{extractionProgress.expectedControls || 'N/A'}</span>
            </div>
            <div>
              <span className="text-gray-600">Coverage:</span>
              <span className="ml-2 font-medium text-green-700">{extractionProgress.coverage}</span>
            </div>
          </div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {error}
        </div>
      )}

      {/* Statistics */}
      {statistics && (
        <div className="grid grid-cols-5 gap-4 mb-6">
          <div className="bg-white rounded-lg shadow p-4">
            <div className="text-2xl font-bold text-gray-900">{statistics.total}</div>
            <div className="text-sm text-gray-600">Total Controls</div>
          </div>
          <div className="bg-white rounded-lg shadow p-4">
            <div className="text-2xl font-bold text-green-600">{statistics.approved}</div>
            <div className="text-sm text-gray-600">Approved</div>
          </div>
          <div className="bg-white rounded-lg shadow p-4">
            <div className="text-2xl font-bold text-red-600">{statistics.rejected}</div>
            <div className="text-sm text-gray-600">Rejected</div>
          </div>
          <div className="bg-white rounded-lg shadow p-4">
            <div className="text-2xl font-bold text-purple-600">{statistics.pending}</div>
            <div className="text-sm text-gray-600">Pending Review</div>
          </div>
          <div className="bg-white rounded-lg shadow p-4">
            <div className="text-2xl font-bold text-indigo-600">{(statistics.avgConfidence * 100).toFixed(0)}%</div>
            <div className="text-sm text-gray-600">Avg Confidence</div>
          </div>
        </div>
      )}

      {/* Validation Status Banner */}
      {validation && (
        <div className={`mb-6 rounded-lg shadow overflow-hidden ${
          validation.canApprove ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
        }`}>
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                {validation.canApprove ? (
                  <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
                <h3 className={`font-semibold ${validation.canApprove ? 'text-green-800' : 'text-red-800'}`}>
                  {validation.canApprove ? 'Validation Passed - Ready for Approval' : 'Validation Failed - Cannot Approve'}
                </h3>
              </div>
              <button
                onClick={handleRevalidate}
                disabled={revalidating}
                className="text-sm px-3 py-1 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
              >
                {revalidating ? 'Revalidating...' : 'Revalidate'}
              </button>
            </div>

            {/* Validation Metrics Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3">
              <div className="bg-white rounded-md p-3">
                <div className="text-xs text-gray-500 uppercase">Citation Coverage</div>
                <div className={`text-lg font-semibold ${
                  validation.citationCoverage === 100 ? 'text-green-600' : 'text-red-600'
                }`}>
                  {validation.citationCoverage.toFixed(0)}%
                </div>
                {validation.missingCitations > 0 && (
                  <div className="text-xs text-red-500">{validation.missingCitations} missing</div>
                )}
              </div>

              <div className="bg-white rounded-md p-3">
                <div className="text-xs text-gray-500 uppercase">Control Count</div>
                <div className="text-lg font-semibold text-gray-900">
                  {validation.extractedControls}
                  {validation.expectedControls && (
                    <span className="text-sm font-normal text-gray-500"> / {validation.expectedControls} expected</span>
                  )}
                </div>
                {validation.countMatch === false && (
                  <div className="text-xs text-yellow-600">Count mismatch</div>
                )}
              </div>

              <div className="bg-white rounded-md p-3">
                <div className="text-xs text-gray-500 uppercase">Code Pattern</div>
                <div className="text-sm font-mono text-gray-700">
                  {validation.detectedPattern || 'Not detected'}
                </div>
                {validation.invalidCodes.length > 0 && (
                  <div className="text-xs text-yellow-600">{validation.invalidCodes.length} invalid</div>
                )}
              </div>

              <div className="bg-white rounded-md p-3">
                <div className="text-xs text-gray-500 uppercase">Duplicates</div>
                <div className={`text-lg font-semibold ${
                  validation.duplicateCodes.length === 0 ? 'text-green-600' : 'text-yellow-600'
                }`}>
                  {validation.duplicateCodes.length}
                </div>
              </div>
            </div>

            {/* Validation Errors */}
            {validation.validationErrors.length > 0 && (
              <div className="mb-2">
                <div className="text-sm font-medium text-red-800 mb-1">Errors (must fix):</div>
                <ul className="text-sm text-red-700 space-y-1">
                  {validation.validationErrors.map((err, i) => (
                    <li key={i} className="flex items-start gap-1">
                      <span className="text-red-500">•</span>
                      {err}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Validation Warnings */}
            {validation.validationWarnings.length > 0 && (
              <div>
                <div className="text-sm font-medium text-yellow-800 mb-1">Warnings:</div>
                <ul className="text-sm text-yellow-700 space-y-1">
                  {validation.validationWarnings.map((warn, i) => (
                    <li key={i} className="flex items-start gap-1">
                      <span className="text-yellow-500">•</span>
                      {warn}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Phase 4: Search & Filter Panel */}
      {id && (
        <SearchFilterPanel
          documentId={id}
          filters={filters}
          onFiltersChange={setFilters}
          onSearch={handleSearch}
          onReset={handleResetFilters}
          totalResults={totalResults}
          loading={searchLoading}
        />
      )}

      {/* Action Bar */}
      {(pendingControls.length > 0 || selectedControls.size > 0) && (
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedControls.size === filteredControls.filter(c => !c.isApproved && !c.isRejected).length && filteredControls.filter(c => !c.isApproved && !c.isRejected).length > 0}
                  onChange={() => {
                    const pending = filteredControls.filter(c => !c.isApproved && !c.isRejected);
                    if (selectedControls.size === pending.length) {
                      setSelectedControls(new Set());
                    } else {
                      setSelectedControls(new Set(pending.map(c => c.id)));
                    }
                  }}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">
                  Select All ({filteredControls.filter(c => !c.isApproved && !c.isRejected).length} pending)
                </span>
              </label>
              {selectedControls.size > 0 && (
                <span className="text-sm text-indigo-600 font-medium">
                  {selectedControls.size} selected
                </span>
              )}
            </div>
            <div className="flex gap-2 items-center">
              {/* Bulk Edit Button */}
              <button
                onClick={() => setShowBulkEditModal(true)}
                disabled={selectedControls.size === 0}
                className="px-4 py-2 text-indigo-600 hover:bg-indigo-50 rounded-lg disabled:opacity-50 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Bulk Edit
              </button>
              <button
                onClick={handleReject}
                disabled={selectedControls.size === 0 || rejecting}
                className="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50"
              >
                {rejecting ? 'Rejecting...' : 'Reject Selected'}
              </button>
              <button
                onClick={handleApprove}
                disabled={selectedControls.size === 0 || approving || Boolean(validation && !validation.canApprove)}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                title={validation && !validation.canApprove ? 'Validation must pass before approval' : ''}
              >
                {approving ? 'Approving...' : 'Approve Selected'}
              </button>
            </div>
          </div>
          {/* Validation blocking message */}
          {validation && !validation.canApprove && selectedControls.size > 0 && (
            <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded-md text-sm text-red-700 flex items-center gap-2">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>
                <strong>Approval blocked:</strong> {validation.validationErrors[0] || 'Validation failed'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Controls List */}
      <div className="space-y-4">
        {filteredControls.map((control, index) => (
          <div
            key={control.id}
            id={`control-${control.id}`}
            className={`bg-white rounded-lg shadow overflow-hidden transition-all ${
              control.isApproved ? 'border-l-4 border-green-500' :
              control.isRejected ? 'border-l-4 border-red-500' :
              'border-l-4 border-purple-500'
            } ${currentIndex === index ? 'ring-2 ring-indigo-500 ring-offset-2' : ''}`}
          >
            <div className="p-4">
              <div className="flex items-start gap-4">
                {!control.isApproved && !control.isRejected && (
                  <input
                    type="checkbox"
                    checked={selectedControls.has(control.id)}
                    onChange={() => handleSelectControl(control.id)}
                    className="mt-1 rounded border-gray-300"
                  />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="font-mono text-sm bg-gray-100 px-2 py-0.5 rounded">
                      {control.code}
                    </span>
                    {/* Record Type Badge */}
                    {control.recordType && control.recordType !== 'Control' && (
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        control.recordType === 'SubControl' ? 'bg-indigo-100 text-indigo-700' :
                        control.recordType === 'Family' ? 'bg-purple-100 text-purple-700' :
                        'bg-gray-100 text-gray-600'
                      }`}>
                        {control.recordType}
                      </span>
                    )}
                    {/* Parent Code Reference */}
                    {control.parentCode && (
                      <span className="text-xs text-gray-500 bg-gray-50 px-2 py-0.5 rounded border">
                        Parent: {control.parentCode}
                      </span>
                    )}
                    {control.category && (
                      <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                        {control.category}
                      </span>
                    )}
                    {control.riskLevel && (
                      <span className={`text-xs px-2 py-0.5 rounded ${riskColors[control.riskLevel]}`}>
                        {control.riskLevel.toUpperCase()}
                      </span>
                    )}
                    <span className={`text-xs px-2 py-0.5 rounded ${
                      control.confidence > 0.7 ? 'bg-green-100 text-green-700' :
                      control.confidence > 0.4 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {(control.confidence * 100).toFixed(0)}% confidence
                    </span>
                    {control.isApproved && (
                      <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded">
                        Approved
                      </span>
                    )}
                    {control.isRejected && (
                      <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded">
                        Rejected
                      </span>
                    )}
                  </div>

                  {/* Flag Badges */}
                  {control.flags && control.flags.length > 0 && (
                    <div className="flex items-center gap-1 mb-1">
                      {control.flags.map((flag, i) => (
                        <span
                          key={i}
                          className={`text-xs px-2 py-0.5 rounded ${
                            flag === 'INCOMPLETE_EXTRACTION' ? 'bg-red-100 text-red-700 border border-red-200' :
                            flag === 'DUPLICATE_CODE' ? 'bg-yellow-100 text-yellow-700 border border-yellow-200' :
                            flag === 'FORMAT_GUESS' ? 'bg-orange-100 text-orange-700 border border-orange-200' :
                            flag === 'MISSING_CITATION' ? 'bg-red-100 text-red-700 border border-red-200' :
                            'bg-gray-100 text-gray-700 border border-gray-200'
                          }`}
                        >
                          {flag.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  )}

                  <h3 className="font-semibold text-gray-900">
                    <InlineControlEditor
                      controlId={control.id}
                      field="title"
                      value={control.title}
                      onSave={(newValue) => {
                        setControls(prev => prev.map(c => c.id === control.id ? { ...c, title: newValue } : c));
                        setFilteredControls(prev => prev.map(c => c.id === control.id ? { ...c, title: newValue } : c));
                      }}
                      disabled={control.isApproved || control.isRejected}
                    />
                  </h3>
                  <div className="text-sm text-gray-600 mt-1">
                    <InlineControlEditor
                      controlId={control.id}
                      field="description"
                      value={control.description}
                      multiline
                      onSave={(newValue) => {
                        setControls(prev => prev.map(c => c.id === control.id ? { ...c, description: newValue } : c));
                        setFilteredControls(prev => prev.map(c => c.id === control.id ? { ...c, description: newValue } : c));
                      }}
                      disabled={control.isApproved || control.isRejected}
                    />
                  </div>

                  {/* Citation Summary */}
                  {control.citations && control.citations.length > 0 && (
                    <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span>
                        {control.citations.length} citation{control.citations.length !== 1 ? 's' : ''} |
                        Page{control.citations.length > 1 ? 's' : ''}: {[...new Set(control.citations.map(c => c.page))].sort((a, b) => a - b).join(', ')}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setExpandedControl(expandedControl === control.id ? null : control.id)}
                        className="text-indigo-600 text-sm hover:underline"
                      >
                        {expandedControl === control.id ? 'Show less' : 'Show details'}
                      </button>
                      <span className="text-gray-300">|</span>
                      <button
                        onClick={() => setShowVersionDiff(control.id)}
                        className="text-gray-600 text-sm hover:text-indigo-600 flex items-center gap-1"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        History
                      </button>
                      <span className="text-gray-300">|</span>
                      <button
                        onClick={() => setShowControlMapping(control)}
                        className="text-gray-600 text-sm hover:text-indigo-600 flex items-center gap-1"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                        </svg>
                        {control.linkedControlId ? 'Mapped' : 'Map'}
                      </button>
                    </div>

                    {/* Quick Approve/Reject Buttons */}
                    {!control.isApproved && !control.isRejected && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleSingleReject(control.id)}
                          className="px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition-colors flex items-center gap-1"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                          Reject
                        </button>
                        <button
                          onClick={() => handleSingleApprove(control.id)}
                          className="px-3 py-1.5 text-sm font-medium text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors flex items-center gap-1"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Approve
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Expanded Details */}
              {expandedControl === control.id && (
                <div className="mt-4 pt-4 border-t border-gray-200 space-y-4">
                  {/* V2 Citations List */}
                  {control.citations && control.citations.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Source Citations</h4>
                      <div className="space-y-2">
                        {control.citations.map((citation, i) => (
                          <blockquote
                            key={i}
                            className="text-sm text-gray-600 bg-blue-50 p-3 rounded border-l-4 border-blue-300"
                          >
                            <span className="font-medium text-blue-800">Page {citation.page}</span>
                            {citation.section && (
                              <span className="text-blue-600 ml-2">| {citation.section}</span>
                            )}
                            {citation.snippet && (
                              <p className="mt-1 italic text-gray-700">"{citation.snippet}"</p>
                            )}
                          </blockquote>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Legacy Source Quote (fallback) */}
                  {!control.citations?.length && control.sourceQuote && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-1">Source Quote</h4>
                      <blockquote className="text-sm text-gray-600 bg-gray-50 p-3 rounded border-l-4 border-indigo-300 italic">
                        "{control.sourceQuote}"
                        {control.sourceSection && (
                          <cite className="block mt-1 text-xs text-gray-500 not-italic">
                            - {control.sourceSection} {control.sourcePage && `(Page ${control.sourcePage})`}
                          </cite>
                        )}
                      </blockquote>
                    </div>
                  )}

                  {/* Applicability & Priority */}
                  {(control.applicability || control.documentPriority) && (
                    <div className="flex gap-4">
                      {control.applicability && (
                        <div>
                          <h4 className="text-sm font-medium text-gray-700 mb-1">Applicability</h4>
                          <span className="text-sm text-gray-600 bg-gray-100 px-2 py-1 rounded">
                            {control.applicability}
                          </span>
                        </div>
                      )}
                      {control.documentPriority && (
                        <div>
                          <h4 className="text-sm font-medium text-gray-700 mb-1">Priority</h4>
                          <span className="text-sm text-gray-600 bg-gray-100 px-2 py-1 rounded">
                            {control.documentPriority}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {control.implementationGuidance && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-1">Implementation Guidance</h4>
                      <p className="text-sm text-gray-600">{control.implementationGuidance}</p>
                    </div>
                  )}

                  {control.testProcedures.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Test Procedures</h4>
                      <ol className="list-decimal list-inside space-y-1">
                        {control.testProcedures.map((proc, i) => (
                          <li key={i} className="text-sm text-gray-600">
                            <span className="font-medium">{proc.action}</span>
                            <span className="text-gray-400 ml-2">Expected: {proc.expectedOutcome}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {control.evidenceRequirements.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Evidence Requirements</h4>
                      <ul className="space-y-1">
                        {control.evidenceRequirements.map((req, i) => (
                          <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
                            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs ${
                              req.mandatory ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'
                            }`}>
                              {req.type}
                            </span>
                            {req.description}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {control.assessmentQuestions.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Assessment Questions</h4>
                      <ul className="space-y-1">
                        {control.assessmentQuestions.map((q, i) => (
                          <li key={i} className="text-sm text-gray-600">
                            <span className="text-xs text-gray-400 mr-2">[{q.type}]</span>
                            {q.question}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {control.extractionRationale && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-1">AI Rationale</h4>
                      <p className="text-sm text-gray-500 italic">{control.extractionRationale}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {filteredControls.length === 0 && controls.length > 0 && (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <h3 className="text-lg font-medium text-gray-900">No controls match your filters</h3>
          <p className="text-gray-500 mt-1">
            Try adjusting your search or filter criteria
          </p>
          <button
            onClick={handleResetFilters}
            className="mt-4 text-indigo-600 hover:text-indigo-800 font-medium"
          >
            Clear all filters
          </button>
        </div>
      )}

      {controls.length === 0 && (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <h3 className="text-lg font-medium text-gray-900">No controls extracted</h3>
          <p className="text-gray-500 mt-1">
            {document.status === 'failed'
              ? `Extraction failed: ${document.processingError}`
              : 'Controls are being extracted...'
            }
          </p>
        </div>
      )}

      {/* Phase 4: Bulk Edit Modal */}
      {id && (
        <BulkEditModal
          isOpen={showBulkEditModal}
          onClose={() => setShowBulkEditModal(false)}
          selectedControlIds={Array.from(selectedControls)}
          documentId={id}
          onSuccess={() => {
            fetchDocument();
            setSelectedControls(new Set());
          }}
          availableCategories={availableCategories}
          availableReviewers={availableReviewers}
        />
      )}

      {/* Phase 4: Version Diff Viewer */}
      {showVersionDiff && (
        <VersionDiffViewer
          controlId={showVersionDiff}
          isOpen={true}
          onClose={() => setShowVersionDiff(null)}
          onRevert={() => {
            fetchDocument();
          }}
        />
      )}

      {/* Phase 4: Control Mapping Panel */}
      {showControlMapping && (
        <ControlMappingPanel
          extractedControlId={showControlMapping.id}
          extractedControlCode={showControlMapping.code}
          extractedControlTitle={showControlMapping.title}
          extractedControlDescription={showControlMapping.description}
          currentMappingId={showControlMapping.linkedControlId}
          isOpen={true}
          onClose={() => setShowControlMapping(null)}
          onMappingChange={() => {
            fetchDocument();
          }}
        />
      )}

      {/* Keyboard Shortcuts */}
      <KeyboardShortcutsHelp
        shortcuts={shortcuts}
        isOpen={showHelp}
        onClose={() => setShowHelp(false)}
      />
      {filteredControls.length > 0 && (
        <KeyboardShortcutsHint onOpen={() => setShowHelp(true)} />
      )}
    </div>
  );
}

export default ControlExtractionDetail;
