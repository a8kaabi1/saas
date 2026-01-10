import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Breadcrumb } from '../components/Breadcrumb';
import { API_URL } from '../utils/api';

type TabType = 'details' | 'evidence' | 'assessments';
const VALID_TABS: TabType[] = ['details', 'evidence', 'assessments'];

interface VendorEvidence {
  id: string;
  fileName: string;
  fileType: string;
  description: string | null;
  createdAt: string;
  uploadedBy: {
    id: string;
    fullName: string;
  };
}

interface VendorAssessment {
  id: string;
  assessmentDate: string;
  score: number;
  riskLevel: string;
  findings: string | null;
  assessedBy: {
    id: string;
    fullName: string;
  };
}

interface Vendor {
  id: string;
  name: string;
  servicesProvided: string | null;
  category: string | null;
  riskTier: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  renewalTerms: string | null;
  hasDpa: boolean;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  aiSystemLinks: Array<{
    id: string;
    aiSystem: {
      id: string;
      name: string;
    };
  }>;
  assessments: VendorAssessment[];
  evidence: VendorEvidence[];
}

// Roles that can modify vendors
const canModifyVendors = (role: string | undefined): boolean => {
  return role !== 'viewer';
};

export function VendorDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, token } = useAuth();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Initialize active tab from URL
  const getInitialTab = useCallback((): TabType => {
    const tabParam = searchParams.get('tab') as TabType;
    return tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'details';
  }, [searchParams]);

  const [activeTab, setActiveTab] = useState<TabType>(getInitialTab);
  const [uploading, setUploading] = useState(false);
  const [uploadDescription, setUploadDescription] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const canModify = canModifyVendors(user?.role);

  // Sync tab state with URL
  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
    if (tab === 'details') {
      // Remove tab param for default tab
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
    }
  };

  // Sync URL changes to state
  useEffect(() => {
    const tabParam = searchParams.get('tab') as TabType;
    if (tabParam && VALID_TABS.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam);
    } else if (!tabParam && activeTab !== 'details') {
      setActiveTab('details');
    }
  }, [searchParams]);

  useEffect(() => {
    if (id) {
      fetchVendor();
    }
  }, [id, token]);

  const fetchVendor = async () => {
    try {
      setLoading(true);
      const response = await fetch(`http://localhost:3001/api/vendors/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      const data = await response.json();
      if (response.ok) {
        setVendor(data.vendor);
      } else {
        setError(data.message || 'Failed to load vendor');
      }
    } catch (err) {
      console.error('Failed to fetch vendor:', err);
      setError('Failed to load vendor');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);
    if (uploadDescription) {
      formData.append('description', uploadDescription);
    }

    try {
      const response = await fetch(`http://localhost:3001/api/vendors/${id}/evidence`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to upload file');
      }

      setSuccess('Evidence uploaded successfully!');
      setUploadDescription('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      fetchVendor(); // Refresh to show new evidence
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (evidenceId: string, fileName: string) => {
    try {
      const response = await fetch(`http://localhost:3001/api/vendors/${id}/evidence/${evidenceId}/download`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to download file');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteEvidence = async (evidenceId: string) => {
    setDeleting(true);
    setError(null);

    try {
      const response = await fetch(`http://localhost:3001/api/vendors/${id}/evidence/${evidenceId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to delete evidence');
      }

      setSuccess('Evidence deleted successfully!');
      setConfirmDelete(null);
      fetchVendor(); // Refresh to remove deleted evidence
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const getRiskTierColor = (tier: string) => {
    switch (tier) {
      case 'critical': return 'bg-red-100 text-red-800';
      case 'high': return 'bg-orange-100 text-orange-800';
      case 'medium': return 'bg-amber-100 text-amber-800';
      case 'low': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'inactive': return 'bg-gray-100 text-gray-800';
      case 'under_review': return 'bg-amber-100 text-amber-800';
      case 'terminated': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.includes('pdf')) return '📄';
    if (fileType.includes('image')) return '🖼️';
    if (fileType.includes('word') || fileType.includes('document')) return '📝';
    if (fileType.includes('excel') || fileType.includes('spreadsheet')) return '📊';
    return '📎';
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading vendor...</p>
        </div>
      </div>
    );
  }

  if (error && !vendor) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600">{error}</p>
          <Link to="/vendors" className="mt-4 inline-block text-primary hover:underline">
            Back to Vendors
          </Link>
        </div>
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600">Vendor not found</p>
          <Link to="/vendors" className="mt-4 inline-block text-primary hover:underline">
            Back to Vendors
          </Link>
        </div>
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
                <Link to="/audits" className="text-sm font-medium text-gray-600 hover:text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-900">Vendors</Link>
                <Link to="/reports" className="text-sm font-medium text-gray-600 hover:text-gray-900">Reports</Link>
              </nav>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.fullName}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Breadcrumb */}
        <div className="mb-6">
          <Breadcrumb
            items={[
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'Vendors', href: '/vendors' },
              { label: vendor.name },
            ]}
          />
        </div>

        {/* Success/Error Messages */}
        {success && (
          <div className="mb-6 p-4 bg-green-50 text-green-800 border border-green-200 rounded-md">
            {success}
            <button onClick={() => setSuccess(null)} className="float-right text-green-600 hover:text-green-800">&times;</button>
          </div>
        )}
        {error && (
          <div className="mb-6 p-4 bg-red-50 text-red-800 border border-red-200 rounded-md">
            {error}
            <button onClick={() => setError(null)} className="float-right text-red-600 hover:text-red-800">&times;</button>
          </div>
        )}

        {/* Vendor Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">{vendor.name}</h2>
              {vendor.servicesProvided && (
                <p className="mt-1 text-gray-600">{vendor.servicesProvided}</p>
              )}
              <div className="flex items-center gap-3 mt-3">
                <span className={`px-2 py-1 text-xs font-medium rounded-full capitalize ${getRiskTierColor(vendor.riskTier || 'medium')}`}>
                  {vendor.riskTier || 'medium'} risk
                </span>
                <span className={`px-2 py-1 text-xs font-medium rounded-full capitalize ${getStatusColor(vendor.status)}`}>
                  {vendor.status.replace('_', ' ')}
                </span>
                <span className={`px-2 py-1 text-xs font-medium rounded-full ${vendor.hasDpa ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                  {vendor.hasDpa ? 'DPA Signed' : 'No DPA'}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => navigate('/vendors')}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Back
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="border-b border-gray-200">
            <nav className="flex -mb-px">
              <button
                onClick={() => handleTabChange('details')}
                className={`px-6 py-3 text-sm font-medium border-b-2 ${
                  activeTab === 'details'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Details
              </button>
              <button
                onClick={() => handleTabChange('evidence')}
                className={`px-6 py-3 text-sm font-medium border-b-2 ${
                  activeTab === 'evidence'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Evidence ({vendor.evidence?.length || 0})
              </button>
              <button
                onClick={() => handleTabChange('assessments')}
                className={`px-6 py-3 text-sm font-medium border-b-2 ${
                  activeTab === 'assessments'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Assessments ({vendor.assessments?.length || 0})
              </button>
            </nav>
          </div>

          <div className="p-6">
            {/* Details Tab */}
            {activeTab === 'details' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-1">Category</h3>
                    <p className="text-gray-900">{vendor.category || '-'}</p>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-1">Contract Period</h3>
                    <p className="text-gray-900">
                      {vendor.contractStartDate ? formatDate(vendor.contractStartDate) : 'N/A'}
                      {' - '}
                      {vendor.contractEndDate ? formatDate(vendor.contractEndDate) : 'Ongoing'}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-1">Renewal Terms</h3>
                    <p className="text-gray-900">{vendor.renewalTerms || '-'}</p>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-1">Created</h3>
                    <p className="text-gray-900">{formatDate(vendor.createdAt)}</p>
                  </div>
                </div>

                {vendor.notes && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-1">Notes</h3>
                    <p className="text-gray-900 whitespace-pre-wrap">{vendor.notes}</p>
                  </div>
                )}

                {vendor.aiSystemLinks && vendor.aiSystemLinks.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-2">Linked AI Systems</h3>
                    <div className="flex flex-wrap gap-2">
                      {vendor.aiSystemLinks.map((link) => (
                        <Link
                          key={link.id}
                          to={`/ai-systems/${link.aiSystem.id}`}
                          className="px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm hover:bg-blue-100"
                        >
                          {link.aiSystem.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Evidence Tab */}
            {activeTab === 'evidence' && (
              <div className="space-y-6">
                {/* Upload Section */}
                {canModify && (
                  <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                    <h3 className="text-sm font-medium text-gray-900 mb-3">Upload Evidence</h3>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm text-gray-600 mb-1">Description (optional)</label>
                        <input
                          type="text"
                          value={uploadDescription}
                          onChange={(e) => setUploadDescription(e.target.value)}
                          placeholder="e.g., SOC 2 Type II Report 2024"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleFileUpload}
                          disabled={uploading}
                          accept=".pdf,.docx,.xlsx,.doc,.xls,.png,.jpg,.jpeg,.txt,.csv"
                          className="block w-full text-sm text-gray-500
                            file:mr-4 file:py-2 file:px-4
                            file:rounded-lg file:border-0
                            file:text-sm file:font-medium
                            file:bg-primary file:text-white
                            hover:file:bg-primary-hover
                            file:cursor-pointer cursor-pointer
                            disabled:opacity-50"
                        />
                        {uploading && (
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary"></div>
                        )}
                      </div>
                      <p className="text-xs text-gray-500">
                        Supported formats: PDF, DOCX, XLSX, DOC, XLS, PNG, JPG, TXT, CSV (max 10MB)
                      </p>
                    </div>
                  </div>
                )}

                {/* Evidence List */}
                {vendor.evidence && vendor.evidence.length > 0 ? (
                  <div className="space-y-3">
                    {vendor.evidence.map((evidence) => (
                      <div
                        key={evidence.id}
                        className="flex items-center justify-between p-4 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">{getFileIcon(evidence.fileType)}</span>
                          <div>
                            <p className="font-medium text-gray-900">{evidence.fileName}</p>
                            <p className="text-sm text-gray-500">
                              {evidence.description || 'No description'}
                              {' • '}
                              Uploaded by {evidence.uploadedBy?.fullName || 'Unknown'}
                              {' • '}
                              {formatDate(evidence.createdAt)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleDownload(evidence.id, evidence.fileName)}
                            className="px-3 py-1 text-sm text-primary border border-primary rounded hover:bg-primary hover:text-white transition-colors"
                          >
                            Download
                          </button>
                          {canModify && (
                            <>
                              {confirmDelete === evidence.id ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => handleDeleteEvidence(evidence.id)}
                                    disabled={deleting}
                                    className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
                                  >
                                    {deleting ? 'Deleting...' : 'Confirm'}
                                  </button>
                                  <button
                                    onClick={() => setConfirmDelete(null)}
                                    className="px-3 py-1 text-sm text-gray-600 border border-gray-300 rounded hover:bg-gray-50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDelete(evidence.id)}
                                  className="px-3 py-1 text-sm text-red-600 border border-red-300 rounded hover:bg-red-50"
                                >
                                  Delete
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 text-gray-500">
                    <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                    <p className="mt-4">No evidence files uploaded yet</p>
                    {canModify && <p className="text-sm">Upload SOC 2 reports, security certifications, or other compliance documents</p>}
                  </div>
                )}
              </div>
            )}

            {/* Assessments Tab */}
            {activeTab === 'assessments' && (
              <div className="space-y-4">
                {vendor.assessments && vendor.assessments.length > 0 ? (
                  vendor.assessments.map((assessment) => (
                    <div
                      key={assessment.id}
                      className="p-4 bg-white border border-gray-200 rounded-lg"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-3">
                          <span className={`px-2 py-1 text-xs font-medium rounded-full capitalize ${getRiskTierColor(assessment.riskLevel)}`}>
                            {assessment.riskLevel} risk
                          </span>
                          <span className="text-sm text-gray-600">
                            Score: {assessment.score}/100
                          </span>
                        </div>
                        <span className="text-sm text-gray-500">
                          {formatDate(assessment.assessmentDate)}
                        </span>
                      </div>
                      {assessment.findings && (
                        <p className="text-sm text-gray-700 mt-2">{assessment.findings}</p>
                      )}
                      <p className="text-xs text-gray-500 mt-2">
                        Assessed by {assessment.assessedBy.fullName}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-12 text-gray-500">
                    <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                    </svg>
                    <p className="mt-4">No assessments recorded yet</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default VendorDetail;
