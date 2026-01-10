import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Breadcrumb } from '../components/Breadcrumb';
import { API_URL } from '../utils/api';

interface ActionItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  dueDate: string | null;
  assignee: {
    fullName: string;
  } | null;
  createdAt: string;
}

interface Risk {
  id: string;
  title: string;
  description: string;
  category: string;
  likelihood: string;
  impact: string;
  riskScore: number;
  status: string;
  mitigationPlan: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  aiSystemLinks: Array<{
    aiSystem: {
      id: string;
      name: string;
      description: string;
    };
  }>;
  controlLinks: Array<{
    control: {
      id: string;
      name: string;
      controlId: string;
      framework: {
        name: string;
      };
    };
  }>;
  actionItems: ActionItem[];
}

// Roles that can modify risks
const canModifyRisks = (role: string | undefined): boolean => {
  return role !== 'viewer';
};

const getRiskScoreColor = (score: number) => {
  if (score >= 6) return 'bg-red-100 text-red-800';
  if (score >= 4) return 'bg-amber-100 text-amber-800';
  return 'bg-green-100 text-green-800';
};

const getStatusColor = (status: string) => {
  switch (status) {
    case 'open': return 'bg-red-100 text-red-800';
    case 'in_progress': return 'bg-amber-100 text-amber-800';
    case 'mitigated': return 'bg-green-100 text-green-800';
    case 'accepted': return 'bg-blue-100 text-blue-800';
    default: return 'bg-gray-100 text-gray-800';
  }
};

const getActionItemStatusColor = (status: string) => {
  switch (status) {
    case 'open': return 'bg-red-100 text-red-700';
    case 'in_progress': return 'bg-amber-100 text-amber-700';
    case 'completed': return 'bg-green-100 text-green-700';
    default: return 'bg-gray-100 text-gray-700';
  }
};

export function RiskDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [risk, setRisk] = useState<Risk | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const canModify = canModifyRisks(user?.role);

  useEffect(() => {
    const fetchRisk = async () => {
      try {
        const response = await fetch(`http://localhost:3001/api/risks/${id}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error('Risk not found');
          }
          throw new Error('Failed to fetch risk');
        }

        const data = await response.json();
        setRisk(data.risk);
      } catch (err: any) {
        setError(err.message || 'Failed to load risk');
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchRisk();
    }
  }, [id, token]);

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this risk? This will also delete all associated action items. This action cannot be undone.')) {
      return;
    }

    setDeleting(true);
    try {
      const response = await fetch(`http://localhost:3001/api/risks/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete risk');
      }

      navigate('/risks');
    } catch (err: any) {
      setError(err.message || 'Failed to delete risk');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading risk...</p>
        </div>
      </div>
    );
  }

  if (error || !risk) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold text-primary">AuditAI</h1>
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
            <p className="text-red-600">{error || 'Risk not found'}</p>
            <Link to="/risks" className="mt-4 inline-block text-primary hover:underline">
              Back to Risks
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
                <Link to="/audits" className="text-sm font-medium text-gray-600 hover:text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-900">Risks</Link>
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
              { label: 'Risks', href: '/risks' },
              { label: risk.title },
            ]}
          />

          {canModify && (
            <div className="flex items-center gap-3">
              <Link
                to={`/risks/${id}/edit`}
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
            </div>
          )}
        </div>

        {/* Risk Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-2xl font-bold text-gray-900">{risk.title}</h2>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(risk.status)}`}>
                  {risk.status.replace('_', ' ')}
                </span>
                <span className="px-3 py-1 rounded-full text-sm font-medium bg-gray-100 text-gray-700 capitalize">
                  {risk.category.replace('_', ' ')}
                </span>
              </div>
              {risk.description && (
                <p className="mt-3 text-gray-600">{risk.description}</p>
              )}
              <div className="mt-4 flex items-center gap-6 text-sm text-gray-500 flex-wrap">
                <span>Owner: {risk.owner?.fullName || 'Unassigned'}</span>
                {risk.dueDate && (
                  <span>Due: {new Date(risk.dueDate).toLocaleDateString()}</span>
                )}
                <span>Created: {new Date(risk.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            <div className="text-center ml-6">
              <div className={`text-4xl font-bold px-4 py-2 rounded-lg ${getRiskScoreColor(risk.riskScore)}`}>
                {risk.riskScore}
              </div>
              <div className="text-sm text-gray-500 mt-1">Risk Score</div>
              <div className="mt-2 text-xs text-gray-500">
                <div>Likelihood: <span className="font-medium capitalize">{risk.likelihood}</span></div>
                <div>Impact: <span className="font-medium capitalize">{risk.impact}</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Content Grid */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Mitigation Plan */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Mitigation Plan</h3>
            {risk.mitigationPlan ? (
              <p className="text-gray-600 whitespace-pre-wrap">{risk.mitigationPlan}</p>
            ) : (
              <p className="text-gray-400 italic">No mitigation plan defined.</p>
            )}
          </div>

          {/* Linked AI Systems */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Linked AI Systems</h3>
            {risk.aiSystemLinks.length === 0 ? (
              <p className="text-gray-400 italic">No AI systems linked to this risk.</p>
            ) : (
              <ul className="space-y-2">
                {risk.aiSystemLinks.map((link) => (
                  <li key={link.aiSystem.id} className="p-3 bg-gray-50 rounded-lg">
                    <Link
                      to={`/ai-systems/${link.aiSystem.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {link.aiSystem.name}
                    </Link>
                    {link.aiSystem.description && (
                      <div className="text-sm text-gray-500 mt-1 line-clamp-2">
                        {link.aiSystem.description}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Linked Controls */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Linked Controls</h3>
            {risk.controlLinks.length === 0 ? (
              <p className="text-gray-400 italic">No controls linked to this risk.</p>
            ) : (
              <ul className="space-y-2">
                {risk.controlLinks.map((link) => (
                  <li key={link.control.id} className="p-3 bg-gray-50 rounded-lg">
                    <div className="font-medium text-gray-900">
                      {link.control.controlId}: {link.control.name}
                    </div>
                    <div className="text-sm text-gray-500">
                      Framework: {link.control.framework.name}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Action Items */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Action Items</h3>
              {canModify && (
                <button className="text-sm text-primary hover:underline">
                  + Add Action Item
                </button>
              )}
            </div>
            {risk.actionItems.length === 0 ? (
              <p className="text-gray-400 italic">No action items created.</p>
            ) : (
              <ul className="space-y-3">
                {risk.actionItems.map((item) => (
                  <li key={item.id} className="p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div className="font-medium text-gray-900">{item.title}</div>
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${getActionItemStatusColor(item.status)}`}>
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                    {item.description && (
                      <div className="text-sm text-gray-500 mt-1">{item.description}</div>
                    )}
                    <div className="text-xs text-gray-400 mt-2 flex gap-4">
                      {item.assignee && <span>Assignee: {item.assignee.fullName}</span>}
                      {item.dueDate && <span>Due: {new Date(item.dueDate).toLocaleDateString()}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default RiskDetail;
