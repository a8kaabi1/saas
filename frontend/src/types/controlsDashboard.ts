// Controls Dashboard Types

export interface ControlsDashboardStats {
  frameworks: {
    total: number;
    active: number;
    inactive?: number;
    used?: number;
    thisMonth?: number;
  };
  controls: {
    total: number;
    byFramework?: Record<string, number>;
    thisMonth?: number;
  };
  extraction: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    avgConfidence: number;
  };
  documents: {
    total: number;
    successRate: number;
    approved?: number;
    failed?: number;
    thisMonth?: number;
  };
}

export interface FrameworkSummary {
  id: string;
  name: string;
  slug: string;
  version: string;
  controlCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface CategoryDistribution {
  name: string;
  count: number;
  percentage: number;
  frameworks: string[];
}

export interface CategoryCorrelation {
  category1: string;
  category2: string;
  correlation: number;
  sharedFrameworks: string[];
}

export interface FrameworkTrend {
  date: string;
  frameworksCreated: number;
  controlsAdded: number;
}

export interface DocumentStatus {
  pending: number;
  uploading: number;
  parsing: number;
  extracting: number;
  review: number;
  approved: number;
  failed: number;
}

export interface RecentDocument {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  documentType: string;
  status: string;
  createdAt: string;
  organizationName?: string;
  extractedControlsCount: number;
}

export interface DocumentStats {
  total: number;
  byStatus: DocumentStatus;
  successRate: number;
  recentDocuments: RecentDocument[];
}

export interface PendingReviewControl {
  id: string;
  code: string;
  title: string;
  category: string | null;
  confidence: number;
  createdAt: string;
  documentName: string;
  organizationName?: string;
}

export interface ReviewQueue {
  pendingReview: PendingReviewControl[];
  total: number;
}

export interface ActivityItem {
  type: 'framework_created' | 'document_uploaded' | 'control_extracted' | 'framework_generation';
  description: string;
  timestamp: string;
  metadata: Record<string, unknown>;
}

export interface RecentActivity {
  activities: ActivityItem[];
}

export interface FrameworkCoverage {
  frameworks: FrameworkSummary[];
}

export interface CategoryDistributionResponse {
  categories: CategoryDistribution[];
  total: number;
}

export interface CategoryCorrelationResponse {
  matrix: CategoryCorrelation[];
  categories: string[];
}

export interface FrameworkTrendsResponse {
  trends: FrameworkTrend[];
}
