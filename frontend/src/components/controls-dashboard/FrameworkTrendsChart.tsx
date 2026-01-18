import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import type { FrameworkTrend } from '../../types/controlsDashboard';

interface FrameworkTrendsChartProps {
  trends: FrameworkTrend[] | null;
  loading: boolean;
  variant?: 'light' | 'dark';
  period?: string;
  onPeriodChange?: (period: string) => void;
}

export function FrameworkTrendsChart({
  trends,
  loading,
  variant = 'light',
  period = '30d',
  onPeriodChange,
}: FrameworkTrendsChartProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-48 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className={`h-64 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded animate-pulse`} />
      </div>
    );
  }

  const data = trends || [];

  // Aggregate by week for better visualization
  const aggregatedData: { date: string; frameworksCreated: number; controlsAdded: number }[] = [];
  let weekData = { date: '', frameworksCreated: 0, controlsAdded: 0 };
  let weekCount = 0;

  data.forEach((item, index) => {
    weekData.frameworksCreated += item.frameworksCreated;
    weekData.controlsAdded += item.controlsAdded;
    weekCount++;

    if (weekCount === 7 || index === data.length - 1) {
      const date = new Date(item.date);
      weekData.date = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      aggregatedData.push({ ...weekData });
      weekData = { date: '', frameworksCreated: 0, controlsAdded: 0 };
      weekCount = 0;
    }
  });

  const displayData = period === '7d' ? data.map(d => ({
    ...d,
    date: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  })) : aggregatedData;

  if (displayData.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Framework Creation Trends
        </h3>
        <div className="flex items-center justify-center h-64">
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            No trend data available
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>
            Framework Creation Trends
          </h3>
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            Frameworks and controls added over time
          </p>
        </div>
        {onPeriodChange && (
          <select
            value={period}
            onChange={(e) => onPeriodChange(e.target.value)}
            className={`text-sm rounded-md border px-3 py-1.5 ${
              isDark
                ? 'bg-gray-700 border-gray-600 text-gray-300'
                : 'bg-white border-gray-300 text-gray-700'
            }`}
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        )}
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={displayData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#374151' : '#e5e7eb'} />
            <XAxis
              dataKey="date"
              tick={{ fill: isDark ? '#9ca3af' : '#6b7280', fontSize: 11 }}
              axisLine={{ stroke: isDark ? '#4b5563' : '#d1d5db' }}
            />
            <YAxis
              tick={{ fill: isDark ? '#9ca3af' : '#6b7280', fontSize: 12 }}
              axisLine={{ stroke: isDark ? '#4b5563' : '#d1d5db' }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#1f2937' : '#ffffff',
                border: `1px solid ${isDark ? '#374151' : '#e5e7eb'}`,
                borderRadius: '8px',
                color: isDark ? '#f3f4f6' : '#1f2937',
              }}
            />
            <Legend
              formatter={(value) => (
                <span style={{ color: isDark ? '#9ca3af' : '#4b5563', fontSize: '12px' }}>
                  {value}
                </span>
              )}
            />
            <Line
              type="monotone"
              dataKey="frameworksCreated"
              name="Frameworks"
              stroke="#6366f1"
              strokeWidth={2}
              dot={{ fill: '#6366f1', r: 3 }}
              activeDot={{ r: 5 }}
            />
            <Line
              type="monotone"
              dataKey="controlsAdded"
              name="Controls"
              stroke="#22c55e"
              strokeWidth={2}
              dot={{ fill: '#22c55e', r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default FrameworkTrendsChart;
