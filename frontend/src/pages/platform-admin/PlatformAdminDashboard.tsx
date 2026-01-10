import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface DashboardData {
  overview: {
    totalOrganizations: number;
    totalUsers: number;
    activeSubscriptions: number;
    trialSubscriptions: number;
    totalAudits: number;
    completedAudits: number;
    totalRevenue: number;
    newOrgsThisMonth: number;
    newUsersThisMonth: number;
    trialConversionRate: string;
  };
  charts: {
    userGrowth: Array<{ date: string; count: number }>;
    revenueByMonth: Array<{ month: string; total: number }>;
  };
  recentOrganizations: Array<{
    id: string;
    name: string;
    createdAt: string;
    status: string;
    package: string;
    userCount: number;
  }>;
}

export function PlatformAdminDashboard() {
  const { token } = usePlatformAdmin();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const response = await fetch(`${API_URL}/api/platform-admin/dashboard`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const result = await response.json();
          setData(result);
        }
      } catch (error) {
        console.error('Failed to fetch dashboard:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, [token]);

  if (loading) {
    return (
      <PlatformAdminLayout>
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-700 rounded w-48"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="h-32 bg-gray-800 rounded-xl"></div>
            ))}
          </div>
        </div>
      </PlatformAdminLayout>
    );
  }

  const stats = [
    { label: 'Total Organizations', value: data?.overview.totalOrganizations || 0, color: 'bg-indigo-500' },
    { label: 'Total Users', value: data?.overview.totalUsers || 0, color: 'bg-blue-500' },
    { label: 'Active Subscriptions', value: data?.overview.activeSubscriptions || 0, color: 'bg-green-500' },
    { label: 'Trial Subscriptions', value: data?.overview.trialSubscriptions || 0, color: 'bg-yellow-500' },
    { label: 'Total Audits', value: data?.overview.totalAudits || 0, color: 'bg-purple-500' },
    { label: 'Completed Audits', value: data?.overview.completedAudits || 0, color: 'bg-pink-500' },
    { label: 'Total Revenue', value: `$${(data?.overview.totalRevenue || 0).toLocaleString()}`, color: 'bg-emerald-500' },
    { label: 'Trial Conversion', value: data?.overview.trialConversionRate || '0%', color: 'bg-orange-500' },
  ];

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">Dashboard Overview</h1>
          <div className="text-sm text-gray-400">
            Last updated: {new Date().toLocaleString()}
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat, index) => (
            <div key={index} className="bg-gray-800 rounded-xl p-5">
              <div className="flex items-center gap-3">
                <div className={`w-2 h-10 ${stat.color} rounded-full`}></div>
                <div>
                  <p className="text-gray-400 text-sm">{stat.label}</p>
                  <p className="text-2xl font-bold text-white">{stat.value}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Growth Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">New This Month</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gray-700/50 rounded-lg p-4">
                <p className="text-3xl font-bold text-indigo-400">{data?.overview.newOrgsThisMonth || 0}</p>
                <p className="text-gray-400 text-sm">Organizations</p>
              </div>
              <div className="bg-gray-700/50 rounded-lg p-4">
                <p className="text-3xl font-bold text-blue-400">{data?.overview.newUsersThisMonth || 0}</p>
                <p className="text-gray-400 text-sm">Users</p>
              </div>
            </div>
          </div>

          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Audit Progress</h3>
            </div>
            <div className="relative pt-1">
              <div className="flex mb-2 items-center justify-between">
                <div className="text-gray-400 text-sm">
                  {data?.overview.completedAudits || 0} / {data?.overview.totalAudits || 0} completed
                </div>
                <div className="text-right">
                  <span className="text-sm font-semibold text-green-400">
                    {data?.overview.totalAudits
                      ? Math.round((data.overview.completedAudits / data.overview.totalAudits) * 100)
                      : 0}%
                  </span>
                </div>
              </div>
              <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-green-500 to-emerald-400 rounded-full transition-all"
                  style={{
                    width: `${data?.overview.totalAudits
                      ? (data.overview.completedAudits / data.overview.totalAudits) * 100
                      : 0}%`
                  }}
                ></div>
              </div>
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* User Growth Chart */}
          <div className="bg-gray-800 rounded-xl p-5">
            <h3 className="text-lg font-semibold text-white mb-4">User Growth (30 Days)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.charts.userGrowth || []}>
                  <defs>
                    <linearGradient id="userGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="date"
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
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
                    labelFormatter={(value) => new Date(value).toLocaleDateString()}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fill="url(#userGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Revenue Chart */}
          <div className="bg-gray-800 rounded-xl p-5">
            <h3 className="text-lg font-semibold text-white mb-4">Monthly Revenue</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.charts.revenueByMonth || []}>
                  <XAxis
                    dataKey="month"
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    tickFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'short' })}
                  />
                  <YAxis
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    tickFormatter={(value) => `$${value}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1f2937',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#fff',
                    }}
                    formatter={(value: number) => [`$${value.toLocaleString()}`, 'Revenue']}
                    labelFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  />
                  <Bar dataKey="total" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Recent Organizations */}
        <div className="bg-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white">Recent Organizations</h3>
            <Link
              to="/platform-admin/organizations"
              className="text-sm text-indigo-400 hover:text-indigo-300"
            >
              View all
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-gray-400 text-sm border-b border-gray-700">
                  <th className="pb-3 font-medium">Organization</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Package</th>
                  <th className="pb-3 font-medium">Users</th>
                  <th className="pb-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {data?.recentOrganizations.map((org) => (
                  <tr key={org.id} className="border-b border-gray-700/50 hover:bg-gray-700/30">
                    <td className="py-3">
                      <Link
                        to={`/platform-admin/organizations/${org.id}`}
                        className="text-white hover:text-indigo-400"
                      >
                        {org.name}
                      </Link>
                    </td>
                    <td className="py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        org.status === 'active' ? 'bg-green-900/50 text-green-400' :
                        org.status === 'trial' ? 'bg-yellow-900/50 text-yellow-400' :
                        'bg-gray-700 text-gray-400'
                      }`}>
                        {org.status}
                      </span>
                    </td>
                    <td className="py-3 text-gray-300">{org.package}</td>
                    <td className="py-3 text-gray-300">{org.userCount}</td>
                    <td className="py-3 text-gray-400 text-sm">
                      {new Date(org.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PlatformAdminLayout>
  );
}
