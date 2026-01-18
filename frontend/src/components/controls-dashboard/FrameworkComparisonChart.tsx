import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import type { FrameworkSummary } from '../../types/controlsDashboard';

interface FrameworkComparisonChartProps {
  frameworks: FrameworkSummary[] | null;
  loading: boolean;
  variant?: 'light' | 'dark';
}

const COLORS = [
  '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899',
  '#f43f5e', '#f97316', '#eab308', '#84cc16', '#22c55e',
  '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6',
];

export function FrameworkComparisonChart({ frameworks, loading, variant = 'light' }: FrameworkComparisonChartProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-48 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className={`h-64 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded animate-pulse`} />
      </div>
    );
  }

  const data = (frameworks || [])
    .map(f => ({
      name: f.name.length > 20 ? f.name.substring(0, 17) + '...' : f.name,
      fullName: f.name,
      controls: f.controlCount,
      isActive: f.isActive,
    }))
    .sort((a, b) => b.controls - a.controls)
    .slice(0, 10);

  if (data.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Framework Comparison
        </h3>
        <div className="flex items-center justify-center h-64">
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            No frameworks available
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
        Framework Comparison
      </h3>
      <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'} mb-4`}>
        Controls per framework (top 10)
      </p>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#374151' : '#e5e7eb'} />
            <XAxis
              type="number"
              tick={{ fill: isDark ? '#9ca3af' : '#6b7280', fontSize: 12 }}
              axisLine={{ stroke: isDark ? '#4b5563' : '#d1d5db' }}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fill: isDark ? '#9ca3af' : '#6b7280', fontSize: 11 }}
              axisLine={{ stroke: isDark ? '#4b5563' : '#d1d5db' }}
              width={120}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#1f2937' : '#ffffff',
                border: `1px solid ${isDark ? '#374151' : '#e5e7eb'}`,
                borderRadius: '8px',
                color: isDark ? '#f3f4f6' : '#1f2937',
              }}
              formatter={(value: number) => [`${value} controls`, 'Controls']}
            />
            <Bar dataKey="controls" radius={[0, 4, 4, 0]}>
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.isActive ? COLORS[index % COLORS.length] : '#9ca3af'}
                  opacity={entry.isActive ? 1 : 0.5}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default FrameworkComparisonChart;
