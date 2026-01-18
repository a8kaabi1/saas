import { Link } from 'react-router-dom';
import type { PendingReviewControl } from '../../types/controlsDashboard';

interface ReviewQueueWidgetProps {
  pendingControls: PendingReviewControl[] | null;
  total: number;
  loading: boolean;
  variant?: 'light' | 'dark';
  linkPrefix?: string;
}

function getConfidenceColor(confidence: number, isDark: boolean): string {
  if (confidence >= 0.8) return isDark ? 'text-green-400 bg-green-900/30' : 'text-green-700 bg-green-100';
  if (confidence >= 0.6) return isDark ? 'text-blue-400 bg-blue-900/30' : 'text-blue-700 bg-blue-100';
  if (confidence >= 0.4) return isDark ? 'text-amber-400 bg-amber-900/30' : 'text-amber-700 bg-amber-100';
  return isDark ? 'text-red-400 bg-red-900/30' : 'text-red-700 bg-red-100';
}

export function ReviewQueueWidget({
  pendingControls,
  total,
  loading,
  variant = 'light',
  linkPrefix = '/control-extraction',
}: ReviewQueueWidgetProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-32 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`h-16 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded animate-pulse`} />
          ))}
        </div>
      </div>
    );
  }

  const controls = pendingControls || [];

  if (controls.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Review Queue
        </h3>
        <div className="flex flex-col items-center justify-center h-48">
          <svg
            className={`w-12 h-12 ${isDark ? 'text-gray-600' : 'text-gray-300'} mb-3`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            No controls pending review
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>
          Review Queue
        </h3>
        {total > 0 && (
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${isDark ? 'bg-amber-900/30 text-amber-400' : 'bg-amber-100 text-amber-800'}`}>
            {total} pending
          </span>
        )}
      </div>

      <div className="space-y-3 max-h-80 overflow-y-auto">
        {controls.map((control) => (
          <div
            key={control.id}
            className={`p-3 rounded-lg ${isDark ? 'bg-gray-700/50 hover:bg-gray-700' : 'bg-gray-50 hover:bg-gray-100'} transition-colors`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`font-mono text-xs px-1.5 py-0.5 rounded ${isDark ? 'bg-gray-600 text-gray-300' : 'bg-gray-200 text-gray-700'}`}>
                    {control.code}
                  </span>
                  {control.category && (
                    <span className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                      {control.category}
                    </span>
                  )}
                </div>
                <Link
                  to={`${linkPrefix}/${control.id}`}
                  className={`text-sm font-medium ${isDark ? 'text-white hover:text-indigo-400' : 'text-gray-900 hover:text-indigo-600'} line-clamp-2`}
                >
                  {control.title}
                </Link>
                <div className="flex items-center gap-2 mt-1.5">
                  <svg
                    className={`w-3.5 h-3.5 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}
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
                  <span className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} truncate`}>
                    {control.documentName}
                  </span>
                </div>
                {control.organizationName && (
                  <span className={`text-xs ${isDark ? 'text-gray-600' : 'text-gray-400'} block mt-1`}>
                    {control.organizationName}
                  </span>
                )}
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className={`text-xs font-medium px-2 py-0.5 rounded ${getConfidenceColor(control.confidence, isDark)}`}>
                  {Math.round(control.confidence * 100)}%
                </span>
                <span className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                  {new Date(control.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {total > controls.length && (
        <Link
          to={linkPrefix}
          className={`block text-center text-sm ${isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-500'} mt-4 font-medium`}
        >
          View all {total} pending controls →
        </Link>
      )}
    </div>
  );
}

export default ReviewQueueWidget;
