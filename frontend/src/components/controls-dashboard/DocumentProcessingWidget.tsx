import type { DocumentStats } from '../../types/controlsDashboard';

interface DocumentProcessingWidgetProps {
  documentStats: DocumentStats | null;
  loading: boolean;
  variant?: 'light' | 'dark';
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bgColor: string }> = {
  pending: { label: 'Pending', color: 'text-gray-600', bgColor: 'bg-gray-200' },
  uploading: { label: 'Uploading', color: 'text-blue-600', bgColor: 'bg-blue-200' },
  parsing: { label: 'Parsing', color: 'text-indigo-600', bgColor: 'bg-indigo-200' },
  extracting: { label: 'Extracting', color: 'text-purple-600', bgColor: 'bg-purple-200' },
  review: { label: 'In Review', color: 'text-amber-600', bgColor: 'bg-amber-200' },
  approved: { label: 'Approved', color: 'text-green-600', bgColor: 'bg-green-200' },
  failed: { label: 'Failed', color: 'text-red-600', bgColor: 'bg-red-200' },
};

export function DocumentProcessingWidget({
  documentStats,
  loading,
  variant = 'light',
}: DocumentProcessingWidgetProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-48 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className="grid grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className={`h-16 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded animate-pulse`} />
          ))}
        </div>
      </div>
    );
  }

  const stats = documentStats;
  const total = stats?.total ?? 0;
  const successRate = stats?.successRate ?? 0;
  const byStatus = stats?.byStatus;

  // Calculate processing pipeline
  const inProgress = (byStatus?.uploading ?? 0) + (byStatus?.parsing ?? 0) + (byStatus?.extracting ?? 0);

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-2`}>
        Document Processing
      </h3>
      <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'} mb-4`}>
        {total} documents processed
      </p>

      {/* Success Rate Circle */}
      <div className="flex items-center justify-center mb-6">
        <div className="relative">
          <svg className="w-24 h-24 transform -rotate-90">
            <circle
              cx="48"
              cy="48"
              r="40"
              stroke={isDark ? '#374151' : '#e5e7eb'}
              strokeWidth="8"
              fill="none"
            />
            <circle
              cx="48"
              cy="48"
              r="40"
              stroke={successRate >= 80 ? '#22c55e' : successRate >= 50 ? '#f59e0b' : '#ef4444'}
              strokeWidth="8"
              fill="none"
              strokeDasharray={`${(successRate / 100) * 251.2} 251.2`}
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>
              {successRate}%
            </span>
          </div>
        </div>
        <div className="ml-4">
          <p className={`text-sm font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>
            Success Rate
          </p>
          <p className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            {byStatus?.approved ?? 0} of {total} documents
          </p>
        </div>
      </div>

      {/* Status Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className={`${isDark ? 'bg-amber-900/20 border-amber-800/50' : 'bg-amber-50 border-amber-200'} rounded-lg border p-3`}>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>In Review</span>
            <span className={`text-lg font-bold ${isDark ? 'text-amber-300' : 'text-amber-600'}`}>
              {byStatus?.review ?? 0}
            </span>
          </div>
        </div>
        <div className={`${isDark ? 'bg-indigo-900/20 border-indigo-800/50' : 'bg-indigo-50 border-indigo-200'} rounded-lg border p-3`}>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${isDark ? 'text-indigo-400' : 'text-indigo-700'}`}>Processing</span>
            <span className={`text-lg font-bold ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>
              {inProgress}
            </span>
          </div>
        </div>
        <div className={`${isDark ? 'bg-green-900/20 border-green-800/50' : 'bg-green-50 border-green-200'} rounded-lg border p-3`}>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${isDark ? 'text-green-400' : 'text-green-700'}`}>Approved</span>
            <span className={`text-lg font-bold ${isDark ? 'text-green-300' : 'text-green-600'}`}>
              {byStatus?.approved ?? 0}
            </span>
          </div>
        </div>
        <div className={`${isDark ? 'bg-red-900/20 border-red-800/50' : 'bg-red-50 border-red-200'} rounded-lg border p-3`}>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${isDark ? 'text-red-400' : 'text-red-700'}`}>Failed</span>
            <span className={`text-lg font-bold ${isDark ? 'text-red-300' : 'text-red-600'}`}>
              {byStatus?.failed ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* Recent Documents */}
      {stats?.recentDocuments && stats.recentDocuments.length > 0 && (
        <div className="mt-6">
          <h4 className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'} mb-3`}>
            Recent Documents
          </h4>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {stats.recentDocuments.slice(0, 5).map((doc) => (
              <div
                key={doc.id}
                className={`flex items-center justify-between p-2 rounded ${isDark ? 'bg-gray-700/50' : 'bg-gray-50'}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <svg
                    className={`w-4 h-4 flex-shrink-0 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  <span className={`text-sm truncate ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    {doc.fileName}
                  </span>
                </div>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    STATUS_CONFIG[doc.status]?.bgColor ?? 'bg-gray-200'
                  } ${STATUS_CONFIG[doc.status]?.color ?? 'text-gray-600'}`}
                >
                  {STATUS_CONFIG[doc.status]?.label ?? doc.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default DocumentProcessingWidget;
