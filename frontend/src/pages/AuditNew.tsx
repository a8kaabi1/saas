import { useState, useEffect, useCallback } from 'react';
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
  includesDedicatedAnalyst: boolean;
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

interface SavedFormState {
  currentStep: number;
  name: string;
  description: string;
  selectedPackageId: string;
  selectedFrameworkIds: string[];
  selectedAiSystemIds: string[];
  savedAt: number;
}

const STEPS = [
  { id: 1, name: 'Select Package', description: 'Choose your audit tier' },
  { id: 2, name: 'Audit Details', description: 'Name and frameworks' },
  { id: 3, name: 'AI Systems', description: 'Select systems to audit' },
  { id: 4, name: 'Review', description: 'Confirm and create' },
];

const FORM_STORAGE_KEY = 'auditai_new_audit_form';
const FORM_EXPIRY_HOURS = 24; // Form data expires after 24 hours

export function AuditNew() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [currentStep, setCurrentStep] = useState(1);
  const [packages, setPackages] = useState<Package[]>([]);
  const [frameworks, setFrameworks] = useState<Framework[]>([]);
  const [aiSystems, setAiSystems] = useState<AiSystem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [restoredFromSave, setRestoredFromSave] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [selectedFrameworkIds, setSelectedFrameworkIds] = useState<string[]>([]);
  const [selectedAiSystemIds, setSelectedAiSystemIds] = useState<string[]>([]);

  // Load saved form state on mount
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(FORM_STORAGE_KEY);
      if (saved) {
        const parsed: SavedFormState = JSON.parse(saved);
        // Check if saved data is not expired (24 hours)
        const expiryTime = FORM_EXPIRY_HOURS * 60 * 60 * 1000;
        if (Date.now() - parsed.savedAt < expiryTime) {
          setCurrentStep(parsed.currentStep);
          setName(parsed.name);
          setDescription(parsed.description);
          setSelectedPackageId(parsed.selectedPackageId);
          setSelectedFrameworkIds(parsed.selectedFrameworkIds);
          setSelectedAiSystemIds(parsed.selectedAiSystemIds);
          setRestoredFromSave(true);
        } else {
          // Clear expired data
          sessionStorage.removeItem(FORM_STORAGE_KEY);
        }
      }
    } catch (err) {
      console.error('Failed to restore form state:', err);
      sessionStorage.removeItem(FORM_STORAGE_KEY);
    }
  }, []);

  // Save form state whenever it changes
  const saveFormState = useCallback(() => {
    const formState: SavedFormState = {
      currentStep,
      name,
      description,
      selectedPackageId,
      selectedFrameworkIds,
      selectedAiSystemIds,
      savedAt: Date.now(),
    };
    try {
      sessionStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(formState));
    } catch (err) {
      console.error('Failed to save form state:', err);
    }
  }, [currentStep, name, description, selectedPackageId, selectedFrameworkIds, selectedAiSystemIds]);

  // Auto-save form state when values change
  useEffect(() => {
    // Don't save if still loading or if nothing has been entered yet
    if (loading) return;
    if (!name && !selectedPackageId && selectedFrameworkIds.length === 0 && selectedAiSystemIds.length === 0) return;

    saveFormState();
  }, [saveFormState, loading, name, selectedPackageId, selectedFrameworkIds, selectedAiSystemIds]);

  // Clear saved form state
  const clearSavedFormState = useCallback(() => {
    sessionStorage.removeItem(FORM_STORAGE_KEY);
  }, []);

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
      } catch (err) {
        console.error('Failed to fetch data:', err);
        setError('Failed to load form data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [token]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');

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
      // Clear saved form state on successful submission
      clearSavedFormState();
      navigate(`/audits/${data.audit.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create audit');
    } finally {
      setSubmitting(false);
    }
  };

  const dismissRestoredBanner = () => {
    setRestoredFromSave(false);
  };

  const startFresh = () => {
    clearSavedFormState();
    setCurrentStep(1);
    setName('');
    setDescription('');
    setSelectedPackageId('');
    setSelectedFrameworkIds([]);
    setSelectedAiSystemIds([]);
    setRestoredFromSave(false);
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

  const canProceedToStep2 = !!selectedPackageId;
  const canProceedToStep3 = canProceedToStep2 && name.trim().length > 0;
  const canProceedToStep4 = canProceedToStep3;
  const canSubmit = canProceedToStep4 && !submitting;

  const nextStep = () => {
    if (currentStep < 4) {
      setCurrentStep(currentStep + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const goToStep = (step: number) => {
    // Only allow going back or to accessible steps
    if (step < currentStep) {
      setCurrentStep(step);
    }
  };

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
        {/* Restored form banner */}
        {restoredFromSave && (
          <div className="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start justify-between">
            <div className="flex items-start gap-3">
              <svg className="w-5 h-5 text-blue-500 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="text-sm font-medium text-blue-800">Form progress restored</p>
                <p className="text-sm text-blue-600 mt-1">
                  Your previous progress has been restored. You can continue where you left off or start fresh.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 ml-4">
              <button
                onClick={startFresh}
                className="text-sm text-blue-600 hover:text-blue-800 font-medium"
              >
                Start Fresh
              </button>
              <button
                onClick={dismissRestoredBanner}
                className="text-blue-400 hover:text-blue-600"
                aria-label="Dismiss"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        <div className="mb-8">
          <Link to="/audits" className="text-sm text-primary hover:underline flex items-center gap-1">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Audits
          </Link>
          <h2 className="text-2xl font-bold text-gray-900 mt-4">Create New Audit</h2>
        </div>

        {/* Step Indicator */}
        <div className="mb-8">
          <nav aria-label="Progress">
            <ol className="flex items-center">
              {STEPS.map((step, stepIdx) => (
                <li key={step.id} className={`${stepIdx !== STEPS.length - 1 ? 'flex-1' : ''} relative`}>
                  <div className="flex items-center">
                    <button
                      onClick={() => goToStep(step.id)}
                      disabled={step.id > currentStep}
                      className={`relative flex h-10 w-10 items-center justify-center rounded-full ${
                        step.id < currentStep
                          ? 'bg-primary text-white cursor-pointer hover:bg-primary-hover'
                          : step.id === currentStep
                          ? 'bg-primary text-white'
                          : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      {step.id < currentStep ? (
                        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      ) : (
                        step.id
                      )}
                    </button>
                    {stepIdx !== STEPS.length - 1 && (
                      <div className={`hidden md:block flex-1 h-0.5 mx-4 ${step.id < currentStep ? 'bg-primary' : 'bg-gray-200'}`} />
                    )}
                  </div>
                  <div className="hidden md:block absolute -bottom-6 left-0 w-full text-center">
                    <span className={`text-xs font-medium ${step.id <= currentStep ? 'text-primary' : 'text-gray-500'}`}>
                      {step.name}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </nav>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Step 1: Package Selection */}
        {currentStep === 1 && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Select Your Audit Package</h3>
            <p className="text-sm text-gray-600 mb-6">Choose the package that best fits your audit requirements.</p>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {packages.map((pkg) => {
                const isSelected = selectedPackageId === pkg.id;

                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedPackageId(pkg.id)}
                    className={`p-5 rounded-xl border-2 text-left transition-all ${
                      isSelected
                        ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                        : 'border-gray-200 hover:border-gray-300 hover:shadow-md'
                    }`}
                  >
                    {pkg.slug === 'professional' && (
                      <span className="inline-block text-xs font-semibold bg-primary text-white px-2 py-0.5 rounded mb-2">
                        Popular
                      </span>
                    )}
                    <div className="font-semibold text-gray-900 text-lg">{pkg.name}</div>
                    <div className="text-3xl font-bold text-primary mt-2">
                      ${pkg.priceMonthly}
                      <span className="text-sm font-normal text-gray-500">/mo</span>
                    </div>

                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex items-center text-gray-700">
                        <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {pkg.maxFrameworks === 999 ? 'Unlimited' : pkg.maxFrameworks} framework{pkg.maxFrameworks !== 1 ? 's' : ''}
                      </div>
                      <div className="flex items-center text-gray-700">
                        <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {pkg.maxAiSystemsPerAudit === 999 ? 'Unlimited' : pkg.maxAiSystemsPerAudit} AI system{pkg.maxAiSystemsPerAudit !== 1 ? 's' : ''}
                      </div>
                      <div className="flex items-center text-gray-700">
                        <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {pkg.maxEvidenceFiles === 999 ? 'Unlimited' : pkg.maxEvidenceFiles} evidence files
                      </div>
                      {pkg.includesRemediation && (
                        <div className="flex items-center text-gray-700">
                          <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Remediation guidance
                        </div>
                      )}
                      {pkg.includesDedicatedAnalyst && (
                        <div className="flex items-center text-gray-700">
                          <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Dedicated analyst
                        </div>
                      )}
                    </div>

                    {isSelected && (
                      <div className="mt-4 flex items-center text-primary text-sm font-medium">
                        <svg className="w-5 h-5 mr-1" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                        Selected
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-8 flex justify-end">
              <button
                onClick={nextStep}
                disabled={!canProceedToStep2}
                className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                Continue to Audit Details
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Audit Details + Frameworks */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Audit Details</h3>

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

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Select Frameworks
              </h3>
              <p className="text-sm text-gray-600 mb-4">
                Your <span className="font-medium">{selectedPackage?.name}</span> package allows up to{' '}
                {selectedPackage?.maxFrameworks === 999 ? 'unlimited' : selectedPackage?.maxFrameworks} framework
                {selectedPackage?.maxFrameworks !== 1 ? 's' : ''}.
              </p>

              {frameworks.length === 0 ? (
                <p className="text-gray-500 text-sm">No frameworks available.</p>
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

            <div className="flex justify-between">
              <button
                onClick={prevStep}
                className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
              <button
                onClick={nextStep}
                disabled={!canProceedToStep3}
                className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                Continue to AI Systems
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Step 3: AI Systems Selection */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Select AI Systems to Audit
              </h3>
              <p className="text-sm text-gray-600 mb-4">
                Your <span className="font-medium">{selectedPackage?.name}</span> package allows up to{' '}
                {selectedPackage?.maxAiSystemsPerAudit === 999 ? 'unlimited' : selectedPackage?.maxAiSystemsPerAudit} AI system
                {selectedPackage?.maxAiSystemsPerAudit !== 1 ? 's' : ''} per audit.
              </p>

              {aiSystems.length === 0 ? (
                <div className="text-center py-8">
                  <svg className="w-12 h-12 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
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

            <div className="flex justify-between">
              <button
                onClick={prevStep}
                className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
              <button
                onClick={nextStep}
                disabled={!canProceedToStep4}
                className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                Review & Create
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Review */}
        {currentStep === 4 && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-6">Review Your Audit</h3>

              <div className="space-y-6">
                {/* Package */}
                <div>
                  <h4 className="text-sm font-medium text-gray-500 mb-2">Package</h4>
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-semibold text-gray-900">{selectedPackage?.name}</span>
                    <span className="text-primary font-medium">${selectedPackage?.priceMonthly}/mo</span>
                  </div>
                </div>

                {/* Audit Details */}
                <div>
                  <h4 className="text-sm font-medium text-gray-500 mb-2">Audit Details</h4>
                  <p className="text-lg font-semibold text-gray-900">{name}</p>
                  {description && <p className="text-sm text-gray-600 mt-1">{description}</p>}
                </div>

                {/* Frameworks */}
                <div>
                  <h4 className="text-sm font-medium text-gray-500 mb-2">
                    Frameworks ({selectedFrameworkIds.length})
                  </h4>
                  {selectedFrameworkIds.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedFrameworkIds.map((id) => {
                        const framework = frameworks.find((f) => f.id === id);
                        return framework ? (
                          <span
                            key={id}
                            className="inline-flex items-center px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm"
                          >
                            {framework.name}
                          </span>
                        ) : null;
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">No frameworks selected</p>
                  )}
                </div>

                {/* AI Systems */}
                <div>
                  <h4 className="text-sm font-medium text-gray-500 mb-2">
                    AI Systems ({selectedAiSystemIds.length})
                  </h4>
                  {selectedAiSystemIds.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedAiSystemIds.map((id) => {
                        const system = aiSystems.find((s) => s.id === id);
                        return system ? (
                          <span
                            key={id}
                            className="inline-flex items-center px-3 py-1 bg-purple-100 text-purple-800 rounded-full text-sm"
                          >
                            {system.name}
                          </span>
                        ) : null;
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">No AI systems selected</p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-between">
              <button
                onClick={prevStep}
                className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
              <button
                onClick={handleSubmit}
                disabled={!canSubmit}
                className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {submitting ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    Creating...
                  </>
                ) : (
                  <>
                    Create Audit
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AuditNew;
