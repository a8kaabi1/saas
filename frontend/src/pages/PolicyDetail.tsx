import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Breadcrumb } from '../components/Breadcrumb';
import { API_URL } from '../utils/api';

interface PolicyVersion {
  id: string;
  versionNumber: number;
  content: string;
  revisionNotes: string | null;
  createdAt: string;
  createdBy: {
    id: string;
    fullName: string;
  };
  approvedBy: {
    id: string;
    fullName: string;
  } | null;
  approvedAt: string | null;
}

interface Policy {
  id: string;
  title: string;
  summary: string | null;
  status: 'draft' | 'under_review' | 'published' | 'archived';
  category: string | null;
  effectiveDate: string | null;
  reviewDate: string | null;
  currentVersionId: string | null;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    fullName: string;
    email: string;
  };
  versions: PolicyVersion[];
}

// Roles that can edit policies
const canModifyPolicies = (role: string | undefined): boolean => {
  return role !== 'viewer';
};

const statusColors: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  under_review: 'bg-yellow-100 text-yellow-700',
  published: 'bg-green-100 text-green-700',
  archived: 'bg-red-100 text-red-700',
};

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  under_review: 'Under Review',
  published: 'Published',
  archived: 'Archived',
};

export function PolicyDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, token, logout } = useAuth();
  const canModify = canModifyPolicies(user?.role);

  const [policy, setPolicy] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectComments, setRejectComments] = useState('');

  // Check if user can approve/reject
  const canApprove = user?.role === 'org_admin' || user?.role === 'audit_manager';

  // Compare mode
  const [compareMode, setCompareMode] = useState(false);
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);

  useEffect(() => {
    fetchPolicy();
  }, [id, token]);

  const fetchPolicy = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/policies/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Policy not found');
      }

      const data = await response.json();
      setPolicy(data.policy);
      setSelectedVersionId(data.policy.currentVersionId);
    } catch (err: any) {
      setError(err.message || 'Failed to load policy');
    } finally {
      setLoading(false);
    }
  };

  const handleArchive = async () => {
    setArchiving(true);
    try {
      const response = await fetch(`http://localhost:3001/api/policies/${id}/archive`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to archive policy');
      }

      await fetchPolicy();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setArchiving(false);
    }
  };

  const handleSubmitForReview = async () => {
    setSubmitting(true);
    try {
      const response = await fetch(`http://localhost:3001/api/policies/${id}/submit-for-review`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to submit for review');
      }

      await fetchPolicy();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      const response = await fetch(`http://localhost:3001/api/policies/${id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ comments: 'Approved' }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to approve policy');
      }

      await fetchPolicy();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    if (!rejectComments.trim()) {
      setError('Please provide rejection comments');
      return;
    }

    setRejecting(true);
    try {
      const response = await fetch(`http://localhost:3001/api/policies/${id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ comments: rejectComments }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to reject policy');
      }

      setShowRejectModal(false);
      setRejectComments('');
      await fetchPolicy();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRejecting(false);
    }
  };

  const selectedVersion = policy?.versions.find(v => v.id === selectedVersionId);
  const compareVersion = policy?.versions.find(v => v.id === compareVersionId);

  // Simple diff highlighting (basic word-level comparison)
  const renderDiff = () => {
    if (!selectedVersion || !compareVersion) return null;

    return (
      <div className="grid grid-cols-2 gap-4">
        <div>
          <h4 className="font-medium text-gray-700 mb-2">Version {compareVersion.versionNumber}</h4>
          <div
            className="prose prose-sm max-w-none bg-red-50 p-4 rounded-lg border border-red-200"
            dangerouslySetInnerHTML={{ __html: compareVersion.content }}
          />
        </div>
        <div>
          <h4 className="font-medium text-gray-700 mb-2">Version {selectedVersion.versionNumber}</h4>
          <div
            className="prose prose-sm max-w-none bg-green-50 p-4 rounded-lg border border-green-200"
            dangerouslySetInnerHTML={{ __html: selectedVersion.content }}
          />
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading policy...</p>
        </div>
      </div>
    );
  }

  if (error || !policy) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Policy Not Found</h2>
          <p className="text-gray-600 mb-4">{error || 'The requested policy could not be found.'}</p>
          <Link to="/policies" className="text-primary hover:text-primary-hover">
            Back to Policies
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Reject Policy</h3>
            <p className="text-gray-600 mb-4">
              Please provide feedback on why this policy is being rejected.
            </p>
            <textarea
              value={rejectComments}
              onChange={(e) => setRejectComments(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary mb-4"
              placeholder="Enter rejection comments..."
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectComments('');
                }}
                disabled={rejecting}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={rejecting || !rejectComments.trim()}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {rejecting ? 'Rejecting...' : 'Reject Policy'}
              </button>
            </div>
          </div>
        </div>
      )}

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
                <Link to="/policies" className="text-sm font-medium text-gray-900">Policies</Link>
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
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Breadcrumb */}
        <div className="mb-6">
          <Breadcrumb
            items={[
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'Policies', href: '/policies' },
              { label: policy.title },
            ]}
          />
        </div>

        {/* Policy Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6">
          <div className="px-6 py-4 border-b border-gray-200">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h2 className="text-2xl font-bold text-gray-900">{policy.title}</h2>
                  <span className={`px-2 py-1 text-xs font-medium rounded-full ${statusColors[policy.status]}`}>
                    {statusLabels[policy.status]}
                  </span>
                </div>
                {policy.summary && (
                  <p className="text-gray-600">{policy.summary}</p>
                )}
              </div>
              {canModify && (
                <div className="flex gap-2">
                  <Link
                    to={`/policies/${policy.id}/edit`}
                    className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Edit
                  </Link>
                  {policy.status === 'draft' && (
                    <button
                      onClick={handleSubmitForReview}
                      disabled={submitting}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                    >
                      {submitting ? 'Submitting...' : 'Submit for Review'}
                    </button>
                  )}
                  {policy.status === 'under_review' && canApprove && (
                    <>
                      <button
                        onClick={handleApprove}
                        disabled={approving}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                      >
                        {approving ? 'Approving...' : 'Approve'}
                      </button>
                      <button
                        onClick={() => setShowRejectModal(true)}
                        className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {policy.status === 'published' && (
                    <button
                      onClick={handleArchive}
                      disabled={archiving}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                    >
                      {archiving ? 'Archiving...' : 'Archive'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Policy Meta */}
          <div className="px-6 py-4 bg-gray-50 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Category</span>
              <p className="font-medium text-gray-900">{policy.category || '-'}</p>
            </div>
            <div>
              <span className="text-gray-500">Owner</span>
              <p className="font-medium text-gray-900">{policy.owner.fullName}</p>
            </div>
            <div>
              <span className="text-gray-500">Effective Date</span>
              <p className="font-medium text-gray-900">
                {policy.effectiveDate ? new Date(policy.effectiveDate).toLocaleDateString() : '-'}
              </p>
            </div>
            <div>
              <span className="text-gray-500">Review Date</span>
              <p className="font-medium text-gray-900">
                {policy.reviewDate ? new Date(policy.reviewDate).toLocaleDateString() : '-'}
              </p>
            </div>
          </div>
        </div>

        {/* Version Control Bar */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium text-gray-700">Version:</span>
              <select
                value={selectedVersionId || ''}
                onChange={(e) => setSelectedVersionId(e.target.value)}
                className="px-3 py-1 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {policy.versions.map(v => (
                  <option key={v.id} value={v.id}>
                    v{v.versionNumber} - {new Date(v.createdAt).toLocaleDateString()}
                    {v.id === policy.currentVersionId ? ' (Current)' : ''}
                  </option>
                ))}
              </select>
              <span className="text-sm text-gray-500">
                {policy.versions.length} version(s)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowVersionHistory(!showVersionHistory)}
                className="text-sm text-primary hover:text-primary-hover"
              >
                {showVersionHistory ? 'Hide History' : 'Show History'}
              </button>
              {policy.versions.length > 1 && (
                <button
                  onClick={() => setCompareMode(!compareMode)}
                  className={`text-sm px-3 py-1 rounded border ${
                    compareMode
                      ? 'border-primary bg-primary text-white'
                      : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Compare
                </button>
              )}
            </div>
          </div>

          {/* Compare Mode Selector */}
          {compareMode && policy.versions.length > 1 && (
            <div className="mt-4 pt-4 border-t border-gray-200">
              <div className="flex items-center gap-4">
                <span className="text-sm text-gray-700">Compare with:</span>
                <select
                  value={compareVersionId || ''}
                  onChange={(e) => setCompareVersionId(e.target.value)}
                  className="px-3 py-1 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select version...</option>
                  {policy.versions
                    .filter(v => v.id !== selectedVersionId)
                    .map(v => (
                      <option key={v.id} value={v.id}>
                        v{v.versionNumber} - {new Date(v.createdAt).toLocaleDateString()}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Version History Panel */}
        {showVersionHistory && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6 overflow-hidden">
            <div className="px-6 py-3 bg-gray-50 border-b border-gray-200">
              <h3 className="font-semibold text-gray-900">Version History</h3>
            </div>
            <div className="divide-y divide-gray-200">
              {policy.versions.map(version => (
                <div
                  key={version.id}
                  className={`px-6 py-4 ${
                    version.id === selectedVersionId ? 'bg-blue-50' : 'hover:bg-gray-50'
                  } cursor-pointer`}
                  onClick={() => setSelectedVersionId(version.id)}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900">Version {version.versionNumber}</span>
                        {version.id === policy.currentVersionId && (
                          <span className="px-2 py-0.5 text-xs bg-primary text-white rounded">Current</span>
                        )}
                      </div>
                      <p className="text-sm text-gray-500">
                        Created by {version.createdBy.fullName} on{' '}
                        {new Date(version.createdAt).toLocaleString()}
                      </p>
                      {version.revisionNotes && (
                        <p className="text-sm text-gray-600 mt-1">
                          <span className="font-medium">Notes:</span> {version.revisionNotes}
                        </p>
                      )}
                    </div>
                    {version.id === selectedVersionId && (
                      <svg className="w-5 h-5 text-primary" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Policy Content */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="font-semibold text-gray-900">
              {compareMode && compareVersionId ? 'Version Comparison' : 'Policy Content'}
            </h3>
          </div>
          <div className="p-6">
            {compareMode && compareVersionId ? (
              renderDiff()
            ) : selectedVersion ? (
              <div
                className="prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{ __html: selectedVersion.content }}
              />
            ) : (
              <p className="text-gray-500">No content available.</p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default PolicyDetail;
