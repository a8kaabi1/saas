import { useState } from 'react';
import type { FrameworkCorrelationResponse } from '../../types/controlsDashboard';
import { FrameworkCorrelationGraph } from './FrameworkCorrelationGraph';
import { FrameworkCorrelationHeatmap } from './FrameworkCorrelationHeatmap';

type ViewMode = 'list' | 'graph' | 'heatmap';

interface FrameworkCorrelationWidgetProps {
  data: FrameworkCorrelationResponse | null;
  loading: boolean;
  variant?: 'light' | 'dark';
}

function getSimilarityColor(similarity: number, isDark: boolean): string {
  if (similarity >= 0.7) return isDark ? 'bg-green-600' : 'bg-green-500';
  if (similarity >= 0.5) return isDark ? 'bg-teal-600' : 'bg-teal-500';
  if (similarity >= 0.3) return isDark ? 'bg-blue-600' : 'bg-blue-500';
  if (similarity >= 0.1) return isDark ? 'bg-indigo-600' : 'bg-indigo-500';
  return isDark ? 'bg-gray-600' : 'bg-gray-400';
}

function getSimilarityBadgeColor(similarity: number, isDark: boolean): string {
  if (similarity >= 0.7) return isDark ? 'bg-green-900/30 text-green-400' : 'bg-green-100 text-green-700';
  if (similarity >= 0.5) return isDark ? 'bg-teal-900/30 text-teal-400' : 'bg-teal-100 text-teal-700';
  if (similarity >= 0.3) return isDark ? 'bg-blue-900/30 text-blue-400' : 'bg-blue-100 text-blue-700';
  return isDark ? 'bg-gray-700 text-gray-400' : 'bg-gray-200 text-gray-600';
}

export function FrameworkCorrelationWidget({
  data,
  loading,
  variant = 'light',
}: FrameworkCorrelationWidgetProps) {
  const isDark = variant === 'dark';
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-48 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className={`h-64 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded animate-pulse`} />
      </div>
    );
  }

  if (!data || data.correlations.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Framework Correlation
        </h3>
        <div className="flex items-center justify-center h-48">
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            Need at least 2 frameworks to show correlation
          </p>
        </div>
      </div>
    );
  }

  const { correlations, summary } = data;
  const displayCorrelations = correlations.slice(0, 10);

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <div className="flex items-start justify-between mb-2">
        <div>
          <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>
            Framework Correlation
          </h3>
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'} mt-1`}>
            Similarity between frameworks based on shared categories
          </p>
        </div>
        {/* View Toggle */}
        <div className={`flex rounded-lg p-0.5 ${isDark ? 'bg-gray-700' : 'bg-gray-100'}`}>
          <button
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'list'
                ? isDark
                  ? 'bg-gray-600 text-white'
                  : 'bg-white text-gray-900 shadow-sm'
                : isDark
                  ? 'text-gray-400 hover:text-gray-300'
                  : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
              </svg>
              List
            </span>
          </button>
          <button
            onClick={() => setViewMode('graph')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'graph'
                ? isDark
                  ? 'bg-gray-600 text-white'
                  : 'bg-white text-gray-900 shadow-sm'
                : isDark
                  ? 'text-gray-400 hover:text-gray-300'
                  : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
              </svg>
              Chord
            </span>
          </button>
          <button
            onClick={() => setViewMode('heatmap')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'heatmap'
                ? isDark
                  ? 'bg-gray-600 text-white'
                  : 'bg-white text-gray-900 shadow-sm'
                : isDark
                  ? 'text-gray-400 hover:text-gray-300'
                  : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM14 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
              </svg>
              Matrix
            </span>
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className={`p-3 rounded-lg ${isDark ? 'bg-gray-700/50' : 'bg-gray-50'}`}>
          <p className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Frameworks</p>
          <p className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>
            {summary.totalFrameworks}
          </p>
        </div>
        <div className={`p-3 rounded-lg ${isDark ? 'bg-gray-700/50' : 'bg-gray-50'}`}>
          <p className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Avg Similarity</p>
          <p className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>
            {Math.round(summary.avgSimilarity * 100)}%
          </p>
        </div>
        <div className={`p-3 rounded-lg ${isDark ? 'bg-gray-700/50' : 'bg-gray-50'}`}>
          <p className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Most Similar</p>
          <p className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>
            {summary.mostSimilar ? `${Math.round(summary.mostSimilar.similarity * 100)}%` : '-'}
          </p>
        </div>
      </div>

      {/* List View */}
      {viewMode === 'list' && (
        <>
          {/* Legend */}
          <div className="flex items-center gap-4 mb-3 text-xs">
            <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>Similarity:</span>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-gray-400" />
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
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {displayCorrelations.map((corr, index) => (
              <div
                key={index}
                className={`flex items-center gap-3 p-2.5 rounded ${isDark ? 'bg-gray-700/50' : 'bg-gray-50'}`}
              >
                <div
                  className={`w-2 h-10 rounded ${getSimilarityColor(corr.similarity, isDark)}`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-sm">
                    <span
                      className={`${isDark ? 'text-gray-200' : 'text-gray-800'} font-medium truncate`}
                      title={corr.framework1.name}
                    >
                      {corr.framework1.name.length > 18
                        ? corr.framework1.name.substring(0, 15) + '...'
                        : corr.framework1.name}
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
                      className={`${isDark ? 'text-gray-200' : 'text-gray-800'} font-medium truncate`}
                      title={corr.framework2.name}
                    >
                      {corr.framework2.name.length > 18
                        ? corr.framework2.name.substring(0, 15) + '...'
                        : corr.framework2.name}
                    </span>
                  </div>
                  <div className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} mt-0.5 flex items-center gap-3`}>
                    <span>{corr.sharedCategories.length} shared categories</span>
                    <span>|</span>
                    <span>{corr.framework1.controlCount + corr.framework2.controlCount} total controls</span>
                  </div>
                </div>
                <div
                  className={`text-sm font-medium px-2.5 py-1 rounded ${getSimilarityBadgeColor(corr.similarity, isDark)}`}
                >
                  {Math.round(corr.similarity * 100)}%
                </div>
              </div>
            ))}
          </div>

          {correlations.length > 10 && (
            <p className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} mt-3 text-center`}>
              Showing top 10 of {correlations.length} framework pairs
            </p>
          )}
        </>
      )}

      {/* Graph View */}
      {viewMode === 'graph' && (
        <FrameworkCorrelationGraph
          correlations={correlations}
          frameworks={data.frameworks}
          variant={variant}
        />
      )}

      {/* Heatmap View */}
      {viewMode === 'heatmap' && (
        <FrameworkCorrelationHeatmap
          correlations={correlations}
          frameworks={data.frameworks}
          variant={variant}
        />
      )}

      {/* Most Similar Highlight */}
      {summary.mostSimilar && summary.mostSimilar.similarity >= 0.5 && (
        <div className={`mt-4 p-3 rounded-lg ${isDark ? 'bg-green-900/20 border border-green-800' : 'bg-green-50 border border-green-200'}`}>
          <p className={`text-xs font-medium ${isDark ? 'text-green-400' : 'text-green-700'}`}>
            Most Similar Pair
          </p>
          <p className={`text-sm ${isDark ? 'text-green-300' : 'text-green-800'} mt-1`}>
            <span className="font-medium">{summary.mostSimilar.frameworks[0]}</span>
            {' and '}
            <span className="font-medium">{summary.mostSimilar.frameworks[1]}</span>
            {' share '}
            <span className="font-medium">{summary.mostSimilar.sharedCategories}</span>
            {' categories with '}
            <span className="font-medium">{Math.round(summary.mostSimilar.similarity * 100)}%</span>
            {' similarity'}
          </p>
        </div>
      )}
    </div>
  );
}

export default FrameworkCorrelationWidget;
