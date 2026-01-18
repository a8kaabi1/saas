import type { CategoryCorrelation } from '../../types/controlsDashboard';

interface CategoryCorrelationWidgetProps {
  correlations: CategoryCorrelation[] | null;
  categories?: string[] | null;
  loading: boolean;
  variant?: 'light' | 'dark';
}

function getCorrelationColor(correlation: number, isDark: boolean): string {
  if (correlation >= 0.8) return isDark ? 'bg-green-600' : 'bg-green-500';
  if (correlation >= 0.6) return isDark ? 'bg-teal-600' : 'bg-teal-500';
  if (correlation >= 0.4) return isDark ? 'bg-blue-600' : 'bg-blue-500';
  if (correlation >= 0.2) return isDark ? 'bg-indigo-600' : 'bg-indigo-500';
  return isDark ? 'bg-purple-600' : 'bg-purple-500';
}

export function CategoryCorrelationWidget({
  correlations,
  loading,
  variant = 'light',
}: CategoryCorrelationWidgetProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-48 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className={`h-64 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded animate-pulse`} />
      </div>
    );
  }

  const displayCorrelations = (correlations || []).slice(0, 15);

  if (displayCorrelations.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Category Correlation
        </h3>
        <div className="flex items-center justify-center h-48">
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            Not enough data to show correlations
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-2`}>
        Category Correlation
      </h3>
      <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'} mb-4`}>
        Categories that frequently appear together across frameworks
      </p>

      {/* Legend */}
      <div className="flex items-center gap-4 mb-4 text-xs">
        <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>Correlation:</span>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-purple-500" />
          <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>Low</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-blue-500" />
          <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>Medium</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-green-500" />
          <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>High</span>
        </div>
      </div>

      {/* Correlation List */}
      <div className="space-y-2 max-h-80 overflow-y-auto">
        {displayCorrelations.map((corr, index) => (
          <div
            key={index}
            className={`flex items-center gap-3 p-2 rounded ${isDark ? 'bg-gray-700/50' : 'bg-gray-50'}`}
          >
            <div
              className={`w-2 h-8 rounded ${getCorrelationColor(corr.correlation, isDark)}`}
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 text-sm">
                <span
                  className={`${isDark ? 'text-gray-300' : 'text-gray-700'} truncate`}
                  title={corr.category1}
                >
                  {corr.category1.length > 15 ? corr.category1.substring(0, 12) + '...' : corr.category1}
                </span>
                <svg
                  className={`w-4 h-4 flex-shrink-0 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
                <span
                  className={`${isDark ? 'text-gray-300' : 'text-gray-700'} truncate`}
                  title={corr.category2}
                >
                  {corr.category2.length > 15 ? corr.category2.substring(0, 12) + '...' : corr.category2}
                </span>
              </div>
              <div className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} mt-0.5`}>
                {corr.sharedFrameworks.length} shared framework{corr.sharedFrameworks.length !== 1 ? 's' : ''}
              </div>
            </div>
            <div
              className={`text-sm font-medium px-2 py-1 rounded ${
                corr.correlation >= 0.6
                  ? isDark ? 'bg-green-900/30 text-green-400' : 'bg-green-100 text-green-700'
                  : corr.correlation >= 0.3
                  ? isDark ? 'bg-blue-900/30 text-blue-400' : 'bg-blue-100 text-blue-700'
                  : isDark ? 'bg-gray-700 text-gray-400' : 'bg-gray-200 text-gray-600'
              }`}
            >
              {Math.round(corr.correlation * 100)}%
            </div>
          </div>
        ))}
      </div>

      {correlations && correlations.length > 15 && (
        <p className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} mt-3 text-center`}>
          Showing top 15 of {correlations.length} correlations
        </p>
      )}
    </div>
  );
}

export default CategoryCorrelationWidget;
