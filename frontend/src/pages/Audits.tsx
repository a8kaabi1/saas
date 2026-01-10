import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../utils/api';

interface Audit {
  id: string;
  name: string;
  description: string | null;
  status: string;
  overallScore: number | null;
  certificationLevel: string | null;
  isTrial: boolean;
  createdAt: string;
  package: {
    name: string;
  };
  createdBy: {
    fullName: string;
  };
  frameworks: Array<{
    framework: {
      name: string;
    };
  }>;
  aiSystems: Array<{
    aiSystem: {
      name: string;
    };
  }>;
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

export function Audits() {
  const { user, token, logout } = useAuth();
  const [audits, setAudits] = useState<Audit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Only org_admin and audit_manager can create audits
  const canCreateAudit = user?.role === 'org_admin' || user?.role === 'audit_manager';

  useEffect(() => {
    const fetchAudits = async () => {
      try {
        const response = await fetch(`${API_URL}/api/audits`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch audits');
        }

        const data = await response.json();
        setAudits(data.audits || []);
      } catch (err: any) {
        setError(err.message || 'Failed to load audits');
      } finally {
        setLoading(false);
      }
    };

    fetchAudits();
  }, [token]);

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
              <span className="text-sm text-gray-600">
                {user?.fullName}
              </span>
              <button
                onClick={logout}
                className="text-sm font-medium text-gray-600 hover:text-gray-900"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Audits</h2>
            <p className="mt-1 text-sm text-gray-600">
              Manage your compliance audits and assessments.
            </p>
          </div>
          {canCreateAudit && (
            <Link
              to="/audits/new"
              className="inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
            >
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              New Audit
            </Link>
          )}
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading audits...</p>
          </div>
        ) : audits.length === 0 ? (
          /* Empty State */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-gray-900">No audits yet</h3>
            <p className="mt-2 text-sm text-gray-600">
              {canCreateAudit
                ? 'Get started by creating your first compliance audit.'
                : 'No audits have been created yet. Contact your admin or audit manager to create one.'}
            </p>
            {canCreateAudit && (
              <Link
                to="/audits/new"
                className="mt-6 inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
              >
                Start New Audit
              </Link>
            )}
          </div>
        ) : (
          /* Audit List */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Audit
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Package
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Frameworks
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Score
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Created
                  </th>
                  <th scope="col" className="relative px-6 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {audits.map((audit) => (
                  <tr key={audit.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <Link
                          to={`/audits/${audit.id}`}
                          className="text-sm font-medium text-gray-900 hover:text-primary"
                        >
                          {audit.name}
                        </Link>
                        {audit.description && (
                          <div className="text-sm text-gray-500 truncate max-w-xs">
                            {audit.description}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${statusColors[audit.status] || 'bg-gray-100 text-gray-700'}`}>
                        {statusLabels[audit.status] || audit.status}
                      </span>
                      {audit.isTrial && (
                        <span className="ml-2 inline-flex px-2 py-1 text-xs font-medium rounded-full bg-yellow-100 text-yellow-700">
                          Trial
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {audit.package.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {audit.frameworks.length > 0
                        ? audit.frameworks.map(f => f.framework.name).join(', ')
                        : '-'
                      }
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {audit.overallScore !== null ? (
                        <span className="font-medium text-primary">{audit.overallScore}%</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(audit.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <Link
                        to={`/audits/${audit.id}`}
                        className="text-primary hover:text-primary-hover"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

export default Audits;
