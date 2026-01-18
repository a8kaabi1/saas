import type { ActivityItem } from '../../types/controlsDashboard';

interface RecentActivityWidgetProps {
  activities: ActivityItem[] | null;
  loading: boolean;
  variant?: 'light' | 'dark';
}

const ACTIVITY_CONFIG: Record<string, { icon: JSX.Element; color: string; bgColor: string }> = {
  framework_created: {
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
      />
    ),
    color: 'text-indigo-500',
    bgColor: 'bg-indigo-100 dark:bg-indigo-900/30',
  },
  document_uploaded: {
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
      />
    ),
    color: 'text-blue-500',
    bgColor: 'bg-blue-100 dark:bg-blue-900/30',
  },
  control_extracted: {
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
      />
    ),
    color: 'text-green-500',
    bgColor: 'bg-green-100 dark:bg-green-900/30',
  },
  framework_generation: {
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M13 10V3L4 14h7v7l9-11h-7z"
      />
    ),
    color: 'text-purple-500',
    bgColor: 'bg-purple-100 dark:bg-purple-900/30',
  },
};

function formatRelativeTime(timestamp: string): string {
  const now = new Date();
  const date = new Date(timestamp);
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export function RecentActivityWidget({
  activities,
  loading,
  variant = 'light',
}: RecentActivityWidgetProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-36 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className="space-y-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-start gap-3">
              <div className={`w-8 h-8 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded-full animate-pulse`} />
              <div className="flex-1">
                <div className={`h-4 w-full ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-2`} />
                <div className={`h-3 w-20 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const activityList = activities || [];

  if (activityList.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Recent Activity
        </h3>
        <div className="flex flex-col items-center justify-center h-32">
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
              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            No recent activity
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
        Recent Activity
      </h3>

      <div className="relative">
        {/* Timeline line */}
        <div
          className={`absolute left-4 top-0 bottom-0 w-0.5 ${isDark ? 'bg-gray-700' : 'bg-gray-200'}`}
          style={{ transform: 'translateX(-50%)' }}
        />

        <div className="space-y-4 max-h-96 overflow-y-auto">
          {activityList.map((activity, index) => {
            const config = ACTIVITY_CONFIG[activity.type] || ACTIVITY_CONFIG.document_uploaded;

            return (
              <div key={index} className="relative flex items-start gap-3 pl-8">
                {/* Timeline dot */}
                <div
                  className={`absolute left-0 w-8 h-8 rounded-full flex items-center justify-center ${
                    isDark ? config.bgColor.replace('dark:', '') : config.bgColor.split(' ')[0]
                  }`}
                  style={{ transform: 'translateX(-50%)', left: '16px' }}
                >
                  <svg
                    className={`w-4 h-4 ${config.color}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    {config.icon}
                  </svg>
                </div>

                <div className="flex-1 min-w-0 pt-1">
                  <p className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    {activity.description}
                  </p>
                  <p className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} mt-0.5`}>
                    {formatRelativeTime(activity.timestamp)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default RecentActivityWidget;
