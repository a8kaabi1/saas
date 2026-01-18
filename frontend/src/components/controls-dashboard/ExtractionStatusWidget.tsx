import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import type { ControlsDashboardStats } from '../../types/controlsDashboard';

interface ExtractionStatusWidgetProps {
  stats: ControlsDashboardStats | null;
  loading: boolean;
  variant?: 'light' | 'dark';
}

const STATUS_CONFIG = {
  pending: { color: '#f59e0b', label: 'Pending Review' },
  approved: { color: '#22c55e', label: 'Approved' },
  rejected: { color: '#ef4444', label: 'Rejected' },
};

export function ExtractionStatusWidget({ stats, loading, variant = 'light' }: ExtractionStatusWidgetProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-40 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className={`h-48 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded-full mx-auto w-48 animate-pulse`} />
      </div>
    );
  }

  const extraction = stats?.extraction;
  const total = extraction ? extraction.pending + extraction.approved + extraction.rejected : 0;

  const data = [
    { name: 'Pending Review', value: extraction?.pending ?? 0, color: STATUS_CONFIG.pending.color },
    { name: 'Approved', value: extraction?.approved ?? 0, color: STATUS_CONFIG.approved.color },
    { name: 'Rejected', value: extraction?.rejected ?? 0, color: STATUS_CONFIG.rejected.color },
  ].filter(d => d.value > 0);

  if (data.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Extraction Status
        </h3>
        <div className="flex items-center justify-center h-48">
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            No extracted controls yet
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-2`}>
        Extraction Status
      </h3>
      <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'} mb-4`}>
        {total} total extracted controls
      </p>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={70}
              paddingAngle={2}
              dataKey="value"
              label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              labelLine={false}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#1f2937' : '#ffffff',
                border: `1px solid ${isDark ? '#374151' : '#e5e7eb'}`,
                borderRadius: '8px',
                color: isDark ? '#f3f4f6' : '#1f2937',
              }}
              formatter={(value: number) => [`${value} controls`, '']}
            />
            <Legend
              verticalAlign="bottom"
              height={36}
              formatter={(value) => (
                <span style={{ color: isDark ? '#9ca3af' : '#4b5563', fontSize: '12px' }}>
                  {value}
                </span>
              )}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-gray-700/50">
        <div className="text-center">
          <div className="text-amber-500 text-lg font-bold">{extraction?.pending ?? 0}</div>
          <div className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Pending</div>
        </div>
        <div className="text-center">
          <div className="text-green-500 text-lg font-bold">{extraction?.approved ?? 0}</div>
          <div className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Approved</div>
        </div>
        <div className="text-center">
          <div className="text-red-500 text-lg font-bold">{extraction?.rejected ?? 0}</div>
          <div className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Rejected</div>
        </div>
      </div>
    </div>
  );
}

export default ExtractionStatusWidget;
