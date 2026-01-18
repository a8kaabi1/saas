import { useState } from 'react';
import { PlatformAdminLayout } from './PlatformAdminLayout';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { useAdminControlsDashboardData } from '../../hooks/useControlsDashboardData';
import {
  ControlsStatsWidget,
  FrameworkComparisonChart,
  ExtractionStatusWidget,
  CategoryDistributionWidget,
  FrameworkTrendsChart,
  DocumentProcessingWidget,
  CategoryCorrelationWidget,
  FrameworksTableWidget,
  ReviewQueueWidget,
  RecentActivityWidget,
} from '../../components/controls-dashboard';

export function PlatformAdminControlsDashboard() {
  const { token } = usePlatformAdmin();
  const [trendsPeriod, setTrendsPeriod] = useState('30d');

  const {
    stats,
    frameworkCoverage,
    categoryDistribution,
    categoryCorrelation,
    frameworkTrends,
    documentStats,
    reviewQueue,
    recentActivity,
    loading,
    refetch,
    isRefetching,
  } = useAdminControlsDashboardData(token, { trendsPeriod });

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Controls Dashboard</h1>
            <p className="mt-1 text-sm text-gray-400">
              Platform-wide overview of frameworks, controls, and extraction activities
            </p>
          </div>
          <button
            onClick={refetch}
            disabled={isRefetching}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              isRefetching
                ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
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
        <ControlsStatsWidget stats={stats} loading={loading.stats} variant="dark" />

        {/* Row 2: Framework Trends + Extraction Status */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FrameworkTrendsChart
            trends={frameworkTrends?.trends ?? null}
            loading={loading.frameworkTrends}
            variant="dark"
            period={trendsPeriod}
            onPeriodChange={setTrendsPeriod}
          />
          <ExtractionStatusWidget stats={stats} loading={loading.stats} variant="dark" />
        </div>

        {/* Row 3: Framework Comparison + Category Distribution */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FrameworkComparisonChart
            frameworks={frameworkCoverage?.frameworks ?? null}
            loading={loading.frameworkCoverage}
            variant="dark"
          />
          <CategoryDistributionWidget
            categories={categoryDistribution?.categories ?? null}
            total={categoryDistribution?.total ?? 0}
            loading={loading.categoryDistribution}
            variant="dark"
          />
        </div>

        {/* Row 4: Category Correlation Matrix */}
        <CategoryCorrelationWidget
          correlations={categoryCorrelation?.matrix ?? null}
          categories={categoryCorrelation?.categories ?? null}
          loading={loading.categoryCorrelation}
          variant="dark"
        />

        {/* Row 5: Document Processing Stats */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <DocumentProcessingWidget
            documentStats={documentStats}
            loading={loading.documentStats}
            variant="dark"
          />
          <ReviewQueueWidget
            pendingControls={reviewQueue?.pendingReview ?? null}
            total={reviewQueue?.total ?? 0}
            loading={loading.reviewQueue}
            variant="dark"
            linkPrefix="/platform-admin/control-extraction"
          />
        </div>

        {/* Row 6: Frameworks Table + Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FrameworksTableWidget
            frameworks={frameworkCoverage?.frameworks ?? null}
            loading={loading.frameworkCoverage}
            variant="dark"
            linkPrefix="/platform-admin/control-extraction"
          />
          <RecentActivityWidget
            activities={recentActivity?.activities ?? null}
            loading={loading.recentActivity}
            variant="dark"
          />
        </div>
      </div>
    </PlatformAdminLayout>
  );
}

export default PlatformAdminControlsDashboard;
