import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Breadcrumb } from '../components/Breadcrumb';
import { API_URL } from '../utils/api';

interface EvidenceFile {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  description: string | null;
  createdAt: string;
  uploadedBy: {
    id: string;
    fullName: string;
  };
  // Classification fields
  documentType: string | null;
  classificationConfidence: number | null;
  classifiedAt: string | null;
  isDuplicate: boolean;
  duplicateOfId: string | null;
  extractedKeywords: string[];
  questionLinks: Array<{
    id: string;
    question: {
      id: string;
      questionText: string;
      control: {
        code: string;
        title: string;
      };
    };
  }>;
  controlLinks: Array<{
    id: string;
    control: {
      id: string;
      code: string;
      name: string;
    };
  }>;
}

interface Question {
  id: string;
  questionText: string;
  controlCode: string;
  controlTitle: string;
  frameworkName: string;
}

interface Audit {
  id: string;
  name: string;
  status: string;
  package: {
    maxEvidenceFiles: number;
  };
}

interface UploadProgress {
  fileName: string;
  progress: number;
  status: 'uploading' | 'completed' | 'error';
  errorMessage?: string;
}

export function AuditEvidence() {
  const { id } = useParams<{ id: string }>();
  const { user, token } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [audit, setAudit] = useState<Audit | null>(null);
  const [evidenceFiles, setEvidenceFiles] = useState<EvidenceFile[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Upload state
  const [isDragging, setIsDragging] = useState(false);
  const [uploads, setUploads] = useState<UploadProgress[]>([]);
  const [uploading, setUploading] = useState(false);

  // Link evidence modal state
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceFile | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState('');
  const [linkingEvidence, setLinkingEvidence] = useState(false);

  // Edit description modal state
  const [editDescriptionModal, setEditDescriptionModal] = useState(false);
  const [editingEvidence, setEditingEvidence] = useState<EvidenceFile | null>(null);
  const [newDescription, setNewDescription] = useState('');
  const [savingDescription, setSavingDescription] = useState(false);

  // Classification state
  const [classifying, setClassifying] = useState<string | null>(null);
  const [classifyingAll, setClassifyingAll] = useState(false);
  const [gapAnalysis, setGapAnalysis] = useState<{
    totalControls: number;
    coveredControls: number;
    coveragePercent: number;
    gaps: Array<{ controlCode: string; controlName: string; evidenceCount: number; status: string }>;
  } | null>(null);
  const [showGapModal, setShowGapModal] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);

      // Fetch audit details
      const auditRes = await fetch(`http://localhost:3001/api/audits/${id}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (!auditRes.ok) {
        throw new Error('Failed to load audit');
      }

      const auditData = await auditRes.json();
      setAudit(auditData.audit);

      // Fetch evidence files
      const evidenceRes = await fetch(`http://localhost:3001/api/audits/${id}/evidence`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (evidenceRes.ok) {
        const evidenceData = await evidenceRes.json();
        setEvidenceFiles(evidenceData.evidenceFiles || []);
      }

      // Fetch questions for linking
      const questionsRes = await fetch(`http://localhost:3001/api/audits/${id}/questions`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (questionsRes.ok) {
        const questionsData = await questionsRes.json();
        setQuestions(questionsData.questions || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load evidence');
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle drag events
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    await uploadFiles(files);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      await uploadFiles(files);
    }
  };

  const uploadFiles = async (files: File[]) => {
    if (files.length === 0) return;

    // Check package limits
    const maxFiles = audit?.package?.maxEvidenceFiles || 999;
    if (maxFiles !== 999 && maxFiles !== -1) {
      const totalFiles = evidenceFiles.length + files.length;
      if (totalFiles > maxFiles) {
        setError(`You can only upload ${maxFiles} evidence files. Currently have ${evidenceFiles.length}.`);
        return;
      }
    }

    setUploading(true);
    setError('');

    // Initialize upload progress for each file
    const newUploads: UploadProgress[] = files.map(f => ({
      fileName: f.name,
      progress: 0,
      status: 'uploading' as const,
    }));
    setUploads(newUploads);

    // Upload files sequentially
    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      try {
        // Update progress
        setUploads(prev => prev.map((u, idx) =>
          idx === i ? { ...u, progress: 30 } : u
        ));

        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch(`http://localhost:3001/api/audits/${id}/evidence`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
          },
          body: formData,
        });

        // Update progress
        setUploads(prev => prev.map((u, idx) =>
          idx === i ? { ...u, progress: 70 } : u
        ));

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.message || 'Upload failed');
        }

        const data = await response.json();

        // Add to evidence files list
        setEvidenceFiles(prev => [data.evidence, ...prev]);

        // Mark as completed
        setUploads(prev => prev.map((u, idx) =>
          idx === i ? { ...u, progress: 100, status: 'completed' } : u
        ));
      } catch (err: any) {
        // Mark as error
        setUploads(prev => prev.map((u, idx) =>
          idx === i ? { ...u, status: 'error', errorMessage: err.message } : u
        ));
      }
    }

    // Clear uploads after a delay
    setTimeout(() => {
      setUploads([]);
      setUploading(false);
    }, 2000);

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Classification handlers
  const handleClassifyEvidence = async (evidenceId: string) => {
    setClassifying(evidenceId);
    try {
      const response = await fetch(`http://localhost:3001/api/evidence-classification/classify/${evidenceId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (response.ok) {
        const result = await response.json();
        // Update the evidence in state
        setEvidenceFiles(prev => prev.map(e =>
          e.id === evidenceId
            ? { ...e, documentType: result.documentType, classificationConfidence: result.confidence, classifiedAt: new Date().toISOString(), extractedKeywords: result.keywords }
            : e
        ));
      }
    } catch (err) {
      console.error('Classification failed:', err);
    } finally {
      setClassifying(null);
    }
  };

  const handleClassifyAll = async () => {
    setClassifyingAll(true);
    try {
      const response = await fetch(`http://localhost:3001/api/evidence-classification/classify-audit/${id}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (response.ok) {
        await fetchData(); // Refresh all evidence
      }
    } catch (err) {
      console.error('Batch classification failed:', err);
    } finally {
      setClassifyingAll(false);
    }
  };

  const handleAutoTag = async (evidenceId: string) => {
    try {
      const response = await fetch(`http://localhost:3001/api/evidence-classification/auto-tag/${evidenceId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (response.ok) {
        await fetchData(); // Refresh to show new links
      }
    } catch (err) {
      console.error('Auto-tag failed:', err);
    }
  };

  const handleGapAnalysis = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/evidence-classification/gap-analysis/${id}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        setGapAnalysis(data);
        setShowGapModal(true);
      }
    } catch (err) {
      console.error('Gap analysis failed:', err);
    }
  };

  const getDocumentTypeLabel = (type: string | null): string => {
    if (!type) return 'Unclassified';
    const labels: Record<string, string> = {
      policy: 'Policy',
      procedure: 'Procedure',
      certificate: 'Certificate',
      audit_report: 'Audit Report',
      screenshot: 'Screenshot',
      log_file: 'Log File',
      configuration: 'Configuration',
      training_record: 'Training Record',
      meeting_minutes: 'Meeting Minutes',
      contract: 'Contract',
      assessment: 'Assessment',
      test_result: 'Test Result',
      diagram: 'Diagram',
      checklist: 'Checklist',
      other: 'Other',
    };
    return labels[type] || type;
  };

  const getDocumentTypeColor = (type: string | null): string => {
    if (!type) return 'bg-gray-100 text-gray-600';
    const colors: Record<string, string> = {
      policy: 'bg-blue-100 text-blue-700',
      procedure: 'bg-green-100 text-green-700',
      certificate: 'bg-amber-100 text-amber-700',
      audit_report: 'bg-purple-100 text-purple-700',
      screenshot: 'bg-cyan-100 text-cyan-700',
      log_file: 'bg-orange-100 text-orange-700',
      configuration: 'bg-indigo-100 text-indigo-700',
      training_record: 'bg-pink-100 text-pink-700',
      meeting_minutes: 'bg-teal-100 text-teal-700',
      contract: 'bg-red-100 text-red-700',
      assessment: 'bg-violet-100 text-violet-700',
      test_result: 'bg-lime-100 text-lime-700',
      diagram: 'bg-sky-100 text-sky-700',
      checklist: 'bg-emerald-100 text-emerald-700',
      other: 'bg-gray-100 text-gray-600',
    };
    return colors[type] || 'bg-gray-100 text-gray-600';
  };

  const handleDeleteEvidence = async (evidenceId: string) => {
    if (!confirm('Are you sure you want to delete this evidence file?')) {
      return;
    }

    try {
      const response = await fetch(`http://localhost:3001/api/audits/${id}/evidence/${evidenceId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete evidence');
      }

      setEvidenceFiles(prev => prev.filter(e => e.id !== evidenceId));
    } catch (err: any) {
      setError(err.message || 'Failed to delete evidence');
    }
  };

  const openLinkModal = (evidence: EvidenceFile) => {
    setSelectedEvidence(evidence);
    setSelectedQuestionId('');
    setLinkModalOpen(true);
  };

  const handleLinkEvidence = async () => {
    if (!selectedEvidence || !selectedQuestionId) return;

    setLinkingEvidence(true);
    try {
      const response = await fetch(`http://localhost:3001/api/audits/${id}/evidence/${selectedEvidence.id}/link-question`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ questionId: selectedQuestionId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to link evidence');
      }

      // Refresh evidence list
      await fetchData();
      setLinkModalOpen(false);
    } catch (err: any) {
      setError(err.message || 'Failed to link evidence');
    } finally {
      setLinkingEvidence(false);
    }
  };

  const handleUnlinkEvidence = async (evidenceId: string, questionId: string) => {
    try {
      const response = await fetch(`http://localhost:3001/api/audits/${id}/evidence/${evidenceId}/link-question/${questionId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to unlink evidence');
      }

      // Refresh evidence list
      await fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to unlink evidence');
    }
  };

  const openEditDescriptionModal = (evidence: EvidenceFile) => {
    setEditingEvidence(evidence);
    setNewDescription(evidence.description || '');
    setEditDescriptionModal(true);
  };

  const handleSaveDescription = async () => {
    if (!editingEvidence) return;

    setSavingDescription(true);
    try {
      // Note: Backend doesn't have an endpoint to update evidence description
      // For now, we'll just update locally. In production, add PUT endpoint.
      setEvidenceFiles(prev => prev.map(e =>
        e.id === editingEvidence.id ? { ...e, description: newDescription || null } : e
      ));
      setEditDescriptionModal(false);
    } catch (err: any) {
      setError(err.message || 'Failed to save description');
    } finally {
      setSavingDescription(false);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.includes('pdf')) {
      return (
        <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
        </svg>
      );
    }
    if (fileType.includes('image')) {
      return (
        <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      );
    }
    if (fileType.includes('word') || fileType.includes('document')) {
      return (
        <svg className="w-8 h-8 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      );
    }
    if (fileType.includes('excel') || fileType.includes('spreadsheet') || fileType.includes('csv')) {
      return (
        <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
        </svg>
      );
    }
    return (
      <svg className="w-8 h-8 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading evidence...</p>
        </div>
      </div>
    );
  }

  if (error && !audit) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-red-50 border border-red-200 rounded-lg p-8 text-center max-w-md">
          <h2 className="text-xl font-semibold text-red-700 mb-2">Error</h2>
          <p className="text-red-600">{error}</p>
          <Link to={`/audits/${id}`} className="mt-4 inline-block text-primary hover:underline">
            Back to Audit
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-primary">AuditAI</h1>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.fullName}</span>
              <Link to={`/audits/${id}`} className="text-sm font-medium text-gray-600 hover:text-gray-900">
                Back to Audit
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-200 px-4 py-3">
        <div className="max-w-5xl mx-auto">
          <Breadcrumb
            items={[
              { label: 'Audits', href: '/audits' },
              { label: audit?.name || 'Audit', href: `/audits/${id}` },
              { label: 'Evidence' },
            ]}
          />
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
            <button onClick={() => setError('')} className="ml-2 text-red-500 hover:text-red-700">
              &times;
            </button>
          </div>
        )}

        {/* Drop Zone */}
        <div
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className={`mb-8 border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
            isDragging
              ? 'border-primary bg-primary/5'
              : 'border-gray-300 hover:border-gray-400'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileSelect}
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.txt,.csv"
            className="hidden"
          />

          <svg className="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>

          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            {isDragging ? 'Drop files here' : 'Upload Evidence Files'}
          </h3>
          <p className="text-gray-500 mb-4">
            Drag and drop files here, or click to select files
          </p>
          <p className="text-sm text-gray-400 mb-4">
            Supported: PDF, Word, Excel, Images, Text, CSV (max 50MB per file)
          </p>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
          >
            {uploading ? 'Uploading...' : 'Select Files'}
          </button>
        </div>

        {/* Upload Progress */}
        {uploads.length > 0 && (
          <div className="mb-8 space-y-3">
            {uploads.map((upload, idx) => (
              <div key={idx} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-900 truncate flex-1">{upload.fileName}</span>
                  <span className={`text-xs font-medium ${
                    upload.status === 'completed' ? 'text-green-600' :
                    upload.status === 'error' ? 'text-red-600' :
                    'text-blue-600'
                  }`}>
                    {upload.status === 'completed' ? 'Completed' :
                     upload.status === 'error' ? 'Failed' :
                     `${upload.progress}%`}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all duration-300 ${
                      upload.status === 'completed' ? 'bg-green-500' :
                      upload.status === 'error' ? 'bg-red-500' :
                      'bg-blue-500'
                    }`}
                    style={{ width: `${upload.progress}%` }}
                  ></div>
                </div>
                {upload.errorMessage && (
                  <p className="mt-1 text-xs text-red-600">{upload.errorMessage}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Evidence List */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              Uploaded Evidence ({evidenceFiles.length})
            </h2>
            {evidenceFiles.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleClassifyAll}
                  disabled={classifyingAll}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-sm bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 disabled:opacity-50"
                >
                  <svg className={`w-4 h-4 ${classifyingAll ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                  {classifyingAll ? 'Classifying...' : 'Auto-Classify All'}
                </button>
                <button
                  onClick={handleGapAnalysis}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-sm bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  Gap Analysis
                </button>
              </div>
            )}
          </div>

          {evidenceFiles.length === 0 ? (
            <div className="p-12 text-center">
              <svg className="w-12 h-12 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
              </svg>
              <p className="text-gray-500">No evidence files uploaded yet</p>
              <p className="text-sm text-gray-400 mt-1">Upload files to support your audit responses</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-200">
              {evidenceFiles.map((evidence) => (
                <li key={evidence.id} className="p-6 hover:bg-gray-50">
                  <div className="flex items-start gap-4">
                    {/* File Icon */}
                    <div className="flex-shrink-0">
                      {getFileIcon(evidence.fileType)}
                    </div>

                    {/* File Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium text-gray-900 truncate">{evidence.fileName}</h3>
                        <span className="text-xs text-gray-500">{formatFileSize(evidence.fileSize)}</span>
                      </div>

                      {evidence.description ? (
                        <p className="text-sm text-gray-600 mt-1">{evidence.description}</p>
                      ) : (
                        <button
                          onClick={() => openEditDescriptionModal(evidence)}
                          className="text-sm text-primary hover:underline mt-1"
                        >
                          + Add description
                        </button>
                      )}

                      <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                        <span>Uploaded by {evidence.uploadedBy.fullName}</span>
                        <span>{new Date(evidence.createdAt).toLocaleDateString()}</span>
                      </div>

                      {/* Document Classification */}
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${getDocumentTypeColor(evidence.documentType)}`}>
                          {getDocumentTypeLabel(evidence.documentType)}
                        </span>
                        {evidence.classificationConfidence !== null && (
                          <span className="text-xs text-gray-400">
                            {Math.round(evidence.classificationConfidence * 100)}% confidence
                          </span>
                        )}
                        {evidence.isDuplicate && (
                          <span className="px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-700">
                            Duplicate
                          </span>
                        )}
                        {!evidence.documentType && (
                          <button
                            onClick={() => handleClassifyEvidence(evidence.id)}
                            disabled={classifying === evidence.id}
                            className="text-xs text-purple-600 hover:text-purple-700"
                          >
                            {classifying === evidence.id ? 'Classifying...' : 'Classify'}
                          </button>
                        )}
                        {evidence.documentType && evidence.extractedKeywords?.length === 0 && (
                          <button
                            onClick={() => handleAutoTag(evidence.id)}
                            className="text-xs text-blue-600 hover:text-blue-700"
                          >
                            Auto-tag
                          </button>
                        )}
                      </div>

                      {/* Linked Questions */}
                      {evidence.questionLinks.length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs text-gray-500 mb-1">Linked to:</p>
                          <div className="flex flex-wrap gap-2">
                            {evidence.questionLinks.map((link) => (
                              <span
                                key={link.id}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-700 text-xs rounded"
                              >
                                <span className="font-medium">{link.question.control.code}</span>
                                <span className="truncate max-w-[150px]">{link.question.control.title}</span>
                                <button
                                  onClick={() => handleUnlinkEvidence(evidence.id, link.question.id)}
                                  className="ml-1 text-blue-400 hover:text-blue-600"
                                  aria-label="Unlink evidence"
                                >
                                  &times;
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openLinkModal(evidence)}
                        className="p-2 text-gray-400 hover:text-primary transition-colors"
                        title="Link to question"
                        aria-label="Link to question"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                        </svg>
                      </button>
                      {evidence.description && (
                        <button
                          onClick={() => openEditDescriptionModal(evidence)}
                          className="p-2 text-gray-400 hover:text-primary transition-colors"
                          title="Edit description"
                          aria-label="Edit description"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteEvidence(evidence.id)}
                        className="p-2 text-gray-400 hover:text-red-500 transition-colors"
                        title="Delete evidence"
                        aria-label="Delete evidence"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Link to Question Modal */}
        {linkModalOpen && selectedEvidence && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[80vh] overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">Link Evidence to Question</h3>
                <p className="text-sm text-gray-500 mt-1">
                  Link "{selectedEvidence.fileName}" to a questionnaire question
                </p>
              </div>

              <div className="p-6 max-h-[50vh] overflow-y-auto">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Question
                </label>
                <select
                  value={selectedQuestionId}
                  onChange={(e) => setSelectedQuestionId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="">Select a question...</option>
                  {questions.map((q) => (
                    <option key={q.id} value={q.id}>
                      [{q.controlCode}] {q.questionText.substring(0, 80)}...
                    </option>
                  ))}
                </select>

                {selectedQuestionId && (
                  <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                    <p className="text-sm text-gray-600">
                      {questions.find(q => q.id === selectedQuestionId)?.questionText}
                    </p>
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
                <button
                  onClick={() => setLinkModalOpen(false)}
                  className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleLinkEvidence}
                  disabled={!selectedQuestionId || linkingEvidence}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
                >
                  {linkingEvidence ? 'Linking...' : 'Link Evidence'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Description Modal */}
        {editDescriptionModal && editingEvidence && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full">
              <div className="px-6 py-4 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">Edit Description</h3>
                <p className="text-sm text-gray-500 mt-1">{editingEvidence.fileName}</p>
              </div>

              <div className="p-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  rows={4}
                  placeholder="Add a description for this evidence file..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent resize-none"
                />
              </div>

              <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
                <button
                  onClick={() => setEditDescriptionModal(false)}
                  className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveDescription}
                  disabled={savingDescription}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
                >
                  {savingDescription ? 'Saving...' : 'Save Description'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Gap Analysis Modal */}
        {showGapModal && gapAnalysis && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">Evidence Gap Analysis</h3>
                <button
                  onClick={() => setShowGapModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-6 overflow-y-auto max-h-[60vh]">
                {/* Coverage Summary */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  <div className="text-center p-4 bg-blue-50 rounded-lg">
                    <span className="text-2xl font-bold text-blue-600">{gapAnalysis.totalControls}</span>
                    <p className="text-xs text-blue-600">Total Controls</p>
                  </div>
                  <div className="text-center p-4 bg-green-50 rounded-lg">
                    <span className="text-2xl font-bold text-green-600">{gapAnalysis.coveredControls}</span>
                    <p className="text-xs text-green-600">Covered</p>
                  </div>
                  <div className="text-center p-4 bg-purple-50 rounded-lg">
                    <span className="text-2xl font-bold text-purple-600">{gapAnalysis.coveragePercent}%</span>
                    <p className="text-xs text-purple-600">Coverage</p>
                  </div>
                </div>

                {/* Coverage Bar */}
                <div className="mb-6">
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-gray-600">Evidence Coverage</span>
                    <span className="font-medium">{gapAnalysis.coveragePercent}%</span>
                  </div>
                  <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${gapAnalysis.coveragePercent >= 80 ? 'bg-green-500' : gapAnalysis.coveragePercent >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                      style={{ width: `${gapAnalysis.coveragePercent}%` }}
                    />
                  </div>
                </div>

                {/* Gaps List */}
                <div className="mb-4">
                  <h4 className="font-medium text-gray-900 mb-3">Controls by Status</h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {gapAnalysis.gaps.slice(0, 20).map((gap, index) => (
                      <div
                        key={index}
                        className={`flex items-center justify-between p-2 rounded-lg ${
                          gap.status === 'missing' ? 'bg-red-50' :
                          gap.status === 'low' ? 'bg-yellow-50' :
                          gap.status === 'adequate' ? 'bg-blue-50' :
                          'bg-green-50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm">{gap.controlCode}</span>
                          <span className="text-sm text-gray-600 truncate max-w-[200px]">{gap.controlName}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-500">{gap.evidenceCount} files</span>
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            gap.status === 'missing' ? 'bg-red-100 text-red-700' :
                            gap.status === 'low' ? 'bg-yellow-100 text-yellow-700' :
                            gap.status === 'adequate' ? 'bg-blue-100 text-blue-700' :
                            'bg-green-100 text-green-700'
                          }`}>
                            {gap.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-gray-200">
                <button
                  onClick={() => setShowGapModal(false)}
                  className="w-full px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className="mt-8 flex items-center justify-between">
          <Link
            to={`/audits/${id}/questionnaire`}
            className="inline-flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Questionnaire
          </Link>
          <Link
            to={`/audits/${id}`}
            className="inline-flex items-center px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
          >
            Continue to Audit
            <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      </main>
    </div>
  );
}

export default AuditEvidence;
