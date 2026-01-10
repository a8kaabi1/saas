import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import NotificationBell from '../components/NotificationBell';
import AiUsageWidget from '../components/AiUsageWidget';
import RiskPredictionsWidget from '../components/RiskPredictionsWidget';
import RemediationWidget from '../components/RemediationWidget';
import { API_URL } from '../utils/api';

interface Subscription {
  status: string;
  trialEndsAt: string | null;
  daysRemaining: number | null;
  isExpired: boolean;
  package: {
    name: string;
    slug: string;
  };
}

interface DashboardStats {
  activeAudits: number;
  completedAudits: number;
  totalAudits: number;
  aiSystems: number;
  openRisks: number;
  complianceScore: number;
}

interface RiskOverview {
  total: number;
  bySeverity: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  byCategory: Record<string, number>;
  overdue: number;
  criticalRisksList: Array<{
    id: string;
    title: string;
    riskScore: number;
    status: string;
  }>;
}

interface ComplianceMatrix {
  aiSystems: Array<{ id: string; name: string; riskTier: string | null }>;
  frameworks: Array<{ id: string; name: string; slug: string }>;
  matrix: Record<string, Record<string, { status: string; lastAssessedAt: string | null }>>;
  summary: {
    totalSystems: number;
    totalFrameworks: number;
    totalCells: number;
    statusCounts: {
      compliant: number;
      non_compliant: number;
      in_progress: number;
      not_assessed: number;
    };
  };
}

interface ActionItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  dueDate: string | null;
  isOverdue: boolean;
  assignee: { id: string; name: string } | null;
  risk: { id: string; title: string };
}

interface ActionItemsData {
  total: number;
  overdue: number;
  items: ActionItem[];
}

interface RecentAudit {
  id: string;
  name: string;
  status: string;
  updatedAt: string;
}

export function Dashboard() {
  const { user, logout, token } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [riskOverview, setRiskOverview] = useState<RiskOverview | null>(null);
  const [complianceMatrix, setComplianceMatrix] = useState<ComplianceMatrix | null>(null);
  const [actionItems, setActionItems] = useState<ActionItemsData | null>(null);
  const [recentAudits, setRecentAudits] = useState<RecentAudit[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingRiskOverview, setLoadingRiskOverview] = useState(true);
  const [loadingMatrix, setLoadingMatrix] = useState(true);
  const [loadingActionItems, setLoadingActionItems] = useState(true);
  const [loadingRecentAudits, setLoadingRecentAudits] = useState(true);
  const [, setLoadingSubscription] = useState(true);

  useEffect(() => {
    const fetchSubscription = async () => {
      try {
        const response = await fetch(`${API_URL}/api/subscriptions/current`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          setSubscription(data.subscription);
        }
      } catch (error) {
        console.error('Failed to fetch subscription:', error);
      } finally {
        setLoadingSubscription(false);
      }
    };

    if (token) {
      fetchSubscription();
    }
  }, [token]);

  // Fetch dashboard stats
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await fetch(`${API_URL}/api/dashboard/stats`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          setStats(data.stats);
        }
      } catch (error) {
        console.error('Failed to fetch dashboard stats:', error);
      } finally {
        setLoadingStats(false);
      }
    };

    if (token) {
      fetchStats();
    }
  }, [token]);

  // Fetch risk overview
  useEffect(() => {
    const fetchRiskOverview = async () => {
      try {
        const response = await fetch(`${API_URL}/api/dashboard/risk-overview`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          setRiskOverview(data.riskOverview);
        }
      } catch (error) {
        console.error('Failed to fetch risk overview:', error);
      } finally {
        setLoadingRiskOverview(false);
      }
    };

    if (token) {
      fetchRiskOverview();
    }
  }, [token]);

  // Fetch compliance matrix
  useEffect(() => {
    const fetchComplianceMatrix = async () => {
      try {
        const response = await fetch(`${API_URL}/api/dashboard/compliance-matrix`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          setComplianceMatrix(data.complianceMatrix);
        }
      } catch (error) {
        console.error('Failed to fetch compliance matrix:', error);
      } finally {
        setLoadingMatrix(false);
      }
    };

    if (token) {
      fetchComplianceMatrix();
    }
  }, [token]);

  // Fetch action items
  useEffect(() => {
    const fetchActionItems = async () => {
      try {
        const response = await fetch(`${API_URL}/api/dashboard/action-items`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          setActionItems(data.actionItems);
        }
      } catch (error) {
        console.error('Failed to fetch action items:', error);
      } finally {
        setLoadingActionItems(false);
      }
    };

    if (token) {
      fetchActionItems();
    }
  }, [token]);

  // Fetch recent audits
  useEffect(() => {
    const fetchRecentAudits = async () => {
      try {
        const response = await fetch(`${API_URL}/api/dashboard/recent-activity`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          setRecentAudits(data.recentAudits || []);
        }
      } catch (error) {
        console.error('Failed to fetch recent audits:', error);
      } finally {
        setLoadingRecentAudits(false);
      }
    };

    if (token) {
      fetchRecentAudits();
    }
  }, [token]);

  // Helper function to format date
  const formatDueDate = (dateStr: string | null) => {
    if (!dateStr) return 'No due date';
    const date = new Date(dateStr);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === tomorrow.toDateString()) {
      return 'Tomorrow';
    }
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // Helper function to get cell color based on compliance status
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'compliant':
        return 'bg-green-500';
      case 'non_compliant':
        return 'bg-red-500';
      case 'in_progress':
        return 'bg-yellow-500';
      case 'not_assessed':
      default:
        return 'bg-gray-300';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'compliant':
        return 'Compliant';
      case 'non_compliant':
        return 'Non-Compliant';
      case 'in_progress':
        return 'In Progress';
      case 'not_assessed':
      default:
        return 'Not Assessed';
    }
  };

  // Check if user is admin
  const isAdmin = user?.role === 'org_admin';
  // Check if user is viewer (read-only)
  const isViewer = user?.role === 'viewer';
  // Check if user can create audits
  const canCreateAudits = ['org_admin', 'audit_manager'].includes(user?.role || '');
  // Check if user can create/modify resources (not viewer)
  const canModify = !isViewer;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {/* Mobile menu button */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-2 rounded-lg hover:bg-gray-100"
                aria-label="Toggle menu"
              >
                {mobileMenuOpen ? (
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                )}
              </button>
              <h1 className="text-xl font-bold text-primary">AuditAI</h1>
              <nav className="hidden md:flex items-center gap-6 ml-8">
                <Link to="/dashboard" className="text-sm font-medium text-gray-900">Dashboard</Link>
                <Link to="/audits" className="text-sm font-medium text-gray-600 hover:text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
                <Link to="/remediation" className="text-sm font-medium text-gray-600 hover:text-gray-900">Remediation</Link>
                <Link to="/soc2" className="text-sm font-medium text-gray-600 hover:text-gray-900">SOC 2</Link>
                <Link to="/gdpr" className="text-sm font-medium text-gray-600 hover:text-gray-900">GDPR</Link>
                <Link to="/pcidss" className="text-sm font-medium text-gray-600 hover:text-gray-900">PCI-DSS</Link>
                <Link to="/pentest" className="text-sm font-medium text-gray-600 hover:text-gray-900">Pentest</Link>
                <Link to="/iso27001" className="text-sm font-medium text-gray-600 hover:text-gray-900">ISO 27001</Link>
                <Link to="/vulnerabilities" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vulnerabilities</Link>
                <Link to="/reports" className="text-sm font-medium text-gray-600 hover:text-gray-900">Reports</Link>

                {/* Settings Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setSettingsOpen(!settingsOpen)}
                    className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900"
                  >
                    Settings
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {settingsOpen && (
                    <div className="absolute left-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-50">
                      <div className="py-1">
                        <Link
                          to="/settings/profile"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          Profile
                        </Link>
                        <Link
                          to="/settings/organization"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          Organization
                        </Link>

                        <Link
                          to="/settings/ai-usage"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          AI Usage
                        </Link>

                        {/* Admin-only settings */}
                        {isAdmin && (
                          <>
                            <div className="border-t border-gray-100 my-1"></div>
                            <Link
                              to="/settings/billing"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              Billing
                            </Link>
                            <Link
                              to="/settings/users"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              Users
                            </Link>
                            <Link
                              to="/settings/integrations"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              Integrations
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </nav>
            </div>
            <div className="flex items-center gap-4">
              <NotificationBell />
              <span className="text-sm text-gray-600">
                {user?.fullName} ({user?.role.replace('_', ' ')})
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

        {/* Mobile Navigation Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-gray-200 bg-white">
            <nav className="px-4 py-3 space-y-2">
              <Link
                to="/dashboard"
                className="block py-2 text-sm font-medium text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Dashboard
              </Link>
              <Link
                to="/audits"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Audits
              </Link>
              <Link
                to="/ai-systems"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                AI Systems
              </Link>
              <Link
                to="/policies"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Policies
              </Link>
              <Link
                to="/risks"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Risks
              </Link>
              <Link
                to="/vendors"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Vendors
              </Link>
              <Link
                to="/remediation"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Remediation
              </Link>
              <Link
                to="/soc2"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                SOC 2
              </Link>
              <Link
                to="/gdpr"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                GDPR
              </Link>
              <Link
                to="/pcidss"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                PCI-DSS
              </Link>
              <Link
                to="/pentest"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Pentest
              </Link>
              <Link
                to="/iso27001"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                ISO 27001
              </Link>
              <Link
                to="/vulnerabilities"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Vulnerabilities
              </Link>
              <Link
                to="/reports"
                className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(false)}
              >
                Reports
              </Link>
              <div className="border-t border-gray-100 pt-2 mt-2">
                <Link
                  to="/settings/profile"
                  className="block py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Settings
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* Trial Expired Banner */}
      {subscription?.isExpired && (
        <div className="bg-gradient-to-r from-red-600 to-red-700 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span className="text-sm font-medium">
                  Your trial has expired. Upgrade now to continue creating audits and accessing all features.
                </span>
              </div>
              <Link
                to="/settings/billing"
                className="text-sm font-medium bg-white text-red-600 px-4 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
              >
                Upgrade Now
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Trial Status Banner (non-expired) */}
      {subscription?.status === 'trial' && !subscription.isExpired && subscription.daysRemaining !== null && (
        <div className="bg-gradient-to-r from-primary to-blue-700 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="text-sm font-medium">
                  Free Trial: {subscription.daysRemaining} {subscription.daysRemaining === 1 ? 'day' : 'days'} remaining
                </span>
                <span className="mx-2 text-blue-200">•</span>
                <span className="text-sm text-blue-100">
                  {subscription.package.name} Plan
                </span>
              </div>
              <Link
                to="/settings/billing"
                className="text-sm font-medium bg-white text-primary px-4 py-1.5 rounded-lg hover:bg-blue-50 transition-colors"
              >
                Upgrade Now
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900">Dashboard</h2>
          <p className="mt-1 text-sm text-gray-600">
            Welcome back, {user?.fullName}. Here's an overview of your compliance status.
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
          {/* Active Audits */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 rounded-lg">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Active Audits</p>
                {loadingStats ? (
                  <div className="h-8 w-10 bg-gray-200 rounded animate-pulse"></div>
                ) : (
                  <p className="text-2xl font-bold text-gray-900">{stats?.activeAudits ?? 0}</p>
                )}
              </div>
            </div>
          </div>

          {/* Completed Audits */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-lg">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Completed</p>
                {loadingStats ? (
                  <div className="h-8 w-10 bg-gray-200 rounded animate-pulse"></div>
                ) : (
                  <p className="text-2xl font-bold text-gray-900">{stats?.completedAudits ?? 0}</p>
                )}
              </div>
            </div>
          </div>

          {/* Compliance Score */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-teal-100 rounded-lg">
                <svg className="w-6 h-6 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Compliance Score</p>
                {loadingStats ? (
                  <div className="h-8 w-14 bg-gray-200 rounded animate-pulse"></div>
                ) : stats?.complianceScore ? (
                  <p className="text-2xl font-bold text-gray-900">{stats.complianceScore}%</p>
                ) : (
                  <p className="text-2xl font-bold text-gray-400">N/A</p>
                )}
              </div>
            </div>
          </div>

          {/* AI Systems */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-purple-100 rounded-lg">
                <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">AI Systems</p>
                {loadingStats ? (
                  <div className="h-8 w-10 bg-gray-200 rounded animate-pulse"></div>
                ) : (
                  <p className="text-2xl font-bold text-gray-900">{stats?.aiSystems ?? 0}</p>
                )}
              </div>
            </div>
          </div>

          {/* Open Risks */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-amber-100 rounded-lg">
                <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Open Risks</p>
                {loadingStats ? (
                  <div className="h-8 w-10 bg-gray-200 rounded animate-pulse"></div>
                ) : (
                  <p className="text-2xl font-bold text-gray-900">{stats?.openRisks ?? 0}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Risk Overview Widget */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Risk Overview</h3>
            <Link to="/risks" className="text-sm text-primary hover:text-primary/80 font-medium">
              View All Risks →
            </Link>
          </div>

          {loadingRiskOverview ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-20 bg-gray-100 rounded animate-pulse"></div>
              ))}
            </div>
          ) : (
            <>
              {/* Severity Breakdown */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                {/* Critical */}
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-red-800">Critical</span>
                    <span className="text-2xl font-bold text-red-600">
                      {riskOverview?.bySeverity.critical ?? 0}
                    </span>
                  </div>
                  {(riskOverview?.bySeverity.critical ?? 0) > 0 && (
                    <p className="text-xs text-red-600 mt-1">Requires immediate attention</p>
                  )}
                </div>

                {/* High */}
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-orange-800">High</span>
                    <span className="text-2xl font-bold text-orange-600">
                      {riskOverview?.bySeverity.high ?? 0}
                    </span>
                  </div>
                </div>

                {/* Medium */}
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-yellow-800">Medium</span>
                    <span className="text-2xl font-bold text-yellow-600">
                      {riskOverview?.bySeverity.medium ?? 0}
                    </span>
                  </div>
                </div>

                {/* Low */}
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-green-800">Low</span>
                    <span className="text-2xl font-bold text-green-600">
                      {riskOverview?.bySeverity.low ?? 0}
                    </span>
                  </div>
                </div>
              </div>

              {/* Risk Distribution by Category */}
              {riskOverview?.byCategory && Object.keys(riskOverview.byCategory).length > 0 && (
                <div className="mb-6">
                  <h4 className="text-sm font-medium text-gray-700 mb-3">Distribution by Category</h4>
                  <div className="space-y-2">
                    {Object.entries(riskOverview.byCategory)
                      .sort(([, a], [, b]) => b - a) // Sort by count descending
                      .map(([category, count]) => {
                        const total = riskOverview.total || 1;
                        const percentage = Math.round((count / total) * 100);
                        const categoryColors: Record<string, string> = {
                          operational: 'bg-blue-500',
                          security: 'bg-red-500',
                          compliance: 'bg-purple-500',
                          financial: 'bg-green-500',
                          reputational: 'bg-yellow-500',
                          technical: 'bg-indigo-500',
                          legal: 'bg-pink-500',
                          uncategorized: 'bg-gray-400',
                        };
                        const barColor = categoryColors[category] || 'bg-gray-500';
                        const displayCategory = category === 'uncategorized'
                          ? 'Uncategorized'
                          : category.charAt(0).toUpperCase() + category.slice(1);
                        return (
                          <div key={category} className="flex items-center gap-3">
                            <div className="w-28 text-sm text-gray-600 capitalize truncate" title={displayCategory}>
                              {displayCategory}
                            </div>
                            <div className="flex-1 h-5 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${barColor} transition-all duration-300`}
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                            <div className="w-16 text-right text-sm text-gray-700 font-medium">
                              {count} ({percentage}%)
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Critical Risks Highlight */}
              {(riskOverview?.criticalRisksList?.length ?? 0) > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <div className="flex items-center mb-3">
                    <svg className="w-5 h-5 text-red-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <h4 className="text-sm font-semibold text-red-800">Critical Risks Requiring Attention</h4>
                  </div>
                  <ul className="space-y-2">
                    {riskOverview?.criticalRisksList?.map((risk) => (
                      <li key={risk.id} className="flex items-center justify-between text-sm">
                        <Link
                          to={`/risks/${risk.id}`}
                          className="text-red-700 hover:text-red-900 hover:underline truncate max-w-xs"
                        >
                          {risk.title}
                        </Link>
                        <span className="text-xs bg-red-200 text-red-800 px-2 py-1 rounded-full">
                          Score: {risk.riskScore}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Overdue Warning */}
              {(riskOverview?.overdue ?? 0) > 0 && (
                <div className="mt-4 flex items-center text-amber-700 bg-amber-50 rounded-lg p-3">
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="text-sm font-medium">
                    {riskOverview?.overdue} risk{riskOverview?.overdue !== 1 ? 's' : ''} overdue for remediation
                  </span>
                </div>
              )}

              {/* No risks message */}
              {riskOverview?.total === 0 && (
                <div className="text-center py-6 text-gray-500">
                  <svg className="w-12 h-12 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-sm">No open risks. Great job maintaining compliance!</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Compliance Matrix Heatmap */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Compliance Matrix</h3>
            <div className="flex items-center gap-4">
              {/* Legend */}
              <div className="flex items-center gap-3 text-xs">
                <div className="flex items-center gap-1">
                  <div className="w-3 h-3 rounded bg-green-500"></div>
                  <span className="text-gray-600">Compliant</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-3 h-3 rounded bg-yellow-500"></div>
                  <span className="text-gray-600">In Progress</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-3 h-3 rounded bg-red-500"></div>
                  <span className="text-gray-600">Non-Compliant</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-3 h-3 rounded bg-gray-300"></div>
                  <span className="text-gray-600">Not Assessed</span>
                </div>
              </div>
            </div>
          </div>

          {loadingMatrix ? (
            <div className="h-48 bg-gray-100 rounded animate-pulse"></div>
          ) : complianceMatrix && complianceMatrix.aiSystems.length > 0 && complianceMatrix.frameworks.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr>
                    <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider py-2 pr-4 sticky left-0 bg-white">
                      AI System
                    </th>
                    {complianceMatrix.frameworks.map((framework) => (
                      <th
                        key={framework.id}
                        className="text-center text-xs font-medium text-gray-500 uppercase tracking-wider py-2 px-2"
                        title={framework.name}
                      >
                        {framework.name.length > 12 ? framework.name.slice(0, 12) + '...' : framework.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {complianceMatrix.aiSystems.map((aiSystem) => (
                    <tr key={aiSystem.id} className="hover:bg-gray-50">
                      <td className="py-2 pr-4 text-sm font-medium text-gray-900 sticky left-0 bg-white">
                        <Link
                          to={`/ai-systems/${aiSystem.id}`}
                          className="hover:text-primary hover:underline truncate block max-w-[150px]"
                          title={aiSystem.name}
                        >
                          {aiSystem.name}
                        </Link>
                        {aiSystem.riskTier && (
                          <span className="text-xs text-gray-500 capitalize">{aiSystem.riskTier.replace('_', ' ')}</span>
                        )}
                      </td>
                      {complianceMatrix.frameworks.map((framework) => {
                        const cellData = complianceMatrix.matrix[aiSystem.id]?.[framework.id];
                        const status = cellData?.status || 'not_assessed';
                        return (
                          <td key={framework.id} className="py-2 px-2 text-center">
                            <div
                              className={`w-8 h-8 mx-auto rounded cursor-pointer transition-transform hover:scale-110 ${getStatusColor(status)}`}
                              title={`${aiSystem.name} - ${framework.name}: ${getStatusLabel(status)}`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Summary Stats */}
              <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-sm">
                <div className="text-gray-600">
                  {complianceMatrix.summary.totalSystems} AI System{complianceMatrix.summary.totalSystems !== 1 ? 's' : ''} × {complianceMatrix.summary.totalFrameworks} Framework{complianceMatrix.summary.totalFrameworks !== 1 ? 's' : ''}
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-green-600 font-medium">
                    {complianceMatrix.summary.statusCounts.compliant} Compliant
                  </span>
                  <span className="text-yellow-600 font-medium">
                    {complianceMatrix.summary.statusCounts.in_progress} In Progress
                  </span>
                  <span className="text-red-600 font-medium">
                    {complianceMatrix.summary.statusCounts.non_compliant} Non-Compliant
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <svg className="w-12 h-12 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
              </svg>
              <p className="text-sm mb-2">No compliance data to display</p>
              <p className="text-xs text-gray-400">
                {complianceMatrix?.aiSystems.length === 0 && 'Add AI Systems to start tracking compliance'}
                {complianceMatrix?.aiSystems.length !== 0 && complianceMatrix?.frameworks.length === 0 && 'No frameworks configured'}
              </p>
            </div>
          )}
        </div>

        {/* Audit Timeline Widget */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Audit Timeline</h3>
            <Link to="/audits" className="text-sm text-primary hover:text-primary/80 font-medium">
              View All Audits →
            </Link>
          </div>

          {loadingRecentAudits ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 bg-gray-100 rounded animate-pulse"></div>
              ))}
            </div>
          ) : recentAudits.length > 0 ? (
            <div className="relative">
              {/* Timeline line */}
              <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"></div>

              <div className="space-y-4">
                {recentAudits.map((audit) => {
                  const statusColors: Record<string, { bg: string; text: string; dot: string }> = {
                    draft: { bg: 'bg-gray-100', text: 'text-gray-700', dot: 'bg-gray-400' },
                    questionnaire_in_progress: { bg: 'bg-blue-100', text: 'text-blue-700', dot: 'bg-blue-500' },
                    evidence_pending: { bg: 'bg-yellow-100', text: 'text-yellow-700', dot: 'bg-yellow-500' },
                    analysis_in_progress: { bg: 'bg-purple-100', text: 'text-purple-700', dot: 'bg-purple-500' },
                    review_pending: { bg: 'bg-orange-100', text: 'text-orange-700', dot: 'bg-orange-500' },
                    completed: { bg: 'bg-green-100', text: 'text-green-700', dot: 'bg-green-500' },
                    archived: { bg: 'bg-slate-100', text: 'text-slate-700', dot: 'bg-slate-500' },
                  };
                  const colors = statusColors[audit.status] || statusColors.draft;
                  const statusLabel = audit.status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                  const date = new Date(audit.updatedAt);
                  const formattedDate = date.toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  });

                  return (
                    <Link
                      key={audit.id}
                      to={`/audits/${audit.id}`}
                      className="relative flex items-start pl-10 group"
                    >
                      {/* Timeline dot */}
                      <div className={`absolute left-2.5 w-3 h-3 rounded-full ${colors.dot} ring-4 ring-white`}></div>

                      <div className="flex-1 min-w-0 p-3 rounded-lg border border-gray-200 hover:border-primary hover:bg-gray-50 transition-colors">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-medium text-gray-900 truncate group-hover:text-primary">
                            {audit.name}
                          </h4>
                          <span className={`ml-2 px-2 py-0.5 text-xs font-medium rounded-full ${colors.bg} ${colors.text}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">
                          Updated: {formattedDate}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <svg className="w-12 h-12 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <p className="text-sm">No audits yet</p>
              <p className="text-xs text-gray-400 mt-1">Create your first audit to get started</p>
            </div>
          )}
        </div>

        {/* Action Items Widget */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-semibold text-gray-900">Action Items</h3>
              {actionItems && actionItems.overdue > 0 && (
                <span className="bg-red-100 text-red-700 text-xs font-medium px-2 py-1 rounded-full">
                  {actionItems.overdue} overdue
                </span>
              )}
            </div>
            <Link to="/risks" className="text-sm text-primary hover:text-primary/80 font-medium">
              View Risk Register →
            </Link>
          </div>

          {loadingActionItems ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 bg-gray-100 rounded animate-pulse"></div>
              ))}
            </div>
          ) : actionItems && actionItems.items.length > 0 ? (
            <div className="space-y-3">
              {actionItems.items.map((item) => (
                <Link
                  key={item.id}
                  to={`/risks/${item.risk.id}`}
                  className={`block p-4 rounded-lg border transition-colors hover:bg-gray-50 ${
                    item.isOverdue ? 'border-red-200 bg-red-50/50' : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-medium text-gray-900 truncate">{item.title}</h4>
                        {item.status === 'in_progress' && (
                          <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded">In Progress</span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1 truncate">
                        Risk: {item.risk.title}
                      </p>
                      {item.assignee && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          Assigned to: {item.assignee.name}
                        </p>
                      )}
                    </div>
                    <div className={`text-xs font-medium whitespace-nowrap ml-4 ${
                      item.isOverdue ? 'text-red-600' : item.dueDate ? 'text-gray-600' : 'text-gray-400'
                    }`}>
                      {item.isOverdue && (
                        <span className="inline-flex items-center">
                          <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 7a1 1 0 112 0v4a1 1 0 11-2 0V7zm1 8a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                          </svg>
                          Overdue
                        </span>
                      )}
                      {!item.isOverdue && formatDueDate(item.dueDate)}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <svg className="w-12 h-12 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <p className="text-sm">No outstanding action items</p>
              <p className="text-xs text-gray-400 mt-1">Action items from your risk register will appear here</p>
            </div>
          )}
        </div>

        {/* AI Widgets Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* AI Usage Widget */}
          <AiUsageWidget />

          {/* AI Risk Predictions Widget */}
          <RiskPredictionsWidget />

          {/* Smart Remediation Widget */}
          <RemediationWidget />
        </div>

        {/* Quick Actions Row */}
        <div className="grid grid-cols-1 gap-6 mb-8">

          {/* Quick Actions - Only shown to non-viewers */}
          {canModify && (
            <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {canCreateAudits && (
                <Link
                  to="/audits/new"
                  className="flex items-center p-4 border border-gray-200 rounded-lg hover:border-primary hover:bg-primary/5 transition-colors"
                >
                  <div className="p-2 bg-primary/10 rounded-lg mr-4">
                    <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Start New Audit</p>
                    <p className="text-sm text-gray-600">Begin compliance assessment</p>
                  </div>
                </Link>
              )}

              <Link
                to="/ai-systems/new"
                className="flex items-center p-4 border border-gray-200 rounded-lg hover:border-primary hover:bg-primary/5 transition-colors"
              >
                <div className="p-2 bg-primary/10 rounded-lg mr-4">
                  <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <div>
                  <p className="font-medium text-gray-900">Add AI System</p>
                  <p className="text-sm text-gray-600">Register a new AI system</p>
                </div>
              </Link>

              <Link
                to="/risks/new"
                className="flex items-center p-4 border border-gray-200 rounded-lg hover:border-primary hover:bg-primary/5 transition-colors"
              >
                <div className="p-2 bg-primary/10 rounded-lg mr-4">
                  <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div>
                  <p className="font-medium text-gray-900">Report Risk</p>
                  <p className="text-sm text-gray-600">Log a new risk item</p>
                </div>
              </Link>
            </div>
            </div>
          )}
        </div>

        {/* Viewer notice */}
        {isViewer && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-blue-600 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-sm text-blue-800">
                You have read-only access. Contact your administrator if you need to create or modify resources.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default Dashboard;
