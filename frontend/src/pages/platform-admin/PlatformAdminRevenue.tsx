import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

interface MRRHistory {
  month: string;
  mrr: number;
  subscriptions: number;
}

interface ChurnHistory {
  month: string;
  rate: number;
  churned: number;
  total: number;
}

interface RevenueByPackage {
  packageId: string;
  name: string;
  mrr: number;
  count: number;
}

interface Projection {
  month: string;
  projectedMRR: number;
  projectedARR: number;
}

interface RevenueData {
  mrr: {
    current: number;
    lastMonth: number;
    growthRate: number;
    history: MRRHistory[];
  };
  arr: {
    current: number;
    projected: number;
  };
  churn: {
    currentRate: number;
    history: ChurnHistory[];
  };
  revenueByPackage: RevenueByPackage[];
  projections: Projection[];
  invoices: {
    yearlyTotal: number;
    yearlyCount: number;
    monthlyTotal: number;
    monthlyCount: number;
  };
  metrics: {
    activeSubscriptions: number;
    avgMRRPerCustomer: number;
    estimatedLTV: number;
    avgCustomerLifetimeMonths: number;
    trialConversionRate: number;
  };
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export default function PlatformAdminRevenue() {
  const navigate = useNavigate();
  const { token } = usePlatformAdmin();
  const [data, setData] = useState<RevenueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getAuthHeaders = () => {
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  };

  useEffect(() => {
    if (token) {
      fetchRevenueData();
    }
  }, [token]);

  const fetchRevenueData = async () => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/analytics/revenue`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        if (response.status === 401) {
          navigate('/platform-admin/login');
          return;
        }
        throw new Error('Failed to fetch revenue data');
      }

      const result = await response.json();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatMonthLabel = (month: string) => {
    const date = new Date(month + '-01');
    return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
  };

  if (loading) {
    return (
      <PlatformAdminLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        </div>
      </PlatformAdminLayout>
    );
  }

  if (error) {
    return (
      <PlatformAdminLayout>
        <div className="bg-red-900/50 border border-red-700 rounded-lg p-4 text-red-300">
          {error}
        </div>
      </PlatformAdminLayout>
    );
  }

  if (!data) {
    return (
      <PlatformAdminLayout>
        <div className="text-gray-400">No data available</div>
      </PlatformAdminLayout>
    );
  }

  const maxMRR = Math.max(...data.mrr.history.map(h => h.mrr), 1);
  const maxChurn = Math.max(...data.churn.history.map(h => h.rate), 5);

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Revenue Analytics</h1>
            <p className="text-gray-400 mt-1">Track MRR, churn, and revenue metrics</p>
          </div>
        <button
          onClick={fetchRevenueData}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">Monthly Recurring Revenue</p>
              <p className="text-3xl font-bold text-white mt-1">
                {formatCurrency(data.mrr.current)}
              </p>
              <div className={`flex items-center gap-1 mt-2 text-sm ${
                data.mrr.growthRate >= 0 ? 'text-green-600' : 'text-red-600'
              }`}>
                <svg className={`w-4 h-4 ${data.mrr.growthRate < 0 ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                </svg>
                {Math.abs(data.mrr.growthRate).toFixed(1)}% vs last month
              </div>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">Annual Recurring Revenue</p>
              <p className="text-3xl font-bold text-white mt-1">
                {formatCurrency(data.arr.current)}
              </p>
              <p className="text-sm text-gray-400 mt-2">
                Projected: {formatCurrency(data.arr.projected)}
              </p>
            </div>
            <div className="p-3 bg-blue-100 rounded-lg">
              <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">Churn Rate (Avg)</p>
              <p className="text-3xl font-bold text-white mt-1">
                {data.churn.currentRate.toFixed(1)}%
              </p>
              <p className="text-sm text-gray-400 mt-2">
                {data.metrics.activeSubscriptions} active subs
              </p>
            </div>
            <div className={`p-3 rounded-lg ${
              data.churn.currentRate < 5 ? 'bg-green-100' : data.churn.currentRate < 10 ? 'bg-yellow-100' : 'bg-red-100'
            }`}>
              <svg className={`w-6 h-6 ${
                data.churn.currentRate < 5 ? 'text-green-600' : data.churn.currentRate < 10 ? 'text-yellow-600' : 'text-red-600'
              }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">Estimated LTV</p>
              <p className="text-3xl font-bold text-white mt-1">
                {formatCurrency(data.metrics.estimatedLTV)}
              </p>
              <p className="text-sm text-gray-400 mt-2">
                {data.metrics.avgCustomerLifetimeMonths} mo avg lifetime
              </p>
            </div>
            <div className="p-3 bg-purple-100 rounded-lg">
              <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* MRR Chart */}
      <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
        <h2 className="text-lg font-semibold text-white mb-4">MRR Trend (Last 12 Months)</h2>
        <div className="h-64 flex items-end gap-2">
          {data.mrr.history.map((h, index) => (
            <div key={h.month} className="flex-1 flex flex-col items-center">
              <div className="w-full relative group">
                <div
                  className="w-full bg-green-500 rounded-t transition-all hover:bg-green-600"
                  style={{
                    height: `${Math.max((h.mrr / maxMRR) * 200, 4)}px`,
                  }}
                />
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-gray-900 text-white text-xs py-1 px-2 rounded whitespace-nowrap z-10">
                  {formatCurrency(h.mrr)} ({h.subscriptions} subs)
                </div>
              </div>
              <span className="text-xs text-gray-400 mt-2 rotate-45 origin-top-left">
                {formatMonthLabel(h.month)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue by Package */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Revenue by Package</h2>
          {data.revenueByPackage.length > 0 ? (
            <div className="space-y-4">
              {data.revenueByPackage.sort((a, b) => b.mrr - a.mrr).map((pkg) => {
                const percentage = (pkg.mrr / data.mrr.current) * 100;
                return (
                  <div key={pkg.packageId} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white">{pkg.name}</span>
                      <div className="text-right">
                        <span className="font-semibold text-white">{formatCurrency(pkg.mrr)}</span>
                        <span className="text-gray-400 text-sm ml-2">({pkg.count} subs)</span>
                      </div>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2.5">
                      <div
                        className="bg-blue-600 h-2.5 rounded-full transition-all"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-400 text-right">{percentage.toFixed(1)}% of MRR</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-400">
              <svg className="w-12 h-12 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <p>No active subscriptions</p>
            </div>
          )}
        </div>

        {/* Churn Rate Chart */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Churn Rate (Last 6 Months)</h2>
          <div className="h-48 flex items-end gap-4">
            {data.churn.history.map((c) => (
              <div key={c.month} className="flex-1 flex flex-col items-center">
                <div className="w-full relative group">
                  <div
                    className={`w-full rounded-t transition-all ${
                      c.rate < 5 ? 'bg-green-500 hover:bg-green-600' :
                      c.rate < 10 ? 'bg-yellow-500 hover:bg-yellow-600' :
                      'bg-red-500 hover:bg-red-600'
                    }`}
                    style={{
                      height: `${Math.max((c.rate / maxChurn) * 150, 4)}px`,
                    }}
                  />
                  <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-gray-900 text-white text-xs py-1 px-2 rounded whitespace-nowrap z-10">
                    {c.rate.toFixed(1)}% ({c.churned} of {c.total})
                  </div>
                </div>
                <span className="text-xs text-gray-400 mt-2">
                  {formatMonthLabel(c.month)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Growth Projections */}
      <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
        <h2 className="text-lg font-semibold text-white mb-4">Growth Projections (Next 6 Months)</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 font-medium text-gray-400">Month</th>
                <th className="text-right py-3 px-4 font-medium text-gray-400">Projected MRR</th>
                <th className="text-right py-3 px-4 font-medium text-gray-400">Projected ARR</th>
                <th className="text-right py-3 px-4 font-medium text-gray-400">Growth</th>
              </tr>
            </thead>
            <tbody>
              {data.projections.map((p, index) => {
                const prevMRR = index === 0 ? data.mrr.current : data.projections[index - 1].projectedMRR;
                const growth = ((p.projectedMRR - prevMRR) / prevMRR) * 100;
                return (
                  <tr key={p.month} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 font-medium text-white">
                      {formatMonthLabel(p.month)}
                    </td>
                    <td className="py-3 px-4 text-right text-white">
                      {formatCurrency(p.projectedMRR)}
                    </td>
                    <td className="py-3 px-4 text-right text-white">
                      {formatCurrency(p.projectedARR)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-green-600">+{growth.toFixed(1)}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Additional Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <p className="text-sm text-gray-400">Avg MRR per Customer</p>
          <p className="text-2xl font-bold text-white mt-1">
            {formatCurrency(data.metrics.avgMRRPerCustomer)}
          </p>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <p className="text-sm text-gray-400">Trial Conversion Rate</p>
          <p className="text-2xl font-bold text-white mt-1">
            {data.metrics.trialConversionRate.toFixed(1)}%
          </p>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <p className="text-sm text-gray-400">Monthly Invoices</p>
          <p className="text-2xl font-bold text-white mt-1">
            {formatCurrency(data.invoices.monthlyTotal)}
          </p>
          <p className="text-sm text-gray-400">{data.invoices.monthlyCount} invoices</p>
        </div>

        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
          <p className="text-sm text-gray-400">Yearly Revenue</p>
          <p className="text-2xl font-bold text-white mt-1">
            {formatCurrency(data.invoices.yearlyTotal)}
          </p>
          <p className="text-sm text-gray-400">{data.invoices.yearlyCount} invoices</p>
        </div>
      </div>
      </div>
    </PlatformAdminLayout>
  );
}
