import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface Package {
  id: string;
  name: string;
  slug: string;
  priceMonthly: string;
  maxFrameworks: number;
  maxAiSystemsPerAudit: number;
  maxEvidenceFiles: number;
  includesRemediation: boolean;
  features: string[] | string;
}

interface Framework {
  id: string;
  name: string;
  description: string;
}

interface AiSystem {
  id: string;
  name: string;
  description: string;
}

export function AuditNew() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [packages, setPackages] = useState<Package[]>([]);
  const [frameworks, setFrameworks] = useState<Framework[]>([]);
  const [aiSystems, setAiSystems] = useState<AiSystem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [selectedFrameworkIds, setSelectedFrameworkIds] = useState<string[]>([]);
  const [selectedAiSystemIds, setSelectedAiSystemIds] = useState<string[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [packagesRes, frameworksRes, aiSystemsRes] = await Promise.all([
          fetch('http://localhost:3001/api/packages'),
          fetch('http://localhost:3001/api/frameworks'),
          fetch('http://localhost:3001/api/ai-systems', {
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          }),
        ]);

        const packagesData = await packagesRes.json();
        const frameworksData = await frameworksRes.json();
        const aiSystemsData = await aiSystemsRes.json();

        setPackages(packagesData.packages || []);
        setFrameworks(frameworksData.frameworks || []);
        setAiSystems(aiSystemsData.aiSystems || []);

        // Select first package by default
        if (packagesData.packages?.length > 0) {
          setSelectedPackageId(packagesData.packages[0].id);
        }
      } catch (err) {
        console.error('Failed to fetch data:', err);
        setError('Failed to load form data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    if (!name.trim()) {
      setError('Audit name is required');
      setSubmitting(false);
      return;
    }

    if (!selectedPackageId) {
      setError('Please select a package');
      setSubmitting(false);
      return;
    }

    try {
      const response = await fetch('http://localhost:3001/api/audits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          packageId: selectedPackageId,
          frameworkIds: selectedFrameworkIds,
          aiSystemIds: selectedAiSystemIds,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to create audit');
      }

      const data = await response.json();
      navigate(`/audits/${data.audit.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create audit');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleFramework = (id: string) => {
    setSelectedFrameworkIds(prev =>
      prev.includes(id)
        ? prev.filter(f => f !== id)
        : [...prev, id]
    );
  };

  const toggleAiSystem = (id: string) => {
    setSelectedAiSystemIds(prev =>
      prev.includes(id)
        ? prev.filter(a => a !== id)
        : [...prev, id]
    );
  };

  const selectedPackage = packages.find(p => p.id === selectedPackageId);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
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
                <Link to="/audits" className="text-sm font-medium text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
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
          <Link to="/audits" className="text-sm text-primary hover:underline flex items-center gap-1">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Audits
          </Link>
          <h2 className="text-2xl font-bold text-gray-900 mt-4">Create New Audit</h2>
          <p className="mt-1 text-sm text-gray-600">
            Set up a new compliance audit for your AI systems.
          </p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Basic Info */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Basic Information</h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                  Audit Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Q1 2024 AI Compliance Audit"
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
                  placeholder="Describe the scope and objectives of this audit..."
                  rows={3}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Package Selection */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Select Package</h3>

            <div className="grid gap-4 md:grid-cols-3">
              {packages.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPackageId(pkg.id)}
                  className={`p-4 rounded-lg border-2 text-left transition-colors ${
                    selectedPackageId === pkg.id
                      ? 'border-primary bg-primary/5'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="font-semibold text-gray-900">{pkg.name}</div>
                  <div className="text-2xl font-bold text-primary mt-2">
                    ${pkg.priceMonthly}<span className="text-sm font-normal text-gray-500">/mo</span>
                  </div>
                  <ul className="mt-3 space-y-1 text-sm text-gray-600">
                    <li>{pkg.maxFrameworks === 999 ? 'Unlimited' : pkg.maxFrameworks} framework{pkg.maxFrameworks !== 1 ? 's' : ''}</li>
                    <li>{pkg.maxAiSystemsPerAudit === 999 ? 'Unlimited' : pkg.maxAiSystemsPerAudit} AI system{pkg.maxAiSystemsPerAudit !== 1 ? 's' : ''}</li>
                    <li>{pkg.maxEvidenceFiles === 999 ? 'Unlimited' : pkg.maxEvidenceFiles} evidence files</li>
                  </ul>
                </button>
              ))}
            </div>
          </div>

          {/* Framework Selection */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Select Frameworks
              {selectedPackage && (
                <span className="text-sm font-normal text-gray-500 ml-2">
                  (max {selectedPackage.maxFrameworks === 999 ? 'unlimited' : selectedPackage.maxFrameworks})
                </span>
              )}
            </h3>

            {frameworks.length === 0 ? (
              <p className="text-gray-500 text-sm">No frameworks available. Please contact your administrator.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {frameworks.map((framework) => (
                  <label
                    key={framework.id}
                    className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                      selectedFrameworkIds.includes(framework.id)
                        ? 'border-primary bg-primary/5'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedFrameworkIds.includes(framework.id)}
                      onChange={() => toggleFramework(framework.id)}
                      className="mt-1 h-4 w-4 text-primary border-gray-300 rounded focus:ring-primary"
                    />
                    <div>
                      <div className="font-medium text-gray-900">{framework.name}</div>
                      <div className="text-sm text-gray-500">{framework.description}</div>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* AI Systems Selection */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Select AI Systems
              {selectedPackage && (
                <span className="text-sm font-normal text-gray-500 ml-2">
                  (max {selectedPackage.maxAiSystemsPerAudit === 999 ? 'unlimited' : selectedPackage.maxAiSystemsPerAudit})
                </span>
              )}
            </h3>

            {aiSystems.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-gray-500 text-sm mb-3">No AI systems registered yet.</p>
                <Link
                  to="/ai-systems/new"
                  className="inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors text-sm"
                >
                  Add AI System
                </Link>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {aiSystems.map((system) => (
                  <label
                    key={system.id}
                    className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                      selectedAiSystemIds.includes(system.id)
                        ? 'border-primary bg-primary/5'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedAiSystemIds.includes(system.id)}
                      onChange={() => toggleAiSystem(system.id)}
                      className="mt-1 h-4 w-4 text-primary border-gray-300 rounded focus:ring-primary"
                    />
                    <div>
                      <div className="font-medium text-gray-900">{system.name}</div>
                      <div className="text-sm text-gray-500 line-clamp-2">{system.description}</div>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Submit */}
          <div className="flex items-center justify-end gap-4">
            <Link
              to="/audits"
              className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Creating...' : 'Create Audit'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default AuditNew;
