import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import {
  Shield,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Clock,
  TrendingUp,
  FileText,
  Plus,
  RefreshCw,
  Search,
  ChevronRight,
  BarChart3,
  AlertCircle,
  Server,
  Lock,
  Database,
  Eye,
  Download
} from 'lucide-react';

interface DashboardMetrics {
  id: string;
  totalControls: number;
  implementedControls: number;
  testedControls: number;
  deficientControls: number;
  openGaps: number;
  criticalGaps: number;
  evidenceCollected30d: number;
  testsCompleted30d: number;
  complianceScore: number;
  controlsByCategory: Record<string, number>;
  gapsByCategory: Record<string, number>;
  testResultsSummary: Record<string, number>;
  lastUpdatedAt: string;
}

interface Control {
  id: string;
  trustServiceCategory: string;
  criteriaCode: string;
  controlId: string;
  title: string;
  description: string;
  status: string;
  lastTestedAt: string | null;
  lastTestResult: string | null;
  nextTestDueAt: string | null;
  riskLevel: string;
  _count: {
    evidenceRecords: number;
    testResults: number;
    gaps: number;
  };
}

interface UpcomingTest {
  id: string;
  criteriaCode: string;
  title: string;
  nextTestDueAt: string;
  lastTestResult: string | null;
}

interface RecentActivity {
  id: string;
  testName: string;
  result: string;
  testedAt: string;
  soc2Control: {
    criteriaCode: string;
    title: string;
  };
}

const CATEGORY_INFO: Record<string, { name: string; icon: any; color: string }> = {
  security: { name: 'Security', icon: Shield, color: 'text-blue-600 bg-blue-100' },
  availability: { name: 'Availability', icon: Server, color: 'text-green-600 bg-green-100' },
  processing_integrity: { name: 'Processing Integrity', icon: Database, color: 'text-purple-600 bg-purple-100' },
  confidentiality: { name: 'Confidentiality', icon: Lock, color: 'text-orange-600 bg-orange-100' },
  privacy: { name: 'Privacy', icon: Eye, color: 'text-pink-600 bg-pink-100' }
};

const STATUS_BADGES: Record<string, { label: string; color: string }> = {
  not_implemented: { label: 'Not Implemented', color: 'bg-gray-100 text-gray-700' },
  partially_implemented: { label: 'Partial', color: 'bg-yellow-100 text-yellow-700' },
  implemented: { label: 'Implemented', color: 'bg-blue-100 text-blue-700' },
  tested: { label: 'Tested', color: 'bg-green-100 text-green-700' },
  deficient: { label: 'Deficient', color: 'bg-red-100 text-red-700' }
};

const TEST_RESULT_COLORS: Record<string, string> = {
  passed: 'text-green-600',
  failed: 'text-red-600',
  exception_noted: 'text-yellow-600',
  not_tested: 'text-gray-400'
};

export function Soc2Dashboard() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [controls, setControls] = useState<Control[]>([]);
  const [upcomingTests, setUpcomingTests] = useState<UpcomingTest[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'controls' | 'gaps' | 'reports'>('dashboard');
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    fetchDashboardData();
    fetchControls();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const response = await api.get('/api/soc2/dashboard', token || '');
      setMetrics(response.data.metrics);
      setUpcomingTests(response.data.upcomingTests || []);
      setRecentActivity(response.data.recentActivity || []);
    } catch (error) {
      console.error('Error fetching SOC 2 dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchControls = async () => {
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== 'all') params.append('category', selectedCategory);
      if (selectedStatus !== 'all') params.append('status', selectedStatus);
      if (searchQuery) params.append('search', searchQuery);

      const response = await api.get(`/api/soc2/controls?${params.toString()}`, token || '');
      setControls(response.data);
    } catch (error) {
      console.error('Error fetching controls:', error);
    }
  };

  const refreshMetrics = async () => {
    setRefreshing(true);
    try {
      await api.post('/api/soc2/dashboard/refresh', {}, token || '');
      await fetchDashboardData();
    } catch (error) {
      console.error('Error refreshing metrics:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const seedControls = async () => {
    setSeeding(true);
    try {
      await api.post('/api/soc2/controls/seed', {}, token || '');
      await fetchControls();
      await fetchDashboardData();
    } catch (error: any) {
      console.error('Error seeding controls:', error);
      if (error.response?.data?.error) {
        alert(error.response.data.error);
      }
    } finally {
      setSeeding(false);
    }
  };

  useEffect(() => {
    fetchControls();
  }, [selectedCategory, selectedStatus, searchQuery]);

  const filteredControls = controls;

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">SOC 2 Type II Compliance</h1>
            <p className="text-muted-foreground">
              Continuous monitoring and control testing for SOC 2 certification
            </p>
          </div>
          <div className="flex items-center gap-3">
            {controls.length === 0 && (
              <button
                onClick={seedControls}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {seeding ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Initialize Controls
              </button>
            )}
            <button
              onClick={refreshMetrics}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => navigate('/soc2/reports')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
            >
              <Download className="h-4 w-4" />
              Export Report
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-border">
          <nav className="flex gap-4">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
              { id: 'controls', label: 'Controls', icon: Shield },
              { id: 'gaps', label: 'Gap Analysis', icon: AlertTriangle },
              { id: 'reports', label: 'Reports', icon: FileText }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Metrics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Controls</p>
                    <p className="text-3xl font-bold text-foreground">{metrics?.totalControls || 0}</p>
                  </div>
                  <div className="p-3 bg-blue-100 rounded-full">
                    <Shield className="h-6 w-6 text-blue-600" />
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 text-sm">
                  <span className="text-green-600">{metrics?.implementedControls || 0} implemented</span>
                  <span className="text-muted-foreground">•</span>
                  <span className="text-blue-600">{metrics?.testedControls || 0} tested</span>
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Compliance Score</p>
                    <p className="text-3xl font-bold text-foreground">
                      {metrics?.complianceScore?.toFixed(1) || 0}%
                    </p>
                  </div>
                  <div className="p-3 bg-green-100 rounded-full">
                    <TrendingUp className="h-6 w-6 text-green-600" />
                  </div>
                </div>
                <div className="mt-4">
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-green-600 h-2 rounded-full transition-all"
                      style={{ width: `${Math.min(metrics?.complianceScore || 0, 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Open Gaps</p>
                    <p className="text-3xl font-bold text-foreground">{metrics?.openGaps || 0}</p>
                  </div>
                  <div className="p-3 bg-yellow-100 rounded-full">
                    <AlertTriangle className="h-6 w-6 text-yellow-600" />
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 text-sm">
                  <span className="text-red-600">{metrics?.criticalGaps || 0} critical</span>
                  <span className="text-muted-foreground">•</span>
                  <span className="text-yellow-600">{(metrics?.openGaps || 0) - (metrics?.criticalGaps || 0)} other</span>
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Recent Activity</p>
                    <p className="text-3xl font-bold text-foreground">{metrics?.testsCompleted30d || 0}</p>
                  </div>
                  <div className="p-3 bg-purple-100 rounded-full">
                    <FileText className="h-6 w-6 text-purple-600" />
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Tests in last 30 days</span>
                </div>
              </div>
            </div>

            {/* Trust Service Categories */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Trust Service Categories</h3>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                {Object.entries(CATEGORY_INFO).map(([key, info]) => {
                  const Icon = info.icon;
                  const count = metrics?.controlsByCategory?.[key] || 0;
                  const gaps = metrics?.gapsByCategory?.[key] || 0;
                  return (
                    <div
                      key={key}
                      className="p-4 border border-border rounded-lg hover:border-primary cursor-pointer transition-colors"
                      onClick={() => {
                        setSelectedCategory(key);
                        setActiveTab('controls');
                      }}
                    >
                      <div className={`inline-flex p-2 rounded-lg ${info.color}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <h4 className="font-medium mt-3">{info.name}</h4>
                      <div className="mt-2 text-sm text-muted-foreground">
                        <p>{count} controls</p>
                        {gaps > 0 && <p className="text-red-600">{gaps} gaps</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Two Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Upcoming Tests */}
              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">Upcoming Tests</h3>
                  <Clock className="h-5 w-5 text-muted-foreground" />
                </div>
                {upcomingTests.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No upcoming tests scheduled</p>
                ) : (
                  <div className="space-y-3">
                    {upcomingTests.map((test) => (
                      <div
                        key={test.id}
                        className="flex items-center justify-between p-3 bg-accent/50 rounded-lg"
                      >
                        <div>
                          <p className="font-medium">{test.criteriaCode}</p>
                          <p className="text-sm text-muted-foreground">{test.title}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-medium">
                            {test.nextTestDueAt
                              ? new Date(test.nextTestDueAt).toLocaleDateString()
                              : 'Not scheduled'}
                          </p>
                          {test.lastTestResult && (
                            <p className={`text-xs ${TEST_RESULT_COLORS[test.lastTestResult]}`}>
                              Last: {test.lastTestResult.replace('_', ' ')}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Activity */}
              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">Recent Test Results</h3>
                  <CheckCircle className="h-5 w-5 text-muted-foreground" />
                </div>
                {recentActivity.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No recent test activity</p>
                ) : (
                  <div className="space-y-3">
                    {recentActivity.slice(0, 5).map((activity) => (
                      <div
                        key={activity.id}
                        className="flex items-center justify-between p-3 bg-accent/50 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          {activity.result === 'passed' ? (
                            <CheckCircle className="h-5 w-5 text-green-600" />
                          ) : activity.result === 'failed' ? (
                            <XCircle className="h-5 w-5 text-red-600" />
                          ) : (
                            <AlertCircle className="h-5 w-5 text-yellow-600" />
                          )}
                          <div>
                            <p className="font-medium">{activity.soc2Control.criteriaCode}</p>
                            <p className="text-sm text-muted-foreground">{activity.testName}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`text-sm font-medium ${TEST_RESULT_COLORS[activity.result]}`}>
                            {activity.result.replace('_', ' ')}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(activity.testedAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Controls Tab */}
        {activeTab === 'controls' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex items-center gap-4 flex-wrap">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search controls..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-border rounded-lg bg-background"
                />
              </div>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-4 py-2 border border-border rounded-lg bg-background"
              >
                <option value="all">All Categories</option>
                {Object.entries(CATEGORY_INFO).map(([key, info]) => (
                  <option key={key} value={key}>{info.name}</option>
                ))}
              </select>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-4 py-2 border border-border rounded-lg bg-background"
              >
                <option value="all">All Statuses</option>
                {Object.entries(STATUS_BADGES).map(([key, info]) => (
                  <option key={key} value={key}>{info.label}</option>
                ))}
              </select>
            </div>

            {/* Controls List */}
            <div className="bg-card border border-border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-accent/50">
                  <tr>
                    <th className="text-left px-4 py-3 text-sm font-medium">Criteria Code</th>
                    <th className="text-left px-4 py-3 text-sm font-medium">Title</th>
                    <th className="text-left px-4 py-3 text-sm font-medium">Category</th>
                    <th className="text-left px-4 py-3 text-sm font-medium">Status</th>
                    <th className="text-left px-4 py-3 text-sm font-medium">Last Tested</th>
                    <th className="text-left px-4 py-3 text-sm font-medium">Evidence</th>
                    <th className="text-left px-4 py-3 text-sm font-medium">Gaps</th>
                    <th className="text-left px-4 py-3 text-sm font-medium"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredControls.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                        {controls.length === 0 ? (
                          <div className="space-y-2">
                            <p>No controls found. Initialize SOC 2 controls to get started.</p>
                            <button
                              onClick={seedControls}
                              disabled={seeding}
                              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                            >
                              {seeding ? (
                                <RefreshCw className="h-4 w-4 animate-spin" />
                              ) : (
                                <Plus className="h-4 w-4" />
                              )}
                              Initialize SOC 2 Controls
                            </button>
                          </div>
                        ) : (
                          'No controls match your filters'
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredControls.map((control) => {
                      const categoryInfo = CATEGORY_INFO[control.trustServiceCategory];
                      const statusBadge = STATUS_BADGES[control.status];
                      return (
                        <tr
                          key={control.id}
                          className="hover:bg-accent/30 cursor-pointer"
                          onClick={() => navigate(`/soc2/controls/${control.id}`)}
                        >
                          <td className="px-4 py-3">
                            <span className="font-mono font-medium">{control.criteriaCode}</span>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium">{control.title}</p>
                            {control.description && (
                              <p className="text-sm text-muted-foreground line-clamp-1">
                                {control.description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {categoryInfo && (
                              <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs ${categoryInfo.color}`}>
                                <categoryInfo.icon className="h-3 w-3" />
                                {categoryInfo.name}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-1 rounded-full text-xs ${statusBadge?.color || 'bg-gray-100 text-gray-700'}`}>
                              {statusBadge?.label || control.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm">
                            {control.lastTestedAt ? (
                              <div>
                                <p>{new Date(control.lastTestedAt).toLocaleDateString()}</p>
                                {control.lastTestResult && (
                                  <p className={`text-xs ${TEST_RESULT_COLORS[control.lastTestResult]}`}>
                                    {control.lastTestResult.replace('_', ' ')}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">Never</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-sm">
                            {control._count.evidenceRecords}
                          </td>
                          <td className="px-4 py-3">
                            {control._count.gaps > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 rounded-full text-xs">
                                <AlertTriangle className="h-3 w-3" />
                                {control._count.gaps}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-sm">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Gap Analysis Tab */}
        {activeTab === 'gaps' && (
          <GapAnalysisSection />
        )}

        {/* Reports Tab */}
        {activeTab === 'reports' && (
          <ReportsSection />
        )}
      </div>
    </Layout>
  );
}

// Gap Analysis Section Component
function GapAnalysisSection() {
  const { token } = useAuth();
  const [gaps, setGaps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('open');
  const [severityFilter, setSeverityFilter] = useState('all');

  useEffect(() => {
    fetchGaps();
  }, [statusFilter, severityFilter]);

  const fetchGaps = async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (severityFilter !== 'all') params.append('severity', severityFilter);

      const response = await api.get(`/api/soc2/gaps?${params.toString()}`, token || '');
      setGaps(response.data);
    } catch (error) {
      console.error('Error fetching gaps:', error);
    } finally {
      setLoading(false);
    }
  };

  const severityColors: Record<string, string> = {
    high: 'bg-red-100 text-red-700 border-red-200',
    medium: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    low: 'bg-green-100 text-green-700 border-green-200'
  };

  const statusColors: Record<string, string> = {
    open: 'bg-red-100 text-red-700',
    in_progress: 'bg-blue-100 text-blue-700',
    remediated: 'bg-green-100 text-green-700',
    accepted: 'bg-gray-100 text-gray-700',
    closed: 'bg-gray-100 text-gray-700'
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-4">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2 border border-border rounded-lg bg-background"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="remediated">Remediated</option>
          <option value="accepted">Accepted</option>
          <option value="closed">Closed</option>
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="px-4 py-2 border border-border rounded-lg bg-background"
        >
          <option value="all">All Severities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {/* Gaps List */}
      {gaps.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center">
          <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium mb-2">No Gaps Found</h3>
          <p className="text-muted-foreground">
            {statusFilter === 'open'
              ? 'Great job! All identified gaps have been addressed.'
              : 'No gaps match your current filters.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {gaps.map((gap) => (
            <div
              key={gap.id}
              className={`bg-card border rounded-lg p-6 ${severityColors[gap.severity] || 'border-border'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm bg-accent px-2 py-1 rounded">
                      {gap.soc2Control?.criteriaCode}
                    </span>
                    <span className={`px-2 py-1 rounded-full text-xs ${statusColors[gap.status]}`}>
                      {gap.status.replace('_', ' ')}
                    </span>
                    <span className={`px-2 py-1 rounded-full text-xs ${severityColors[gap.severity]}`}>
                      {gap.severity} severity
                    </span>
                  </div>
                  <h4 className="font-medium text-lg">{gap.title}</h4>
                  <p className="text-muted-foreground">{gap.description}</p>
                  {gap.remediationPlan && (
                    <div className="mt-3 p-3 bg-accent/50 rounded-lg">
                      <p className="text-sm font-medium">Remediation Plan:</p>
                      <p className="text-sm text-muted-foreground">{gap.remediationPlan}</p>
                    </div>
                  )}
                </div>
                <div className="text-right text-sm text-muted-foreground">
                  {gap.dueDate && (
                    <p>Due: {new Date(gap.dueDate).toLocaleDateString()}</p>
                  )}
                  <p>Created: {new Date(gap.createdAt).toLocaleDateString()}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Reports Section Component
function ReportsSection() {
  const { token } = useAuth();
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchReport();
  }, []);

  const fetchReport = async () => {
    try {
      const response = await api.get('/api/soc2/reports/summary', token || '');
      setReport(response.data);
    } catch (error) {
      console.error('Error fetching report:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="bg-card border border-border rounded-lg p-8 text-center">
        <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <h3 className="text-lg font-medium mb-2">No Report Data</h3>
        <p className="text-muted-foreground">Initialize controls and run tests to generate reports.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Report Header */}
      <div className="bg-card border border-border rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-xl font-bold">SOC 2 Compliance Summary Report</h3>
            <p className="text-muted-foreground">
              {report.organization?.name} • Generated: {new Date(report.generatedAt).toLocaleString()}
            </p>
          </div>
          <button className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">
            <Download className="h-4 w-4" />
            Export PDF
          </button>
        </div>

        {/* Overall Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
          <div className="text-center p-4 bg-accent/50 rounded-lg">
            <p className="text-3xl font-bold text-foreground">{report.overallMetrics.totalControls}</p>
            <p className="text-sm text-muted-foreground">Total Controls</p>
          </div>
          <div className="text-center p-4 bg-green-100 rounded-lg">
            <p className="text-3xl font-bold text-green-700">{report.overallMetrics.implementedControls}</p>
            <p className="text-sm text-green-600">Implemented</p>
          </div>
          <div className="text-center p-4 bg-blue-100 rounded-lg">
            <p className="text-3xl font-bold text-blue-700">{report.overallMetrics.testedControls}</p>
            <p className="text-sm text-blue-600">Tested</p>
          </div>
          <div className="text-center p-4 bg-red-100 rounded-lg">
            <p className="text-3xl font-bold text-red-700">{report.overallMetrics.totalOpenGaps}</p>
            <p className="text-sm text-red-600">Open Gaps</p>
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="bg-card border border-border rounded-lg p-6">
        <h4 className="text-lg font-semibold mb-4">Trust Service Category Breakdown</h4>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-accent/50">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-medium">Category</th>
                <th className="text-center px-4 py-3 text-sm font-medium">Total</th>
                <th className="text-center px-4 py-3 text-sm font-medium">Implemented</th>
                <th className="text-center px-4 py-3 text-sm font-medium">Tested</th>
                <th className="text-center px-4 py-3 text-sm font-medium">Deficient</th>
                <th className="text-center px-4 py-3 text-sm font-medium">Open Gaps</th>
                <th className="text-center px-4 py-3 text-sm font-medium">Compliance Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {Object.entries(report.categoryMetrics).map(([category, metrics]: [string, any]) => {
                const info = CATEGORY_INFO[category];
                return (
                  <tr key={category}>
                    <td className="px-4 py-3">
                      {info && (
                        <span className={`inline-flex items-center gap-2 ${info.color} px-2 py-1 rounded-full text-sm`}>
                          <info.icon className="h-4 w-4" />
                          {info.name}
                        </span>
                      )}
                    </td>
                    <td className="text-center px-4 py-3">{metrics.total}</td>
                    <td className="text-center px-4 py-3 text-green-600">{metrics.implemented}</td>
                    <td className="text-center px-4 py-3 text-blue-600">{metrics.tested}</td>
                    <td className="text-center px-4 py-3 text-red-600">{metrics.deficient}</td>
                    <td className="text-center px-4 py-3 text-yellow-600">{metrics.openGaps}</td>
                    <td className="text-center px-4 py-3">
                      <span className={`font-medium ${Number(metrics.complianceRate) >= 80 ? 'text-green-600' : Number(metrics.complianceRate) >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
                        {metrics.complianceRate}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Test Results Summary */}
      <div className="bg-card border border-border rounded-lg p-6">
        <h4 className="text-lg font-semibold mb-4">Test Results Summary</h4>
        <div className="grid grid-cols-4 gap-4">
          <div className="text-center p-4 bg-green-100 rounded-lg">
            <CheckCircle className="h-8 w-8 text-green-600 mx-auto mb-2" />
            <p className="text-2xl font-bold text-green-700">{report.testsSummary?.passed || 0}</p>
            <p className="text-sm text-green-600">Passed</p>
          </div>
          <div className="text-center p-4 bg-red-100 rounded-lg">
            <XCircle className="h-8 w-8 text-red-600 mx-auto mb-2" />
            <p className="text-2xl font-bold text-red-700">{report.testsSummary?.failed || 0}</p>
            <p className="text-sm text-red-600">Failed</p>
          </div>
          <div className="text-center p-4 bg-yellow-100 rounded-lg">
            <AlertTriangle className="h-8 w-8 text-yellow-600 mx-auto mb-2" />
            <p className="text-2xl font-bold text-yellow-700">{report.testsSummary?.exception_noted || 0}</p>
            <p className="text-sm text-yellow-600">Exceptions</p>
          </div>
          <div className="text-center p-4 bg-gray-100 rounded-lg">
            <Clock className="h-8 w-8 text-gray-600 mx-auto mb-2" />
            <p className="text-2xl font-bold text-gray-700">{report.testsSummary?.not_tested || 0}</p>
            <p className="text-sm text-gray-600">Not Tested</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Soc2Dashboard;
