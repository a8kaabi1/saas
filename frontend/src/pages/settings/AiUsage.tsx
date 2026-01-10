import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface AiCreditsBalance {
  balance: number;
  isUnlimited: boolean;
  package: {
    name: string;
    monthlyCredits: number;
    enabledFeatures: string[];
  };
}

interface UsageSummary {
  period: string;
  totalCreditsUsed: number;
  totalCostUsd: number;
  usageByFeature: Record<string, { credits: number; cost: number; count: number }>;
  usageByModel: Record<string, { credits: number; cost: number; count: number }>;
  usageByDay: Array<{ date: string; credits: number; count: number }>;
}

interface UsageRecord {
  id: string;
  feature: string;
  model: string;
  tokensInput: number;
  tokensOutput: number;
  creditsUsed: number;
  costUsd: number;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
  };
}

interface Transaction {
  id: string;
  type: 'usage' | 'purchase' | 'grant' | 'reset' | 'refund' | 'adjustment';
  credits: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
  } | null;
}

type TabType = 'overview' | 'history' | 'transactions';
type PeriodType = '7d' | '30d' | '90d';

export function AiUsage() {
  const { token, user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [period, setPeriod] = useState<PeriodType>('30d');
  const [balance, setBalance] = useState<AiCreditsBalance | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [usageRecords, setUsageRecords] = useState<UsageRecord[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check if user is admin
  const isAdmin = user?.role === 'org_admin';

  // Fetch balance and usage summary
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const [balanceRes, usageRes] = await Promise.all([
          fetch(`${API_URL}/api/ai-credits/balance`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/api/ai-credits/usage?period=${period}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        if (!balanceRes.ok || !usageRes.ok) {
          throw new Error('Failed to fetch AI usage data');
        }

        const balanceData = await balanceRes.json();
        const usageData = await usageRes.json();

        setBalance(balanceData);
        setUsage(usageData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [token, period]);

  // Fetch usage records when history tab is active
  useEffect(() => {
    if (activeTab !== 'history') return;

    const fetchRecords = async () => {
      setLoadingRecords(true);
      try {
        const res = await fetch(`${API_URL}/api/ai-credits/usage?period=${period}&detailed=true`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setUsageRecords(data.records || []);
        }
      } catch (err) {
        console.error('Failed to fetch usage records:', err);
      } finally {
        setLoadingRecords(false);
      }
    };

    fetchRecords();
  }, [token, activeTab, period]);

  // Fetch transactions when transactions tab is active
  useEffect(() => {
    if (activeTab !== 'transactions') return;

    const fetchTransactions = async () => {
      setLoadingTransactions(true);
      try {
        const res = await fetch(`${API_URL}/api/ai-credits/transactions?limit=50`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setTransactions(data.transactions || []);
        }
      } catch (err) {
        console.error('Failed to fetch transactions:', err);
      } finally {
        setLoadingTransactions(false);
      }
    };

    fetchTransactions();
  }, [token, activeTab]);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatFeature = (feature: string) => {
    return feature.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  };

  const getTransactionTypeColor = (type: Transaction['type']) => {
    switch (type) {
      case 'usage':
        return 'text-red-600 bg-red-50';
      case 'purchase':
        return 'text-green-600 bg-green-50';
      case 'grant':
        return 'text-blue-600 bg-blue-50';
      case 'reset':
        return 'text-purple-600 bg-purple-50';
      case 'refund':
        return 'text-teal-600 bg-teal-50';
      case 'adjustment':
        return 'text-gray-600 bg-gray-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  const usagePercent = balance?.isUnlimited
    ? 0
    : balance?.package.monthlyCredits
      ? Math.round(((balance.package.monthlyCredits - balance.balance) / balance.package.monthlyCredits) * 100)
      : 0;

  const isLowCredits = !balance?.isUnlimited && balance && balance.balance < balance.package.monthlyCredits * 0.2;
  const isCritical = !balance?.isUnlimited && balance && balance.balance < balance.package.monthlyCredits * 0.1;

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse space-y-6">
            <div className="h-8 bg-gray-200 rounded w-1/4"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
            <p className="text-red-600">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link to="/dashboard" className="text-xl font-bold text-primary">
                AuditAI
              </Link>
              <nav className="hidden md:flex items-center gap-6 ml-8">
                <Link to="/dashboard" className="text-sm font-medium text-gray-600 hover:text-gray-900">
                  Dashboard
                </Link>
                <span className="text-gray-300">/</span>
                <span className="text-sm font-medium text-gray-900">AI Usage</span>
              </nav>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">AI Usage & Credits</h1>
          <p className="mt-1 text-sm text-gray-600">
            Monitor your organization's AI credit usage and transaction history.
          </p>
        </div>

        {/* Credit Balance Card */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">Current Balance</h2>
              {balance?.isUnlimited ? (
                <div className="flex items-center gap-3">
                  <span className="text-4xl font-bold text-gray-900">Unlimited</span>
                  <span className="px-3 py-1 bg-purple-100 text-purple-700 text-sm font-medium rounded-full">
                    Enterprise Plan
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className={`text-4xl font-bold ${isCritical ? 'text-red-600' : isLowCredits ? 'text-amber-600' : 'text-gray-900'}`}>
                      {balance?.balance.toLocaleString()}
                    </span>
                    <span className="text-gray-500">
                      / {balance?.package.monthlyCredits.toLocaleString()} credits
                    </span>
                  </div>
                  <div className="mt-3 w-full max-w-md">
                    <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isCritical ? 'bg-red-500' : isLowCredits ? 'bg-amber-500' : 'bg-primary'
                        }`}
                        style={{ width: `${Math.min(usagePercent, 100)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-sm text-gray-500">
                      {usagePercent}% used this billing period
                    </p>
                  </div>
                </>
              )}
            </div>
            <div className="flex gap-3">
              {isAdmin && (
                <Link
                  to="/settings/billing?tab=credits"
                  className="px-4 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary/90 transition-colors"
                >
                  Buy Credits
                </Link>
              )}
              <Link
                to="/settings/billing"
                className="px-4 py-2 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors"
              >
                Manage Plan
              </Link>
            </div>
          </div>

          {/* Low Credits Warning */}
          {isLowCredits && !balance?.isUnlimited && (
            <div className={`mt-4 p-4 rounded-lg ${isCritical ? 'bg-red-50 border border-red-200' : 'bg-amber-50 border border-amber-200'}`}>
              <div className="flex items-center gap-3">
                <svg className={`w-6 h-6 ${isCritical ? 'text-red-500' : 'text-amber-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div>
                  <p className={`font-medium ${isCritical ? 'text-red-800' : 'text-amber-800'}`}>
                    {isCritical ? 'Credits Almost Exhausted' : 'Low Credits Warning'}
                  </p>
                  <p className={`text-sm ${isCritical ? 'text-red-600' : 'text-amber-600'}`}>
                    {isCritical
                      ? 'Purchase more credits to continue using AI features without interruption.'
                      : 'Consider purchasing additional credits to avoid service interruption.'
                    }
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200 mb-6">
          <nav className="flex gap-8">
            <button
              onClick={() => setActiveTab('overview')}
              className={`pb-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'overview'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`pb-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'history'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Usage History
            </button>
            <button
              onClick={() => setActiveTab('transactions')}
              className={`pb-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'transactions'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Transactions
            </button>
          </nav>
        </div>

        {/* Period Selector */}
        {activeTab !== 'transactions' && (
          <div className="flex justify-end mb-6">
            <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg p-1">
              {(['7d', '30d', '90d'] as PeriodType[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                    period === p
                      ? 'bg-primary text-white'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {p === '7d' ? '7 Days' : p === '30d' ? '30 Days' : '90 Days'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Overview Tab */}
        {activeTab === 'overview' && usage && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Summary Stats */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Usage Summary</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Credits Used</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {usage.totalCreditsUsed.toLocaleString()}
                  </p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Estimated Cost</p>
                  <p className="text-2xl font-bold text-gray-900">
                    ${usage.totalCostUsd.toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            {/* Usage by Feature */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Usage by Feature</h3>
              {Object.keys(usage.usageByFeature).length > 0 ? (
                <div className="space-y-3">
                  {Object.entries(usage.usageByFeature)
                    .sort((a, b) => b[1].credits - a[1].credits)
                    .map(([feature, data]) => {
                      const percent = usage.totalCreditsUsed > 0
                        ? Math.round((data.credits / usage.totalCreditsUsed) * 100)
                        : 0;
                      return (
                        <div key={feature}>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-700">{formatFeature(feature)}</span>
                            <span className="text-gray-900 font-medium">
                              {data.credits.toLocaleString()} ({percent}%)
                            </span>
                          </div>
                          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <p className="text-center text-gray-500 py-8">No usage data for this period</p>
              )}
            </div>

            {/* Usage by Model */}
            {usage.usageByModel && Object.keys(usage.usageByModel).length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Usage by Model</h3>
                <div className="space-y-3">
                  {Object.entries(usage.usageByModel)
                    .sort((a, b) => b[1].credits - a[1].credits)
                    .map(([model, data]) => (
                      <div key={model} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div>
                          <p className="font-medium text-gray-900">{model}</p>
                          <p className="text-sm text-gray-500">{data.count} requests</p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium text-gray-900">{data.credits.toLocaleString()} credits</p>
                          <p className="text-sm text-gray-500">${data.cost.toFixed(4)}</p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Enabled Features */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Enabled AI Features</h3>
              {balance?.package.enabledFeatures && balance.package.enabledFeatures.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {balance.package.enabledFeatures.map((feature) => (
                    <span
                      key={feature}
                      className="px-3 py-1.5 bg-green-50 text-green-700 text-sm font-medium rounded-full"
                    >
                      {formatFeature(feature)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">No AI features enabled for your plan.</p>
              )}
            </div>
          </div>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            {loadingRecords ? (
              <div className="p-8 text-center">
                <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
                <p className="mt-4 text-gray-500">Loading usage history...</p>
              </div>
            ) : usageRecords.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Feature
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Model
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Tokens
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Credits
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        User
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {usageRecords.map((record) => (
                      <tr key={record.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(record.createdAt)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="px-2 py-1 text-xs font-medium bg-blue-50 text-blue-700 rounded">
                            {formatFeature(record.feature)}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {record.model}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          <span className="text-gray-900">{record.tokensInput.toLocaleString()}</span>
                          <span className="text-gray-400"> / </span>
                          <span className="text-gray-900">{record.tokensOutput.toLocaleString()}</span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {record.creditsUsed.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {record.user.fullName}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 text-center">
                <svg className="w-12 h-12 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <p className="text-gray-500">No usage records for this period.</p>
              </div>
            )}
          </div>
        )}

        {/* Transactions Tab */}
        {activeTab === 'transactions' && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            {loadingTransactions ? (
              <div className="p-8 text-center">
                <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
                <p className="mt-4 text-gray-500">Loading transactions...</p>
              </div>
            ) : transactions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Type
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Description
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Credits
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Balance
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(tx.createdAt)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 py-1 text-xs font-medium rounded capitalize ${getTransactionTypeColor(tx.type)}`}>
                            {tx.type}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-900">
                          {tx.description || '-'}
                          {tx.user && (
                            <span className="text-gray-500 text-xs ml-2">
                              by {tx.user.fullName}
                            </span>
                          )}
                        </td>
                        <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium text-right ${
                          tx.credits > 0 ? 'text-green-600' : tx.credits < 0 ? 'text-red-600' : 'text-gray-500'
                        }`}>
                          {tx.credits > 0 ? '+' : ''}{tx.credits.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-right">
                          {tx.balanceAfter.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 text-center">
                <svg className="w-12 h-12 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                <p className="text-gray-500">No transactions found.</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default AiUsage;
