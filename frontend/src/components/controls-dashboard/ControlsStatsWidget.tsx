import type { ControlsDashboardStats } from '../../types/controlsDashboard';

interface ControlsStatsWidgetProps {
  stats: ControlsDashboardStats | null;
  loading: boolean;
  variant?: 'light' | 'dark';
}

export function ControlsStatsWidget({ stats, loading, variant = 'light' }: ControlsStatsWidgetProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-4`}
          >
            <div className={`h-4 w-24 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-2`} />
            <div className={`h-8 w-16 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse`} />
          </div>
        ))}
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Frameworks',
      value: stats?.frameworks.total ?? 0,
      subValue: stats?.frameworks.active !== undefined
        ? `${stats.frameworks.active} active`
        : undefined,
      color: 'text-indigo-600',
      bgColor: isDark ? 'bg-indigo-900/20' : 'bg-indigo-50',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
      ),
    },
    {
      label: 'Total Controls',
      value: stats?.controls.total ?? 0,
      subValue: stats?.controls.thisMonth !== undefined
        ? `+${stats.controls.thisMonth} this month`
        : undefined,
      color: 'text-blue-600',
      bgColor: isDark ? 'bg-blue-900/20' : 'bg-blue-50',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
      ),
    },
    {
      label: 'Pending Review',
      value: stats?.extraction.pending ?? 0,
      subValue: stats?.extraction.total !== undefined
        ? `of ${stats.extraction.total} extracted`
        : undefined,
      color: 'text-amber-600',
      bgColor: isDark ? 'bg-amber-900/20' : 'bg-amber-50',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      label: 'Avg Confidence',
      value: `${Math.round((stats?.extraction.avgConfidence ?? 0) * 100)}%`,
      subValue: 'extraction accuracy',
      color: 'text-green-600',
      bgColor: isDark ? 'bg-green-900/20' : 'bg-green-50',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      label: 'Documents',
      value: stats?.documents.total ?? 0,
      subValue: `${stats?.documents.successRate ?? 0}% success rate`,
      color: 'text-purple-600',
      bgColor: isDark ? 'bg-purple-900/20' : 'bg-purple-50',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
    {
      label: 'Approved',
      value: stats?.extraction.approved ?? 0,
      subValue: stats?.extraction.rejected !== undefined
        ? `${stats.extraction.rejected} rejected`
        : undefined,
      color: 'text-teal-600',
      bgColor: isDark ? 'bg-teal-900/20' : 'bg-teal-50',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      ),
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
      {statCards.map((card, index) => (
        <div
          key={index}
          className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-4`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'} uppercase tracking-wide`}>
              {card.label}
            </span>
            <div className={`p-1.5 rounded-lg ${card.bgColor} ${card.color}`}>
              {card.icon}
            </div>
          </div>
          <div className={`text-2xl font-bold ${card.color}`}>
            {card.value}
          </div>
          {card.subValue && (
            <p className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} mt-1`}>
              {card.subValue}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

export default ControlsStatsWidget;
