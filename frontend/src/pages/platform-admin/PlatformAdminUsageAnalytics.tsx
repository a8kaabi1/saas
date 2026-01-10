import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid, Legend, Cell } from 'recharts';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface OrgUsage {
  organizationId: string;
  organizationName: string;
  requests: number;
  creditsUsed: number;
  tokensInput: number;
  tokensOutput: number;
}

interface FeatureAdoption {
  feature: string;
  orgCount: number;
  percentage: number;
}

interface ApiPattern {
  operation: string;
  count: number;
  creditsUsed: number;
}

interface HeatmapCell {
  day: string;
  dayIndex: number;
  hour: number;
  value: number;
}

interface ActiveUsersTrend {
  date: string;
  activeUsers: number;
}

interface UsageAnalyticsData {
  period: string;
  perOrgUsage: OrgUsage[];
  featureAdoption: FeatureAdoption[];
  apiUsagePatterns: ApiPattern[];
  peakUsageHeatmap: HeatmapCell[];
  activeUsersTrend: ActiveUsersTrend[];
  summary: {
    totalOrganizations: number;
    orgsWithActivity: number;
    mostActiveOrg: OrgUsage | null;
    peakHour: { hour: number; label: string };
    peakDay: { day: number; name: string };
  };
}

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export function PlatformAdminUsageAnalytics() {
  const { token } = usePlatformAdmin();
  const [data, setData] = useState<UsageAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('30d');

  useEffect(() => {
    const fetchUsageAnalytics = async () => {
      setLoading(true);
      try {
        const response = await fetch(`${API_URL}/api/platform-admin/analytics/usage?period=${period}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const result = await response.json();
          setData(result);
        }
      } catch (error) {
        console.error('Failed to fetch usage analytics:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchUsageAnalytics();
  }, [token, period]);

  if (loading) {
    return (
      <PlatformAdminLayout>
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-700 rounded w-48"></div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-24 bg-gray-800 rounded-xl"></div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-80 bg-gray-800 rounded-xl"></div>
            ))}
          </div>
        </div>
      </PlatformAdminLayout>
    );
  }

  // Transform heatmap data for display
  const heatmapByDay = data?.peakUsageHeatmap.reduce((acc, cell) => {
    if (!acc[cell.day]) {
      acc[cell.day] = { day: cell.day, ...Array(24).fill(0).reduce((h, _, i) => ({ ...h, [`h${i}`]: 0 }), {}) };
    }
    acc[cell.day][`h${cell.hour}`] = cell.value;
    return acc;
  }, {} as Record<string, Record<string, number>>) || {};

  const heatmapRows = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => heatmapByDay[day] || { day });

  // Get max value for heatmap color scaling
  const maxHeatmapValue = Math.max(...(data?.peakUsageHeatmap.map(c => c.value) || [1]), 1);

  // Function to get heatmap cell color
  const getHeatmapColor = (value: number) => {
    if (value === 0) return 'bg-gray-800';
    const intensity = Math.min(value / maxHeatmapValue, 1);
    if (intensity < 0.2) return 'bg-indigo-900/30';
    if (intensity < 0.4) return 'bg-indigo-800/50';
    if (intensity < 0.6) return 'bg-indigo-700/70';
    if (intensity < 0.8) return 'bg-indigo-600/80';
    return 'bg-indigo-500';
  };

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Usage Analytics</h1>
            <p className="text-gray-400 mt-1">Platform usage patterns and feature adoption</p>
          </div>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-900/50 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
              <div>
                <p className="text-gray-400 text-sm">Total Organizations</p>
                <p className="text-2xl font-bold text-white">{data?.summary.totalOrganizations || 0}</p>
              </div>
            </div>
          </div>
          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-green-900/50 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="text-gray-400 text-sm">Active Organizations</p>
                <p className="text-2xl font-bold text-white">{data?.summary.orgsWithActivity || 0}</p>
              </div>
            </div>
          </div>
          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-900/50 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="text-gray-400 text-sm">Peak Hour</p>
                <p className="text-2xl font-bold text-white">{data?.summary.peakHour?.label || 'N/A'}</p>
              </div>
            </div>
          </div>
          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-purple-900/50 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <p className="text-gray-400 text-sm">Peak Day</p>
                <p className="text-2xl font-bold text-white">{data?.summary.peakDay?.name || 'N/A'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Top Row Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Per-Organization Usage */}
          <div className="bg-gray-800 rounded-xl p-5">
            <h3 className="text-lg font-semibold text-white mb-4">Per-Organization Usage</h3>
            <div className="h-80">
              {data?.perOrgUsage && data.perOrgUsage.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.perOrgUsage.slice(0, 10)} layout="vertical">
                    <XAxis type="number" tick={{ fill: '#9ca3af', fontSize: 12 }} />
                    <YAxis
                      type="category"
                      dataKey="organizationName"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                      width={120}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1f2937',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#fff',
                      }}
                      formatter={(value: number, name: string) => [
                        value.toLocaleString(),
                        name === 'creditsUsed' ? 'Credits Used' : name === 'requests' ? 'Requests' : name
                      ]}
                    />
                    <Legend />
                    <Bar dataKey="creditsUsed" fill="#6366f1" name="Credits Used" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                  <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  <p>No usage data available</p>
                </div>
              )}
            </div>
          </div>

          {/* Feature Adoption */}
          <div className="bg-gray-800 rounded-xl p-5">
            <h3 className="text-lg font-semibold text-white mb-4">Feature Adoption</h3>
            <div className="h-80">
              {data?.featureAdoption && data.featureAdoption.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.featureAdoption}>
                    <XAxis dataKey="feature" tick={{ fill: '#9ca3af', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#9ca3af', fontSize: 12 }} domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1f2937',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#fff',
                      }}
                      formatter={(value: number) => [`${value}%`, 'Adoption Rate']}
                    />
                    <Bar dataKey="percentage" radius={[4, 4, 0, 0]}>
                      {data.featureAdoption.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                  <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p>No adoption data available</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Middle Row Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* API Usage Patterns */}
          <div className="bg-gray-800 rounded-xl p-5">
            <h3 className="text-lg font-semibold text-white mb-4">API Usage Patterns</h3>
            <div className="h-64">
              {data?.apiUsagePatterns && data.apiUsagePatterns.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.apiUsagePatterns}>
                    <XAxis dataKey="operation" tick={{ fill: '#9ca3af', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#9ca3af', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1f2937',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#fff',
                      }}
                    />
                    <Legend />
                    <Bar dataKey="count" fill="#10b981" name="Request Count" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                  <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p>No API usage data available</p>
                </div>
              )}
            </div>
          </div>

          {/* Active Users Trend */}
          <div className="bg-gray-800 rounded-xl p-5">
            <h3 className="text-lg font-semibold text-white mb-4">Active Users Trend</h3>
            <div className="h-64">
              {data?.activeUsersTrend && data.activeUsersTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.activeUsersTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                      tickFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    />
                    <YAxis tick={{ fill: '#9ca3af', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1f2937',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#fff',
                      }}
                      labelFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                    />
                    <Line
                      type="monotone"
                      dataKey="activeUsers"
                      stroke="#8b5cf6"
                      strokeWidth={2}
                      dot={{ fill: '#8b5cf6', strokeWidth: 2 }}
                      name="Active Users"
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                  <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                  <p>No active user data available</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Peak Usage Heatmap */}
        <div className="bg-gray-800 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-white mb-4">Peak Usage Heatmap</h3>
          <p className="text-gray-400 text-sm mb-4">AI credits usage by day of week and hour (darker = more usage)</p>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="px-2 py-1 text-xs text-gray-400 font-normal">Day</th>
                  {Array.from({ length: 24 }, (_, i) => (
                    <th key={i} className="px-1 py-1 text-xs text-gray-400 font-normal">
                      {i === 0 ? '12a' : i < 12 ? `${i}a` : i === 12 ? '12p' : `${i - 12}p`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heatmapRows.map((row) => (
                  <tr key={row.day}>
                    <td className="px-2 py-1 text-sm text-gray-300 font-medium">{row.day}</td>
                    {Array.from({ length: 24 }, (_, i) => {
                      const value = (row as any)[`h${i}`] || 0;
                      return (
                        <td key={i} className="px-0.5 py-0.5">
                          <div
                            className={`w-6 h-6 rounded ${getHeatmapColor(value)} hover:ring-2 hover:ring-indigo-400 cursor-default transition-all`}
                            title={`${row.day} ${i}:00 - ${value} credits`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-gray-400">
            <span>Less</span>
            <div className="flex gap-1">
              <div className="w-4 h-4 rounded bg-gray-800"></div>
              <div className="w-4 h-4 rounded bg-indigo-900/30"></div>
              <div className="w-4 h-4 rounded bg-indigo-800/50"></div>
              <div className="w-4 h-4 rounded bg-indigo-700/70"></div>
              <div className="w-4 h-4 rounded bg-indigo-600/80"></div>
              <div className="w-4 h-4 rounded bg-indigo-500"></div>
            </div>
            <span>More</span>
          </div>
        </div>

        {/* Top Organizations Table */}
        <div className="bg-gray-800 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-white mb-4">Top Organizations by Usage</h3>
          {data?.perOrgUsage && data.perOrgUsage.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">Organization</th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">Requests</th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">Credits Used</th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">Input Tokens</th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">Output Tokens</th>
                  </tr>
                </thead>
                <tbody>
                  {data.perOrgUsage.slice(0, 10).map((org, index) => (
                    <tr key={org.organizationId} className="border-b border-gray-700/50 hover:bg-gray-700/30">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center text-xs text-white font-medium">
                            {index + 1}
                          </span>
                          <span className="text-white">{org.organizationName}</span>
                        </div>
                      </td>
                      <td className="text-right py-3 px-4 text-gray-300">{org.requests.toLocaleString()}</td>
                      <td className="text-right py-3 px-4 text-gray-300">{org.creditsUsed.toLocaleString()}</td>
                      <td className="text-right py-3 px-4 text-gray-300">{(org.tokensInput / 1000).toFixed(1)}K</td>
                      <td className="text-right py-3 px-4 text-gray-300">{(org.tokensOutput / 1000).toFixed(1)}K</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-gray-400">
              <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              <p>No organization usage data available</p>
            </div>
          )}
        </div>
      </div>
    </PlatformAdminLayout>
  );
}
