import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { useControlsDashboardData } from '../hooks/useControlsDashboardData';
import {
  ControlsStatsWidget,
  FrameworkComparisonChart,
  ExtractionStatusWidget,
  CategoryDistributionWidget,
  DocumentProcessingWidget,
  FrameworksTableWidget,
  ReviewQueueWidget,
  RecentActivityWidget,
} from '../components/controls-dashboard';

export function ControlsDashboard() {
  const { token } = useAuth();

  const {
    stats,
    frameworkCoverage,
    categoryDistribution,
    documentStats,
    reviewQueue,
    recentActivity,
    loading,
    refetch,
    isRefetching,
  } = useControlsDashboardData(token);

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Controls Dashboard</h1>
            <p className="mt-1 text-sm text-gray-600">
              Overview of frameworks, controls, and extraction activities for your organization
            </p>
          </div>
          <button
            onClick={refetch}
            disabled={isRefetching}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              isRefetching
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
            }`}
          >
            <svg
              className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            {isRefetching ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* Row 1: Stats Cards */}
        <ControlsStatsWidget stats={stats} loading={loading.stats} variant="light" />

        {/* Row 2: Framework Comparison + Extraction Status */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FrameworkComparisonChart
            frameworks={frameworkCoverage?.frameworks ?? null}
            loading={loading.frameworkCoverage}
            variant="light"
          />
          <ExtractionStatusWidget stats={stats} loading={loading.stats} variant="light" />
        </div>

        {/* Row 3: Category Distribution + Document Processing */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CategoryDistributionWidget
            categories={categoryDistribution?.categories ?? null}
            total={categoryDistribution?.total ?? 0}
            loading={loading.categoryDistribution}
            variant="light"
          />
          <DocumentProcessingWidget
            documentStats={documentStats}
            loading={loading.documentStats}
            variant="light"
          />
        </div>

        {/* Row 4: Frameworks Table + Review Queue */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FrameworksTableWidget
            frameworks={frameworkCoverage?.frameworks ?? null}
            loading={loading.frameworkCoverage}
            variant="light"
            linkPrefix="/control-extraction"
          />
          <ReviewQueueWidget
            pendingControls={reviewQueue?.pendingReview ?? null}
            total={reviewQueue?.total ?? 0}
            loading={loading.reviewQueue}
            variant="light"
            linkPrefix="/control-extraction"
          />
        </div>

        {/* Row 5: Recent Activity */}
        <RecentActivityWidget
          activities={recentActivity?.activities ?? null}
          loading={loading.recentActivity}
          variant="light"
        />
      </div>
    </Layout>
  );
}

export default ControlsDashboard;
