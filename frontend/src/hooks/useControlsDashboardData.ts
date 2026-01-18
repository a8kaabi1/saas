import { useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL } from '../utils/api';
import type {
  ControlsDashboardStats,
  FrameworkCoverage,
  CategoryDistributionResponse,
  CategoryCorrelationResponse,
  FrameworkTrendsResponse,
  DocumentStats,
  ReviewQueue,
  RecentActivity,
} from '../types/controlsDashboard';

// Polling interval: 60 seconds for dashboard updates
const POLLING_INTERVAL = 60 * 1000;

// Query keys for cache management
export const controlsDashboardKeys = {
  all: ['controls-dashboard'] as const,
  stats: () => [...controlsDashboardKeys.all, 'stats'] as const,
  frameworkCoverage: () => [...controlsDashboardKeys.all, 'framework-coverage'] as const,
  categoryDistribution: () => [...controlsDashboardKeys.all, 'category-distribution'] as const,
  categoryCorrelation: () => [...controlsDashboardKeys.all, 'category-correlation'] as const,
  frameworkTrends: (period: string) => [...controlsDashboardKeys.all, 'framework-trends', period] as const,
  documentStats: () => [...controlsDashboardKeys.all, 'document-stats'] as const,
  reviewQueue: () => [...controlsDashboardKeys.all, 'review-queue'] as const,
  recentActivity: () => [...controlsDashboardKeys.all, 'recent-activity'] as const,
};

// Admin query keys
export const adminControlsDashboardKeys = {
  all: ['admin-controls-dashboard'] as const,
  stats: () => [...adminControlsDashboardKeys.all, 'stats'] as const,
  frameworkCoverage: () => [...adminControlsDashboardKeys.all, 'framework-coverage'] as const,
  categoryDistribution: () => [...adminControlsDashboardKeys.all, 'category-distribution'] as const,
  categoryCorrelation: () => [...adminControlsDashboardKeys.all, 'category-correlation'] as const,
  frameworkTrends: (period: string) => [...adminControlsDashboardKeys.all, 'framework-trends', period] as const,
  documentStats: () => [...adminControlsDashboardKeys.all, 'document-stats'] as const,
  reviewQueue: () => [...adminControlsDashboardKeys.all, 'review-queue'] as const,
  recentActivity: () => [...adminControlsDashboardKeys.all, 'recent-activity'] as const,
};

// API fetch functions
async function fetchWithAuth<T>(endpoint: string, token: string): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${endpoint}: ${response.statusText}`);
  }

  return response.json();
}

interface UseControlsDashboardDataReturn {
  stats: ControlsDashboardStats | null;
  frameworkCoverage: FrameworkCoverage | null;
  categoryDistribution: CategoryDistributionResponse | null;
  documentStats: DocumentStats | null;
  reviewQueue: ReviewQueue | null;
  recentActivity: RecentActivity | null;
  loading: {
    stats: boolean;
    frameworkCoverage: boolean;
    categoryDistribution: boolean;
    documentStats: boolean;
    reviewQueue: boolean;
    recentActivity: boolean;
  };
  error: {
    stats: Error | null;
    frameworkCoverage: Error | null;
    categoryDistribution: Error | null;
    documentStats: Error | null;
    reviewQueue: Error | null;
    recentActivity: Error | null;
  };
  refetch: () => void;
  isRefetching: boolean;
}

interface UseControlsDashboardDataOptions {
  enablePolling?: boolean;
  pollingInterval?: number;
}

// Hook for user dashboard (organization-scoped)
export function useControlsDashboardData(
  token: string | null,
  options: UseControlsDashboardDataOptions = {}
): UseControlsDashboardDataReturn {
  const { enablePolling = true, pollingInterval = POLLING_INTERVAL } = options;
  const queryClient = useQueryClient();
  const enabled = !!token;

  const statsQuery = useQuery({
    queryKey: controlsDashboardKeys.stats(),
    queryFn: () => fetchWithAuth<ControlsDashboardStats>('/api/controls-dashboard/stats', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval : false,
  });

  const frameworkCoverageQuery = useQuery({
    queryKey: controlsDashboardKeys.frameworkCoverage(),
    queryFn: () => fetchWithAuth<FrameworkCoverage>('/api/controls-dashboard/framework-coverage', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval * 2 : false,
  });

  const categoryDistributionQuery = useQuery({
    queryKey: controlsDashboardKeys.categoryDistribution(),
    queryFn: () => fetchWithAuth<CategoryDistributionResponse>('/api/controls-dashboard/category-distribution', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval * 2 : false,
  });

  const documentStatsQuery = useQuery({
    queryKey: controlsDashboardKeys.documentStats(),
    queryFn: () => fetchWithAuth<DocumentStats>('/api/controls-dashboard/document-stats', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval : false,
  });

  const reviewQueueQuery = useQuery({
    queryKey: controlsDashboardKeys.reviewQueue(),
    queryFn: () => fetchWithAuth<ReviewQueue>('/api/controls-dashboard/review-queue?limit=10', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval : false,
  });

  const recentActivityQuery = useQuery({
    queryKey: controlsDashboardKeys.recentActivity(),
    queryFn: () => fetchWithAuth<RecentActivity>('/api/controls-dashboard/recent-activity?limit=10', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval : false,
  });

  const refetch = () => {
    queryClient.invalidateQueries({ queryKey: controlsDashboardKeys.all });
  };

  const isRefetching =
    statsQuery.isRefetching ||
    frameworkCoverageQuery.isRefetching ||
    categoryDistributionQuery.isRefetching ||
    documentStatsQuery.isRefetching ||
    reviewQueueQuery.isRefetching ||
    recentActivityQuery.isRefetching;

  return {
    stats: statsQuery.data ?? null,
    frameworkCoverage: frameworkCoverageQuery.data ?? null,
    categoryDistribution: categoryDistributionQuery.data ?? null,
    documentStats: documentStatsQuery.data ?? null,
    reviewQueue: reviewQueueQuery.data ?? null,
    recentActivity: recentActivityQuery.data ?? null,
    loading: {
      stats: statsQuery.isLoading,
      frameworkCoverage: frameworkCoverageQuery.isLoading,
      categoryDistribution: categoryDistributionQuery.isLoading,
      documentStats: documentStatsQuery.isLoading,
      reviewQueue: reviewQueueQuery.isLoading,
      recentActivity: recentActivityQuery.isLoading,
    },
    error: {
      stats: statsQuery.error,
      frameworkCoverage: frameworkCoverageQuery.error,
      categoryDistribution: categoryDistributionQuery.error,
      documentStats: documentStatsQuery.error,
      reviewQueue: reviewQueueQuery.error,
      recentActivity: recentActivityQuery.error,
    },
    refetch,
    isRefetching,
  };
}

interface UseAdminControlsDashboardDataReturn extends UseControlsDashboardDataReturn {
  categoryCorrelation: CategoryCorrelationResponse | null;
  frameworkTrends: FrameworkTrendsResponse | null;
  loading: UseControlsDashboardDataReturn['loading'] & {
    categoryCorrelation: boolean;
    frameworkTrends: boolean;
  };
  error: UseControlsDashboardDataReturn['error'] & {
    categoryCorrelation: Error | null;
    frameworkTrends: Error | null;
  };
}

// Hook for platform admin dashboard (platform-wide)
export function useAdminControlsDashboardData(
  token: string | null,
  options: UseControlsDashboardDataOptions & { trendsPeriod?: string } = {}
): UseAdminControlsDashboardDataReturn {
  const { enablePolling = true, pollingInterval = POLLING_INTERVAL, trendsPeriod = '30d' } = options;
  const queryClient = useQueryClient();
  const enabled = !!token;

  const statsQuery = useQuery({
    queryKey: adminControlsDashboardKeys.stats(),
    queryFn: () => fetchWithAuth<ControlsDashboardStats>('/api/controls-dashboard/admin/stats', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval : false,
  });

  const frameworkCoverageQuery = useQuery({
    queryKey: adminControlsDashboardKeys.frameworkCoverage(),
    queryFn: () => fetchWithAuth<FrameworkCoverage>('/api/controls-dashboard/admin/framework-coverage', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval * 2 : false,
  });

  const categoryDistributionQuery = useQuery({
    queryKey: adminControlsDashboardKeys.categoryDistribution(),
    queryFn: () => fetchWithAuth<CategoryDistributionResponse>('/api/controls-dashboard/admin/category-distribution', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval * 2 : false,
  });

  const categoryCorrelationQuery = useQuery({
    queryKey: adminControlsDashboardKeys.categoryCorrelation(),
    queryFn: () => fetchWithAuth<CategoryCorrelationResponse>('/api/controls-dashboard/admin/category-correlation', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval * 3 : false,
  });

  const frameworkTrendsQuery = useQuery({
    queryKey: adminControlsDashboardKeys.frameworkTrends(trendsPeriod),
    queryFn: () => fetchWithAuth<FrameworkTrendsResponse>(`/api/controls-dashboard/admin/framework-trends?period=${trendsPeriod}`, token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval * 2 : false,
  });

  const documentStatsQuery = useQuery({
    queryKey: adminControlsDashboardKeys.documentStats(),
    queryFn: () => fetchWithAuth<DocumentStats>('/api/controls-dashboard/admin/document-stats', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval : false,
  });

  const reviewQueueQuery = useQuery({
    queryKey: adminControlsDashboardKeys.reviewQueue(),
    queryFn: () => fetchWithAuth<ReviewQueue>('/api/controls-dashboard/admin/review-queue?limit=10', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval : false,
  });

  const recentActivityQuery = useQuery({
    queryKey: adminControlsDashboardKeys.recentActivity(),
    queryFn: () => fetchWithAuth<RecentActivity>('/api/controls-dashboard/admin/recent-activity?limit=20', token!),
    enabled,
    refetchInterval: enablePolling ? pollingInterval : false,
  });

  const refetch = () => {
    queryClient.invalidateQueries({ queryKey: adminControlsDashboardKeys.all });
  };

  const isRefetching =
    statsQuery.isRefetching ||
    frameworkCoverageQuery.isRefetching ||
    categoryDistributionQuery.isRefetching ||
    categoryCorrelationQuery.isRefetching ||
    frameworkTrendsQuery.isRefetching ||
    documentStatsQuery.isRefetching ||
    reviewQueueQuery.isRefetching ||
    recentActivityQuery.isRefetching;

  return {
    stats: statsQuery.data ?? null,
    frameworkCoverage: frameworkCoverageQuery.data ?? null,
    categoryDistribution: categoryDistributionQuery.data ?? null,
    categoryCorrelation: categoryCorrelationQuery.data ?? null,
    frameworkTrends: frameworkTrendsQuery.data ?? null,
    documentStats: documentStatsQuery.data ?? null,
    reviewQueue: reviewQueueQuery.data ?? null,
    recentActivity: recentActivityQuery.data ?? null,
    loading: {
      stats: statsQuery.isLoading,
      frameworkCoverage: frameworkCoverageQuery.isLoading,
      categoryDistribution: categoryDistributionQuery.isLoading,
      categoryCorrelation: categoryCorrelationQuery.isLoading,
      frameworkTrends: frameworkTrendsQuery.isLoading,
      documentStats: documentStatsQuery.isLoading,
      reviewQueue: reviewQueueQuery.isLoading,
      recentActivity: recentActivityQuery.isLoading,
    },
    error: {
      stats: statsQuery.error,
      frameworkCoverage: frameworkCoverageQuery.error,
      categoryDistribution: categoryDistributionQuery.error,
      categoryCorrelation: categoryCorrelationQuery.error,
      frameworkTrends: frameworkTrendsQuery.error,
      documentStats: documentStatsQuery.error,
      reviewQueue: reviewQueueQuery.error,
      recentActivity: recentActivityQuery.error,
    },
    refetch,
    isRefetching,
  };
}
