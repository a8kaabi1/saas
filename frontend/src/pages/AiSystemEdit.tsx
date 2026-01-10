import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../utils/api';

interface AiSystem {
  id: string;
  name: string;
  description: string | null;
  systemOwner: string | null;
  businessUnit: string | null;
  deploymentStage: string;
  environment: string;
  isThirdParty: boolean;
  vendorName: string | null;
  modelProvider: string | null;
  modelVersion: string | null;
  dataSourcesDescription: string | null;
  dataSensitivity: string | null;
  riskTier: string;
  euAiActCategory: string | null;
  impactDomain: string | null;
  lifecycleStatus: string;
}

export function AiSystemEdit() {
  const { id } = useParams<{ id: string }>();
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [aiSystem, setAiSystem] = useState<AiSystem | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemOwner, setSystemOwner] = useState('');
  const [businessUnit, setBusinessUnit] = useState('');
  const [deploymentStage, setDeploymentStage] = useState('development');
  const [environment, setEnvironment] = useState('cloud');
  const [isThirdParty, setIsThirdParty] = useState(false);
  const [vendorName, setVendorName] = useState('');
  const [modelProvider, setModelProvider] = useState('');
  const [modelVersion, setModelVersion] = useState('');
  const [dataSourcesDescription, setDataSourcesDescription] = useState('');
  const [dataSensitivity, setDataSensitivity] = useState('internal');
  const [riskTier, setRiskTier] = useState('medium');
  const [euAiActCategory, setEuAiActCategory] = useState('limited');
  const [impactDomain, setImpactDomain] = useState('');
  const [lifecycleStatus, setLifecycleStatus] = useState('active');

  useEffect(() => {
    const fetchAiSystem = async () => {
      try {
        const response = await fetch(`${API_URL}/api/ai-systems/${id}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error('AI System not found');
          }
          throw new Error('Failed to fetch AI System');
        }

        const data = await response.json();
        const system = data.aiSystem;
        setAiSystem(system);

        // Populate form fields
        setName(system.name || '');
        setDescription(system.description || '');
        setSystemOwner(system.systemOwner || '');
        setBusinessUnit(system.businessUnit || '');
        setDeploymentStage(system.deploymentStage || 'development');
        setEnvironment(system.environment || 'cloud');
        setIsThirdParty(system.isThirdParty || false);
        setVendorName(system.vendorName || '');
        setModelProvider(system.modelProvider || '');
        setModelVersion(system.modelVersion || '');
        setDataSourcesDescription(system.dataSourcesDescription || '');
        setDataSensitivity(system.dataSensitivity || 'internal');
        setRiskTier(system.riskTier || 'medium');
        setEuAiActCategory(system.euAiActCategory || 'limited');
        setImpactDomain(system.impactDomain || '');
        setLifecycleStatus(system.lifecycleStatus || 'active');
      } catch (err: any) {
        setError(err.message || 'Failed to load AI System');
      } finally {
        setLoading(false);
      }
    };

    if (id && token) {
      fetchAiSystem();
    }
  }, [id, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMessage('');

    if (!name.trim()) {
      setError('AI System name is required');
      setSubmitting(false);
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/ai-systems/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          systemOwner: systemOwner.trim() || null,
          businessUnit: businessUnit.trim() || null,
          deploymentStage,
          environment,
          isThirdParty,
          vendorName: vendorName.trim() || null,
          modelProvider: modelProvider.trim() || null,
          modelVersion: modelVersion.trim() || null,
          dataSourcesDescription: dataSourcesDescription.trim() || null,
          dataSensitivity,
          riskTier,
          euAiActCategory,
          impactDomain: impactDomain.trim() || null,
          lifecycleStatus,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to update AI System');
      }

      setSuccessMessage('AI System updated successfully!');
      setTimeout(() => {
        navigate(`/ai-systems/${id}`);
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Failed to update AI System');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading AI System...</p>
        </div>
      </div>
    );
  }

  if (error && !aiSystem) {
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
            <p className="text-red-600">{error}</p>
            <Link to="/ai-systems" className="mt-4 inline-block text-primary hover:underline">
              Back to AI Systems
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
                <Link to="/ai-systems" className="text-sm font-medium text-gray-900">AI Systems</Link>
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
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <Link to={`/ai-systems/${id}`} className="text-sm text-primary hover:underline flex items-center gap-1">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to AI System
          </Link>
          <h2 className="text-2xl font-bold text-gray-900 mt-4">Edit AI System</h2>
          <p className="mt-1 text-sm text-gray-600">
            Update the AI System details.
          </p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4 text-green-700">
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Basic Info */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Basic Information</h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                  Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Customer Service Chatbot"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the AI system and its purpose..."
                  rows={3}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="systemOwner" className="block text-sm font-medium text-gray-700 mb-1">
                    System Owner
                  </label>
                  <input
                    type="text"
                    id="systemOwner"
                    value={systemOwner}
                    onChange={(e) => setSystemOwner(e.target.value)}
                    placeholder="e.g., John Smith"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>

                <div>
                  <label htmlFor="businessUnit" className="block text-sm font-medium text-gray-700 mb-1">
                    Business Unit
                  </label>
                  <input
                    type="text"
                    id="businessUnit"
                    value={businessUnit}
                    onChange={(e) => setBusinessUnit(e.target.value)}
                    placeholder="e.g., Customer Support"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Deployment Info */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Deployment Information</h3>

            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="deploymentStage" className="block text-sm font-medium text-gray-700 mb-1">
                    Deployment Stage
                  </label>
                  <select
                    id="deploymentStage"
                    value={deploymentStage}
                    onChange={(e) => setDeploymentStage(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  >
                    <option value="research">Research</option>
                    <option value="development">Development</option>
                    <option value="pilot">Pilot</option>
                    <option value="production">Production</option>
                    <option value="deprecated">Deprecated</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="environment" className="block text-sm font-medium text-gray-700 mb-1">
                    Environment
                  </label>
                  <select
                    id="environment"
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  >
                    <option value="cloud">Cloud</option>
                    <option value="on_premise">On Premise</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="lifecycleStatus" className="block text-sm font-medium text-gray-700 mb-1">
                  Lifecycle Status
                </label>
                <select
                  id="lifecycleStatus"
                  value={lifecycleStatus}
                  onChange={(e) => setLifecycleStatus(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="active">Active</option>
                  <option value="deprecated">Deprecated</option>
                  <option value="retired">Retired</option>
                </select>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="isThirdParty"
                  checked={isThirdParty}
                  onChange={(e) => setIsThirdParty(e.target.checked)}
                  className="h-4 w-4 text-primary focus:ring-primary border-gray-300 rounded"
                />
                <label htmlFor="isThirdParty" className="text-sm font-medium text-gray-700">
                  Third-party AI system
                </label>
              </div>

              {isThirdParty && (
                <div>
                  <label htmlFor="vendorName" className="block text-sm font-medium text-gray-700 mb-1">
                    Vendor Name
                  </label>
                  <input
                    type="text"
                    id="vendorName"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g., OpenAI, Google, Microsoft"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Model Details */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Model Details</h3>

            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="modelProvider" className="block text-sm font-medium text-gray-700 mb-1">
                    Model Provider
                  </label>
                  <input
                    type="text"
                    id="modelProvider"
                    value={modelProvider}
                    onChange={(e) => setModelProvider(e.target.value)}
                    placeholder="e.g., Anthropic, OpenAI"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>

                <div>
                  <label htmlFor="modelVersion" className="block text-sm font-medium text-gray-700 mb-1">
                    Model Version
                  </label>
                  <input
                    type="text"
                    id="modelVersion"
                    value={modelVersion}
                    onChange={(e) => setModelVersion(e.target.value)}
                    placeholder="e.g., GPT-4, Claude 3.5"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="dataSourcesDescription" className="block text-sm font-medium text-gray-700 mb-1">
                  Data Sources Description
                </label>
                <textarea
                  id="dataSourcesDescription"
                  value={dataSourcesDescription}
                  onChange={(e) => setDataSourcesDescription(e.target.value)}
                  placeholder="Describe the data sources used by this AI system..."
                  rows={2}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Risk Classification */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Risk Classification</h3>

            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="riskTier" className="block text-sm font-medium text-gray-700 mb-1">
                    Risk Tier
                  </label>
                  <select
                    id="riskTier"
                    value={riskTier}
                    onChange={(e) => setRiskTier(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="dataSensitivity" className="block text-sm font-medium text-gray-700 mb-1">
                    Data Sensitivity
                  </label>
                  <select
                    id="dataSensitivity"
                    value={dataSensitivity}
                    onChange={(e) => setDataSensitivity(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  >
                    <option value="public">Public</option>
                    <option value="internal">Internal</option>
                    <option value="confidential">Confidential</option>
                    <option value="restricted">Restricted</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="euAiActCategory" className="block text-sm font-medium text-gray-700 mb-1">
                    EU AI Act Category
                  </label>
                  <select
                    id="euAiActCategory"
                    value={euAiActCategory}
                    onChange={(e) => setEuAiActCategory(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  >
                    <option value="minimal">Minimal Risk</option>
                    <option value="limited">Limited Risk</option>
                    <option value="high_risk">High Risk</option>
                    <option value="prohibited">Prohibited</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="impactDomain" className="block text-sm font-medium text-gray-700 mb-1">
                    Impact Domain
                  </label>
                  <input
                    type="text"
                    id="impactDomain"
                    value={impactDomain}
                    onChange={(e) => setImpactDomain(e.target.value)}
                    placeholder="e.g., Healthcare, Finance, HR"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Submit */}
          <div className="flex items-center justify-end gap-4">
            <Link
              to={`/ai-systems/${id}`}
              className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default AiSystemEdit;
