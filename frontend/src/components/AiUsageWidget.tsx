import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useAuth } from '../context/AuthContext';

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
}

interface DailyUsage {
  date: string;
  credits: number;
  cost: number;
  count: number;
}

export function AiUsageWidget() {
  const { token } = useAuth();
  const [balance, setBalance] = useState<AiCreditsBalance | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [dailyUsage, setDailyUsage] = useState<DailyUsage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [balanceRes, usageRes, dailyRes] = await Promise.all([
          fetch(`${API_URL}/api/ai-credits/balance`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/api/ai-credits/usage?period=30d`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/api/ai-credits/usage/daily?days=14`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        if (!balanceRes.ok || !usageRes.ok) {
          throw new Error('Failed to fetch AI usage data');
        }

        const balanceData = await balanceRes.json();
        const usageData = await usageRes.json();
        const dailyData = dailyRes.ok ? await dailyRes.json() : { dailyUsage: [] };

        setBalance(balanceData);
        setUsage(usageData);
        setDailyUsage(dailyData.dailyUsage || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [token]);

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="h-8 bg-gray-200 rounded w-1/2 mb-2"></div>
          <div className="h-3 bg-gray-200 rounded w-2/3"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="text-center text-gray-500">
          <svg className="w-8 h-8 mx-auto mb-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
          <p className="text-sm">Unable to load AI usage</p>
        </div>
      </div>
    );
  }

  const usagePercent = balance?.isUnlimited
    ? 0
    : balance?.package.monthlyCredits
      ? Math.round(((balance.package.monthlyCredits - balance.balance) / balance.package.monthlyCredits) * 100)
      : 0;

  const isLowCredits = !balance?.isUnlimited && balance && balance.balance < balance.package.monthlyCredits * 0.2;
  const isCritical = !balance?.isUnlimited && balance && balance.balance < balance.package.monthlyCredits * 0.1;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">AI Credits</h3>
        <Link
          to="/settings/ai-usage"
          className="text-sm text-primary hover:text-primary/80 font-medium"
        >
          View Details
        </Link>
      </div>

      {/* Balance Display */}
      <div className="mb-4">
        {balance?.isUnlimited ? (
          <div className="flex items-center gap-2">
            <span className="text-3xl font-bold text-gray-900">Unlimited</span>
            <span className="px-2 py-0.5 bg-purple-100 text-purple-700 text-xs font-medium rounded-full">
              Enterprise
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-2">
              <span className={`text-3xl font-bold ${isCritical ? 'text-red-600' : isLowCredits ? 'text-amber-600' : 'text-gray-900'}`}>
                {balance?.balance.toLocaleString()}
              </span>
              <span className="text-gray-500 text-sm">
                / {balance?.package.monthlyCredits.toLocaleString()} credits
              </span>
            </div>

            {/* Progress Bar */}
            <div className="mt-2 h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  isCritical ? 'bg-red-500' : isLowCredits ? 'bg-amber-500' : 'bg-primary'
                }`}
                style={{ width: `${Math.min(usagePercent, 100)}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-gray-500">
              {usagePercent}% used this month
            </p>
          </>
        )}
      </div>

      {/* Low Credits Warning */}
      {isLowCredits && !balance?.isUnlimited && (
        <div className={`mb-4 p-3 rounded-lg ${isCritical ? 'bg-red-50 border border-red-200' : 'bg-amber-50 border border-amber-200'}`}>
          <div className="flex items-start gap-2">
            <svg className={`w-5 h-5 flex-shrink-0 ${isCritical ? 'text-red-500' : 'text-amber-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div>
              <p className={`text-sm font-medium ${isCritical ? 'text-red-800' : 'text-amber-800'}`}>
                {isCritical ? 'Credits Almost Exhausted' : 'Low Credits Warning'}
              </p>
              <p className={`text-xs mt-0.5 ${isCritical ? 'text-red-600' : 'text-amber-600'}`}>
                {isCritical
                  ? 'Purchase more credits to continue using AI features'
                  : 'Consider purchasing additional credits'
                }
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Usage Trend Chart */}
      {dailyUsage.length > 0 && (
        <div className="border-t border-gray-100 pt-4">
          <p className="text-xs font-medium text-gray-500 uppercase mb-2">14-Day Trend</p>
          <div className="h-24">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyUsage} margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="creditGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="date"
                  tick={false}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f2937',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#fff',
                  }}
                  labelFormatter={(value) => {
                    const date = new Date(value);
                    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                  }}
                  formatter={(value: number) => [`${value.toLocaleString()} credits`, 'Usage']}
                />
                <Area
                  type="monotone"
                  dataKey="credits"
                  stroke="#6366f1"
                  strokeWidth={2}
                  fill="url(#creditGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Usage Summary */}
      {usage && Object.keys(usage.usageByFeature).length > 0 && (
        <div className="border-t border-gray-100 pt-4">
          <p className="text-xs font-medium text-gray-500 uppercase mb-2">Top Features (30d)</p>
          <div className="space-y-2">
            {Object.entries(usage.usageByFeature)
              .sort((a, b) => b[1].credits - a[1].credits)
              .slice(0, 3)
              .map(([feature, data]) => (
                <div key={feature} className="flex items-center justify-between text-sm">
                  <span className="text-gray-600 capitalize">{feature.replace('_', ' ')}</span>
                  <span className="text-gray-900 font-medium">{data.credits.toLocaleString()} credits</span>
                </div>
              ))}
          </div>
          {Object.keys(usage.usageByFeature).length > 3 && (
            <Link
              to="/settings/ai-usage"
              className="mt-2 inline-block text-xs text-primary hover:text-primary/80"
            >
              +{Object.keys(usage.usageByFeature).length - 3} more features
            </Link>
          )}
        </div>
      )}

      {/* Quick Actions */}
      <div className="mt-4 pt-4 border-t border-gray-100 flex gap-2">
        <Link
          to="/settings/billing?tab=credits"
          className="flex-1 text-center px-3 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary/90 transition-colors"
        >
          Buy Credits
        </Link>
        <Link
          to="/settings/ai-usage"
          className="flex-1 text-center px-3 py-2 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
        >
          Usage History
        </Link>
      </div>
    </div>
  );
}

export default AiUsageWidget;
