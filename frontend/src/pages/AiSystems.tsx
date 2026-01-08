import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface AiSystem {
  id: string;
  name: string;
  description: string | null;
  systemOwner: string | null;
  businessUnit: string | null;
  deploymentStage: string;
  environment: string;
  isThirdParty: boolean;
  riskTier: string;
  lifecycleStatus: string;
  createdAt: string;
  frameworks: Array<{
    framework: {
      name: string;
    };
  }>;
}

// Roles that can create/edit/delete AI systems (everyone except viewer)
const canModifyAiSystems = (role: string | undefined): boolean => {
  return role !== 'viewer';
};

const riskTierColors: Record<string, string> = {
  low: 'bg-green-100 text-green-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

const deploymentStageLabels: Record<string, string> = {
  research: 'Research',
  development: 'Development',
  pilot: 'Pilot',
  production: 'Production',
  deprecated: 'Deprecated',
};

export function AiSystems() {
  const { user, token, logout } = useAuth();
  const canModify = canModifyAiSystems(user?.role);

  const [aiSystems, setAiSystems] = useState<AiSystem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<AiSystem | null>(null);

  useEffect(() => {
    fetchAiSystems();
  }, [token]);

  const fetchAiSystems = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/ai-systems', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch AI systems');
      }

      const data = await response.json();
      setAiSystems(data.aiSystems || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load AI systems');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (system: AiSystem) => {
    setDeleting(system.id);
    try {
      const response = await fetch(`http://localhost:3001/api/ai-systems/${system.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to delete AI system');
      }

      // Remove from list
      setAiSystems(prev => prev.filter(s => s.id !== system.id));
      setDeleteConfirm(null);
    } catch (err: any) {
      setError(err.message || 'Failed to delete AI system');
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Delete AI System</h3>
            <p className="text-gray-600 mb-4">
              Are you sure you want to delete <span className="font-medium">{deleteConfirm.name}</span>?
              This will remove the system from all associated audits. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                disabled={deleting !== null}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                disabled={deleting !== null}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting === deleteConfirm.id ? 'Deleting...' : 'Delete'}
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
                <Link to="/ai-systems" className="text-sm font-medium text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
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
            <h2 className="text-2xl font-bold text-gray-900">AI Systems Inventory</h2>
            <p className="mt-1 text-sm text-gray-600">
              Track and manage your organization's AI systems.
            </p>
          </div>
          {canModify && (
            <Link
              to="/ai-systems/new"
              className="inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
            >
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Add AI System
            </Link>
          )}
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
            {error}
            <button onClick={() => setError('')} className="ml-4 text-red-500 hover:text-red-700">
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading AI systems...</p>
          </div>
        ) : aiSystems.length === 0 ? (
          /* Empty State */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-gray-900">No AI systems registered</h3>
            <p className="mt-2 text-sm text-gray-600">
              {canModify
                ? 'Start by adding your AI systems to the inventory.'
                : 'No AI systems have been added yet. Contact your admin to add one.'}
            </p>
            {canModify && (
              <Link
                to="/ai-systems/new"
                className="mt-6 inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
              >
                Add First AI System
              </Link>
            )}
          </div>
        ) : (
          /* AI Systems List */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    System
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Stage
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Risk Tier
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Owner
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
                {aiSystems.map((system) => (
                  <tr key={system.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <Link
                          to={`/ai-systems/${system.id}`}
                          className="text-sm font-medium text-gray-900 hover:text-primary"
                        >
                          {system.name}
                        </Link>
                        {system.description && (
                          <div className="text-sm text-gray-500 truncate max-w-xs">
                            {system.description}
                          </div>
                        )}
                        {system.isThirdParty && (
                          <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded bg-purple-100 text-purple-700 mt-1">
                            Third Party
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {deploymentStageLabels[system.deploymentStage] || system.deploymentStage}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${riskTierColors[system.riskTier] || 'bg-gray-100 text-gray-700'}`}>
                        {system.riskTier.charAt(0).toUpperCase() + system.riskTier.slice(1)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {system.systemOwner || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(system.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end gap-3">
                        <Link
                          to={`/ai-systems/${system.id}`}
                          className="text-primary hover:text-primary-hover"
                        >
                          View
                        </Link>
                        {canModify && (
                          <>
                            <Link
                              to={`/ai-systems/${system.id}/edit`}
                              className="text-primary hover:text-primary-hover"
                            >
                              Edit
                            </Link>
                            <button
                              onClick={() => setDeleteConfirm(system)}
                              className="text-red-600 hover:text-red-700"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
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

export default AiSystems;
