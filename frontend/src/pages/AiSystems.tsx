import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UnsavedChangesWarning } from '../components/UnsavedChangesWarning';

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

interface ImportResult {
  message: string;
  results: {
    total: number;
    created: number;
    updated: number;
    skipped: number;
    errors: { row: number; name: string; error: string }[];
    duplicates: { row: number; name: string; action: string }[];
  };
}

interface Vendor {
  id: string;
  name: string;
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

// Valid filter values for URL parameter validation
const VALID_RISK_TIERS = ['all', 'low', 'medium', 'high', 'critical'];
const VALID_DEPLOYMENT_STAGES = ['all', 'research', 'development', 'pilot', 'production', 'deprecated'];

// Validation constants
const VALIDATION = {
  name: { min: 2, max: 100 },
  description: { max: 1000 },
};

export function AiSystems() {
  const { user, token, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canModify = canModifyAiSystems(user?.role);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [aiSystems, setAiSystems] = useState<AiSystem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Toast notification system - supports multiple stacked notifications
  interface Toast {
    id: number;
    message: string;
    type: 'success' | 'error';
    createdAt: number;
  }
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = useRef(0);

  // Helper function to add a toast notification
  const addToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = ++toastIdRef.current;
    setToasts(prev => [...prev, { id, message, type, createdAt: Date.now() }]);
  }, []);

  // Helper function to remove a toast
  const removeToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Backward compatibility - keep setSuccess for existing code
  const setSuccess = useCallback((message: string) => {
    if (message) {
      addToast(message, 'success');
    }
  }, [addToast]);

  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<AiSystem | null>(null);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Auto-dismiss toasts after 5 seconds (oldest first)
  useEffect(() => {
    if (toasts.length > 0) {
      const timers = toasts.map(toast => {
        const elapsed = Date.now() - toast.createdAt;
        const remaining = Math.max(5000 - elapsed, 0);
        return setTimeout(() => removeToast(toast.id), remaining);
      });
      return () => timers.forEach(timer => clearTimeout(timer));
    }
  }, [toasts, removeToast]);

  // Initialize filters from URL parameters
  const getInitialSearch = useCallback(() => {
    return searchParams.get('search') || '';
  }, [searchParams]);

  const getInitialRiskTier = useCallback(() => {
    const urlRiskTier = searchParams.get('riskTier');
    return urlRiskTier && VALID_RISK_TIERS.includes(urlRiskTier) ? urlRiskTier : 'all';
  }, [searchParams]);

  const getInitialDeploymentStage = useCallback(() => {
    const urlStage = searchParams.get('stage');
    return urlStage && VALID_DEPLOYMENT_STAGES.includes(urlStage) ? urlStage : 'all';
  }, [searchParams]);

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState(getInitialSearch);
  const [riskTierFilter, setRiskTierFilter] = useState(getInitialRiskTier);
  const [deploymentStageFilter, setDeploymentStageFilter] = useState(getInitialDeploymentStage);

  // Sync URL params with filter state on mount and when URL changes
  useEffect(() => {
    const urlSearch = searchParams.get('search') || '';
    const urlRiskTier = searchParams.get('riskTier');
    const urlStage = searchParams.get('stage');

    if (urlSearch !== searchQuery) {
      setSearchQuery(urlSearch);
    }
    if (urlRiskTier && VALID_RISK_TIERS.includes(urlRiskTier) && urlRiskTier !== riskTierFilter) {
      setRiskTierFilter(urlRiskTier);
    }
    if (urlStage && VALID_DEPLOYMENT_STAGES.includes(urlStage) && urlStage !== deploymentStageFilter) {
      setDeploymentStageFilter(urlStage);
    }
  }, [searchParams]);

  // Update URL when filters change
  const updateFiltersInUrl = useCallback((search: string, riskTier: string, stage: string, page: number = 1) => {
    const newParams = new URLSearchParams();
    if (search) {
      newParams.set('search', search);
    }
    if (riskTier !== 'all') {
      newParams.set('riskTier', riskTier);
    }
    if (stage !== 'all') {
      newParams.set('stage', stage);
    }
    if (page > 1) {
      newParams.set('page', page.toString());
    }
    setSearchParams(newParams, { replace: true });
  }, [setSearchParams]);

  // Handler for search query change
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1); // Reset to page 1 on search
    updateFiltersInUrl(value, riskTierFilter, deploymentStageFilter, 1);
  };

  // Handler for risk tier filter change
  const handleRiskTierChange = (value: string) => {
    setRiskTierFilter(value);
    setCurrentPage(1); // Reset to page 1 on filter change
    updateFiltersInUrl(searchQuery, value, deploymentStageFilter, 1);
  };

  // Handler for deployment stage filter change
  const handleDeploymentStageChange = (value: string) => {
    setDeploymentStageFilter(value);
    setCurrentPage(1); // Reset to page 1 on filter change
    updateFiltersInUrl(searchQuery, riskTierFilter, value, 1);
  };

  // Handler for clearing all filters
  const handleClearFilters = () => {
    setSearchQuery('');
    setRiskTierFilter('all');
    setDeploymentStageFilter('all');
    setCurrentPage(1);
    setSearchParams({}, { replace: true });
  };

  // Handler for page change
  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    updateFiltersInUrl(searchQuery, riskTierFilter, deploymentStageFilter, page);
    // Scroll to top of table
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Sort state
  type SortField = 'name' | 'deploymentStage' | 'riskTier' | 'createdAt';
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Pagination state
  const ITEMS_PER_PAGE = 10;
  const getInitialPage = useCallback(() => {
    const pageParam = searchParams.get('page');
    const page = pageParam ? parseInt(pageParam, 10) : 1;
    return isNaN(page) || page < 1 ? 1 : page;
  }, [searchParams]);
  const [currentPage, setCurrentPage] = useState(getInitialPage);

  // Create modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const initialFormState = {
    name: '',
    description: '',
    deploymentStage: 'research',
    environment: 'cloud',
    riskTier: 'medium',
    isThirdParty: false,
    vendorId: '',
  };
  const [createForm, setCreateForm] = useState(initialFormState);
  const [creating, setCreating] = useState(false);
  const [formErrors, setFormErrors] = useState<{ name?: string; description?: string }>({});

  // Track if form has unsaved changes (is dirty)
  const hasUnsavedChanges = useMemo(() => {
    if (!showCreateModal) return false;
    return (
      createForm.name !== initialFormState.name ||
      createForm.description !== initialFormState.description ||
      createForm.deploymentStage !== initialFormState.deploymentStage ||
      createForm.environment !== initialFormState.environment ||
      createForm.riskTier !== initialFormState.riskTier ||
      createForm.isThirdParty !== initialFormState.isThirdParty ||
      createForm.vendorId !== initialFormState.vendorId
    );
  }, [showCreateModal, createForm]);

  // Import modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update' | 'error'>('skip');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  // Filter and sort AI systems
  const filteredAndSortedSystems = aiSystems
    .filter((system) => {
      // Apply risk tier filter
      if (riskTierFilter !== 'all' && system.riskTier !== riskTierFilter) {
        return false;
      }
      // Apply deployment stage filter
      if (deploymentStageFilter !== 'all' && system.deploymentStage !== deploymentStageFilter) {
        return false;
      }
      // Apply search query filter
      if (!searchQuery.trim()) return true;
      const query = searchQuery.toLowerCase();
      return (
        system.name.toLowerCase().includes(query) ||
        system.description?.toLowerCase().includes(query) ||
        system.systemOwner?.toLowerCase().includes(query) ||
        system.businessUnit?.toLowerCase().includes(query) ||
        system.riskTier.toLowerCase().includes(query) ||
        system.deploymentStage.toLowerCase().includes(query) ||
        system.lifecycleStatus.toLowerCase().includes(query)
      );
    })
    .sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'deploymentStage':
          comparison = a.deploymentStage.localeCompare(b.deploymentStage);
          break;
        case 'riskTier':
          const tierOrder = { low: 1, medium: 2, high: 3, critical: 4 };
          comparison = (tierOrder[a.riskTier as keyof typeof tierOrder] || 0) -
                       (tierOrder[b.riskTier as keyof typeof tierOrder] || 0);
          break;
        case 'createdAt':
          comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

  // Pagination calculations
  const totalItems = filteredAndSortedSystems.length;
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const filteredAiSystems = filteredAndSortedSystems.slice(startIndex, endIndex);

  // Ensure current page is valid when filtered results change
  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(totalPages);
      updateFiltersInUrl(searchQuery, riskTierFilter, deploymentStageFilter, totalPages);
    }
  }, [totalPages, currentPage, searchQuery, riskTierFilter, deploymentStageFilter, updateFiltersInUrl]);

  // Handle column header click for sorting
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Auto-open create modal when navigating to /ai-systems/new
  useEffect(() => {
    if (location.pathname === '/ai-systems/new' && canModify) {
      setShowCreateModal(true);
    }
  }, [location.pathname, canModify]);

  // State for unsaved changes confirmation dialog
  const [showUnsavedChangesDialog, setShowUnsavedChangesDialog] = useState(false);

  // Close modal handler that also navigates away from /new
  const handleCloseCreateModal = () => {
    // Check if there are unsaved changes
    if (hasUnsavedChanges) {
      setShowUnsavedChangesDialog(true);
      return;
    }
    closeModalAndReset();
  };

  // Actually close the modal and reset form
  const closeModalAndReset = () => {
    setShowCreateModal(false);
    setShowUnsavedChangesDialog(false);
    setCreateForm(initialFormState);
    setFormErrors({});
    if (location.pathname === '/ai-systems/new') {
      navigate('/ai-systems');
    }
  };

  // Validate form fields
  const validateForm = (): boolean => {
    const errors: { name?: string; description?: string } = {};

    // Name validation
    if (createForm.name.trim().length < VALIDATION.name.min) {
      errors.name = `Name must be at least ${VALIDATION.name.min} characters`;
    } else if (createForm.name.length > VALIDATION.name.max) {
      errors.name = `Name cannot exceed ${VALIDATION.name.max} characters`;
    }

    // Description validation (optional but has max length)
    if (createForm.description && createForm.description.length > VALIDATION.description.max) {
      errors.description = `Description cannot exceed ${VALIDATION.description.max} characters`;
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle create AI system
  const handleCreateAiSystem = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate form before submission
    if (!validateForm()) {
      return;
    }

    setCreating(true);
    setError('');

    try {
      const response = await fetch('http://localhost:3001/api/ai-systems', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(createForm),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to create AI system');
      }

      setSuccess('AI system created successfully!');
      handleCloseCreateModal();
      fetchAiSystems();
    } catch (err: any) {
      setError(err.message || 'Failed to create AI system');
    } finally {
      setCreating(false);
    }
  };

  useEffect(() => {
    fetchAiSystems();
    fetchVendors();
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

  const fetchVendors = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/vendors', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        return; // Silently fail - vendors are optional
      }

      const data = await response.json();
      setVendors(data.vendors || []);
    } catch {
      // Silently fail - vendors are optional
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

  // Toggle selection of a single item
  const toggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Toggle selection of all visible items
  const toggleSelectAll = () => {
    if (selectedIds.size === filteredAiSystems.length && filteredAiSystems.length > 0) {
      // Deselect all
      setSelectedIds(new Set());
    } else {
      // Select all visible items
      setSelectedIds(new Set(filteredAiSystems.map(s => s.id)));
    }
  };

  // Handle bulk delete
  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;

    setBulkDeleting(true);
    setError('');

    try {
      const response = await fetch('http://localhost:3001/api/ai-systems/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to delete AI systems');
      }

      setSuccess(`Successfully deleted ${data.deleted} AI system(s)`);
      setShowBulkDeleteConfirm(false);
      setSelectedIds(new Set());
      fetchAiSystems();
    } catch (err: any) {
      setError(err.message || 'Failed to delete AI systems');
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleImport = async (file: File) => {
    setImporting(true);
    setError('');
    setSuccess('');
    setImportResult(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(`http://localhost:3001/api/ai-systems/import?duplicateMode=${duplicateMode}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to import AI systems');
      }

      setImportResult(data);
      setSuccess(data.message);

      // Refresh the list
      await fetchAiSystems();
    } catch (err: any) {
      setError(err.message || 'Failed to import AI systems');
    } finally {
      setImporting(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImport(file);
    }
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleExport = async () => {
    try {
      // Build query params for filtered export
      const params = new URLSearchParams();
      if (searchQuery) {
        params.set('search', searchQuery);
      }
      if (riskTierFilter !== 'all') {
        params.set('riskTier', riskTierFilter);
      }
      if (deploymentStageFilter !== 'all') {
        params.set('stage', deploymentStageFilter);
      }

      const queryString = params.toString();
      const url = `http://localhost:3001/api/ai-systems/export${queryString ? `?${queryString}` : ''}`;

      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to export AI systems');
      }

      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = 'ai-systems-export.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);

      // Show success notification if filters are applied
      if (searchQuery || riskTierFilter !== 'all' || deploymentStageFilter !== 'all') {
        addToast(`Exported ${filteredAndSortedSystems.length} filtered AI systems`, 'success');
      } else {
        addToast(`Exported ${aiSystems.length} AI systems`, 'success');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to export AI systems');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Unsaved Changes Warning - for browser/tab close */}
      <UnsavedChangesWarning
        hasUnsavedChanges={hasUnsavedChanges}
        message="You have unsaved changes in the AI System form. Are you sure you want to leave?"
        onConfirmLeave={() => {
          closeModalAndReset();
        }}
      />

      {/* Unsaved Changes Dialog - for modal close */}
      {showUnsavedChangesDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60]">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <svg className="w-6 h-6 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Unsaved Changes</h3>
                <p className="text-gray-600 text-sm">
                  You have unsaved changes in the AI System form. Are you sure you want to leave?
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setShowUnsavedChangesDialog(false)}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-300"
              >
                Stay on Page
              </button>
              <button
                onClick={closeModalAndReset}
                className="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors focus:outline-none focus:ring-2 focus:ring-amber-300"
              >
                Leave Without Saving
              </button>
            </div>
          </div>
        </div>
      )}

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

      {/* Bulk Delete Confirmation Modal */}
      {showBulkDeleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Delete {selectedIds.size} AI System(s)</h3>
            <p className="text-gray-600 mb-4">
              Are you sure you want to delete <span className="font-medium">{selectedIds.size}</span> selected AI system(s)?
              This will remove them from all associated audits. This action cannot be undone.
            </p>
            <div className="mb-4 max-h-32 overflow-y-auto bg-gray-50 rounded p-2">
              <ul className="text-sm text-gray-600 space-y-1">
                {filteredAiSystems
                  .filter(s => selectedIds.has(s.id))
                  .map(s => (
                    <li key={s.id} className="flex items-center gap-2">
                      <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                      {s.name}
                    </li>
                  ))}
              </ul>
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowBulkDeleteConfirm(false)}
                disabled={bulkDeleting}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleBulkDelete}
                disabled={bulkDeleting}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {bulkDeleting ? 'Deleting...' : `Delete ${selectedIds.size} System(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create AI System Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full mx-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Add New AI System</h3>
              <button onClick={handleCloseCreateModal} className="text-gray-400 hover:text-gray-600">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateAiSystem} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                <input
                  type="text"
                  required
                  minLength={VALIDATION.name.min}
                  maxLength={VALIDATION.name.max}
                  value={createForm.name}
                  onChange={(e) => {
                    setCreateForm({ ...createForm, name: e.target.value });
                    if (formErrors.name) setFormErrors({ ...formErrors, name: undefined });
                  }}
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-primary focus:border-primary ${
                    formErrors.name ? 'border-red-500' : 'border-gray-300'
                  }`}
                  placeholder="Enter AI system name"
                />
                {formErrors.name && (
                  <p className="mt-1 text-sm text-red-600">{formErrors.name}</p>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  {createForm.name.length}/{VALIDATION.name.max} characters (min {VALIDATION.name.min})
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={createForm.description}
                  maxLength={VALIDATION.description.max}
                  onChange={(e) => {
                    setCreateForm({ ...createForm, description: e.target.value });
                    if (formErrors.description) setFormErrors({ ...formErrors, description: undefined });
                  }}
                  rows={3}
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-primary focus:border-primary ${
                    formErrors.description ? 'border-red-500' : 'border-gray-300'
                  }`}
                  placeholder="Describe this AI system..."
                />
                {formErrors.description && (
                  <p className="mt-1 text-sm text-red-600">{formErrors.description}</p>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  {createForm.description.length}/{VALIDATION.description.max} characters
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Deployment Stage</label>
                  <select
                    value={createForm.deploymentStage}
                    onChange={(e) => setCreateForm({ ...createForm, deploymentStage: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                  >
                    <option value="research">Research</option>
                    <option value="development">Development</option>
                    <option value="pilot">Pilot</option>
                    <option value="production">Production</option>
                    <option value="deprecated">Deprecated</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Environment</label>
                  <select
                    value={createForm.environment}
                    onChange={(e) => setCreateForm({ ...createForm, environment: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                  >
                    <option value="cloud">Cloud</option>
                    <option value="on_premise">On Premise</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Risk Tier</label>
                <select
                  value={createForm.riskTier}
                  onChange={(e) => setCreateForm({ ...createForm, riskTier: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createForm.isThirdParty}
                    onChange={(e) => setCreateForm({ ...createForm, isThirdParty: e.target.checked, vendorId: '' })}
                    className="rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <span className="text-sm font-medium text-gray-700">Third-party AI system</span>
                </label>
              </div>

              {createForm.isThirdParty && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Vendor</label>
                  <select
                    value={createForm.vendorId}
                    onChange={(e) => setCreateForm({ ...createForm, vendorId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary"
                  >
                    <option value="">Select a vendor (optional)</option>
                    {vendors.map((vendor) => (
                      <option key={vendor.id} value={vendor.id}>
                        {vendor.name}
                      </option>
                    ))}
                  </select>
                  {vendors.length === 0 && (
                    <p className="mt-1 text-xs text-gray-500">
                      No vendors available. <Link to="/vendors" className="text-primary hover:underline">Add a vendor</Link> first.
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={handleCloseCreateModal}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create AI System'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full mx-4 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Import AI Systems</h3>

            {/* Duplicate Handling Options */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                When duplicates are found (same name):
              </label>
              <div className="space-y-2">
                <label className="flex items-center">
                  <input
                    type="radio"
                    name="duplicateMode"
                    value="skip"
                    checked={duplicateMode === 'skip'}
                    onChange={() => setDuplicateMode('skip')}
                    className="h-4 w-4 text-primary border-gray-300 focus:ring-primary"
                  />
                  <span className="ml-2 text-sm text-gray-700">
                    Skip duplicates (keep existing, only add new)
                  </span>
                </label>
                <label className="flex items-center">
                  <input
                    type="radio"
                    name="duplicateMode"
                    value="update"
                    checked={duplicateMode === 'update'}
                    onChange={() => setDuplicateMode('update')}
                    className="h-4 w-4 text-primary border-gray-300 focus:ring-primary"
                  />
                  <span className="ml-2 text-sm text-gray-700">
                    Update duplicates (overwrite existing with CSV data)
                  </span>
                </label>
                <label className="flex items-center">
                  <input
                    type="radio"
                    name="duplicateMode"
                    value="error"
                    checked={duplicateMode === 'error'}
                    onChange={() => setDuplicateMode('error')}
                    className="h-4 w-4 text-primary border-gray-300 focus:ring-primary"
                  />
                  <span className="ml-2 text-sm text-gray-700">
                    Abort on duplicates (don't import anything if duplicates found)
                  </span>
                </label>
              </div>
            </div>

            {/* File Upload Area */}
            <div className="mb-4">
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-primary transition-colors">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  onChange={handleFileSelect}
                  className="hidden"
                  id="csv-upload"
                  disabled={importing}
                />
                <label htmlFor="csv-upload" className="cursor-pointer">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  <p className="mt-2 text-sm text-gray-600">
                    {importing ? 'Importing...' : 'Click to upload CSV file'}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    CSV with columns: name, description, systemOwner, businessUnit, etc.
                  </p>
                </label>
              </div>
            </div>

            {/* Import Results */}
            {importResult && (
              <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                <h4 className="font-medium text-gray-900 mb-2">Import Results</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>Total records: <span className="font-medium">{importResult.results.total}</span></div>
                  <div className="text-green-600">Created: <span className="font-medium">{importResult.results.created}</span></div>
                  {importResult.results.updated > 0 && (
                    <div className="text-blue-600">Updated: <span className="font-medium">{importResult.results.updated}</span></div>
                  )}
                  {importResult.results.skipped > 0 && (
                    <div className="text-yellow-600">Skipped: <span className="font-medium">{importResult.results.skipped}</span></div>
                  )}
                  {importResult.results.errors.length > 0 && (
                    <div className="text-red-600">Errors: <span className="font-medium">{importResult.results.errors.length}</span></div>
                  )}
                </div>

                {/* Show duplicates */}
                {importResult.results.duplicates.length > 0 && (
                  <div className="mt-3">
                    <h5 className="text-sm font-medium text-gray-700 mb-1">Duplicates handled:</h5>
                    <ul className="text-xs text-gray-600 max-h-20 overflow-y-auto">
                      {importResult.results.duplicates.slice(0, 5).map((dup, idx) => (
                        <li key={idx}>Row {dup.row}: {dup.name} ({dup.action})</li>
                      ))}
                      {importResult.results.duplicates.length > 5 && (
                        <li className="italic">...and {importResult.results.duplicates.length - 5} more</li>
                      )}
                    </ul>
                  </div>
                )}

                {/* Show errors */}
                {importResult.results.errors.length > 0 && (
                  <div className="mt-3">
                    <h5 className="text-sm font-medium text-red-700 mb-1">Errors:</h5>
                    <ul className="text-xs text-red-600 max-h-20 overflow-y-auto">
                      {importResult.results.errors.slice(0, 5).map((err, idx) => (
                        <li key={idx}>Row {err.row} ({err.name}): {err.error}</li>
                      ))}
                      {importResult.results.errors.length > 5 && (
                        <li className="italic">...and {importResult.results.errors.length - 5} more</li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowImportModal(false);
                  setImportResult(null);
                }}
                disabled={importing}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden file input for export template download */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        onChange={handleFileSelect}
        className="hidden"
      />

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
            <div className="flex items-center gap-3">
              {/* Bulk Delete Button - shown when items selected */}
              {selectedIds.size > 0 && (
                <button
                  onClick={() => setShowBulkDeleteConfirm(true)}
                  className="inline-flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                >
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Delete Selected ({selectedIds.size})
                </button>
              )}
              <button
                onClick={handleExport}
                className="inline-flex items-center px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Export CSV
              </button>
              <button
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                Import CSV
              </button>
              <Link
                to="/ai-systems/new"
                className="inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add AI System
              </Link>
            </div>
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

        {/* Toast notification stack - supports multiple stacked notifications */}
        {toasts.length > 0 && (
          <div className="mb-6 space-y-2">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`flex items-center justify-between rounded-lg p-4 ${
                  toast.type === 'success'
                    ? 'bg-green-50 border border-green-200 text-green-700'
                    : 'bg-red-50 border border-red-200 text-red-700'
                }`}
              >
                <span>{toast.message}</span>
                <button
                  onClick={() => removeToast(toast.id)}
                  className={`ml-4 ${
                    toast.type === 'success'
                      ? 'text-green-500 hover:text-green-700'
                      : 'text-red-500 hover:text-red-700'
                  }`}
                >
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Search Bar */}
        <div className="mb-6">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              placeholder="Search AI systems by name, description, owner..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent sm:text-sm"
            />
            {searchQuery && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center"
              >
                <svg className="h-5 w-5 text-gray-400 hover:text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Filter Dropdowns */}
          <div className="flex gap-4 items-center">
            <div className="flex items-center gap-2">
              <label htmlFor="risk-tier-filter" className="text-sm font-medium text-gray-700">Risk Tier:</label>
              <select
                id="risk-tier-filter"
                value={riskTierFilter}
                onChange={(e) => handleRiskTierChange(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary text-sm"
              >
                <option value="all">All</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="stage-filter" className="text-sm font-medium text-gray-700">Stage:</label>
              <select
                id="stage-filter"
                value={deploymentStageFilter}
                onChange={(e) => handleDeploymentStageChange(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary focus:border-primary text-sm"
              >
                <option value="all">All</option>
                <option value="research">Research</option>
                <option value="development">Development</option>
                <option value="pilot">Pilot</option>
                <option value="production">Production</option>
                <option value="deprecated">Deprecated</option>
              </select>
            </div>
            {(searchQuery || riskTierFilter !== 'all' || deploymentStageFilter !== 'all') && (
              <button
                onClick={handleClearFilters}
                className="text-sm text-primary hover:text-primary-hover font-medium"
              >
                Clear All
              </button>
            )}
          </div>

          {(searchQuery || riskTierFilter !== 'all' || deploymentStageFilter !== 'all') && (
            <p className="mt-2 text-sm text-gray-500">
              Showing {startIndex + 1}-{Math.min(endIndex, totalItems)} of {totalItems} filtered systems (total: {aiSystems.length})
            </p>
          )}
          {!(searchQuery || riskTierFilter !== 'all' || deploymentStageFilter !== 'all') && totalItems > ITEMS_PER_PAGE && (
            <p className="mt-2 text-sm text-gray-500">
              Showing {startIndex + 1}-{Math.min(endIndex, totalItems)} of {totalItems} systems
            </p>
          )}
        </div>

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
        ) : filteredAiSystems.length === 0 ? (
          /* No Search Results */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-gray-900">No matching AI systems</h3>
            <p className="mt-2 text-sm text-gray-600">
              No AI systems match your search for "{searchQuery}".
            </p>
            <button
              onClick={() => setSearchQuery('')}
              className="mt-4 text-primary hover:text-primary-hover font-medium"
            >
              Clear search
            </button>
          </div>
        ) : (
          /* AI Systems List */
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 sticky top-0 z-10">
                <tr>
                  {/* Checkbox column for bulk selection */}
                  {canModify && (
                    <th scope="col" className="px-6 py-3 bg-gray-50 w-12">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === filteredAiSystems.length && filteredAiSystems.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                        title={selectedIds.size === filteredAiSystems.length ? 'Deselect all' : 'Select all'}
                      />
                    </th>
                  )}
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-gray-50 cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('name')}
                  >
                    <div className="flex items-center gap-1">
                      System
                      {sortField === 'name' && (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          {sortDirection === 'asc' ? (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                          ) : (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('deploymentStage')}
                  >
                    <div className="flex items-center gap-1">
                      Stage
                      {sortField === 'deploymentStage' && (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          {sortDirection === 'asc' ? (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                          ) : (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('riskTier')}
                  >
                    <div className="flex items-center gap-1">
                      Risk Tier
                      {sortField === 'riskTier' && (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          {sortDirection === 'asc' ? (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                          ) : (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Owner
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('createdAt')}
                  >
                    <div className="flex items-center gap-1">
                      Created
                      {sortField === 'createdAt' && (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          {sortDirection === 'asc' ? (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                          ) : (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th scope="col" className="relative px-6 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredAiSystems.map((system, index) => (
                  <tr key={system.id} className={`hover:bg-gray-100 ${index % 2 === 1 ? 'bg-gray-50' : ''} ${selectedIds.has(system.id) ? 'bg-blue-50' : ''}`}>
                    {/* Row checkbox */}
                    {canModify && (
                      <td className="px-6 py-4 whitespace-nowrap w-12">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(system.id)}
                          onChange={() => toggleSelection(system.id)}
                          className="rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                        />
                      </td>
                    )}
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

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-6 flex items-center justify-between">
            <div className="text-sm text-gray-700">
              Showing <span className="font-medium">{startIndex + 1}</span> to{' '}
              <span className="font-medium">{Math.min(endIndex, totalItems)}</span> of{' '}
              <span className="font-medium">{totalItems}</span> results
            </div>
            <nav className="flex items-center gap-1" aria-label="Pagination">
              {/* Previous Button */}
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className={`relative inline-flex items-center px-3 py-2 text-sm font-medium rounded-md ${
                  currentPage === 1
                    ? 'text-gray-300 cursor-not-allowed'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
                aria-label="Previous page"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                <span className="sr-only">Previous</span>
              </button>

              {/* Page Numbers */}
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                // Show first page, last page, current page, and pages around current
                const showPage =
                  page === 1 ||
                  page === totalPages ||
                  (page >= currentPage - 1 && page <= currentPage + 1);

                // Show ellipsis
                const showEllipsisBefore = page === currentPage - 1 && currentPage > 3;
                const showEllipsisAfter = page === currentPage + 1 && currentPage < totalPages - 2;

                if (!showPage && page !== 2 && page !== totalPages - 1) {
                  return null;
                }

                if (page === 2 && currentPage > 4) {
                  return (
                    <span key={page} className="px-2 text-gray-500">
                      ...
                    </span>
                  );
                }

                if (page === totalPages - 1 && currentPage < totalPages - 3) {
                  return (
                    <span key={page} className="px-2 text-gray-500">
                      ...
                    </span>
                  );
                }

                return (
                  <button
                    key={page}
                    onClick={() => handlePageChange(page)}
                    className={`relative inline-flex items-center px-4 py-2 text-sm font-medium rounded-md ${
                      page === currentPage
                        ? 'bg-primary text-white'
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                    aria-current={page === currentPage ? 'page' : undefined}
                  >
                    {page}
                  </button>
                );
              })}

              {/* Next Button */}
              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className={`relative inline-flex items-center px-3 py-2 text-sm font-medium rounded-md ${
                  currentPage === totalPages
                    ? 'text-gray-300 cursor-not-allowed'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
                aria-label="Next page"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
                <span className="sr-only">Next</span>
              </button>
            </nav>
          </div>
        )}
      </main>
    </div>
  );
}

export default AiSystems;
