import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface RemediationSummary {
  total: number;
  byStatus: {
    proposed: number;
    accepted: number;
    in_progress: number;
    completed: number;
    rejected: number;
    deferred: number;
  };
  byPriority: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  avgEffectiveness: number;
  completionRate: number;
  recentPlans: Array<{
    id: string;
    title: string;
    priority: string;
    status: string;
    effortEstimate: string;
    estimatedHours: number | null;
    createdAt: string;
  }>;
}

const priorityColors = {
  critical: 'bg-red-100 text-red-700 border-red-200',
  high: 'bg-orange-100 text-orange-700 border-orange-200',
  medium: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  low: 'bg-blue-100 text-blue-700 border-blue-200',
};

const statusColors = {
  proposed: 'bg-gray-100 text-gray-700',
  accepted: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-indigo-100 text-indigo-700',
  completed: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  deferred: 'bg-yellow-100 text-yellow-700',
};

const effortLabels = {
  small: '1-4 hours',
  medium: '1-2 days',
  large: '3-5 days',
  xlarge: '1-2 weeks',
};

export function RemediationWidget() {
  const { token } = useAuth();
  const [summary, setSummary] = useState<RemediationSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchSummary = async () => {
      try {
        const response = await fetch(`${API_URL}/api/remediation/summary`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const data = await response.json();
          setSummary(data);
        } else {
          setError('Failed to load remediation summary');
        }
      } catch (err) {
        setError('Failed to load remediation summary');
      } finally {
        setLoading(false);
      }
    };

    fetchSummary();
  }, [token]);

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="animate-pulse">
          <div className="h-5 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="h-24 bg-gray-200 rounded mb-4"></div>
          <div className="h-4 bg-gray-200 rounded w-2/3"></div>
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="text-center">
          <svg className="w-10 h-10 mx-auto text-gray-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
          <p className="text-gray-500 text-sm mb-3">No remediation plans yet</p>
          <Link
            to="/remediation"
            className="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90 inline-block"
          >
            View Remediation
          </Link>
        </div>
      </div>
    );
  }

  const activeCount = summary.byStatus.proposed + summary.byStatus.accepted + summary.byStatus.in_progress;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
          <h3 className="text-lg font-semibold text-gray-900">Smart Remediation</h3>
        </div>
        <Link
          to="/remediation"
          className="text-sm text-primary hover:text-primary/80"
        >
          View All
        </Link>
      </div>

      {/* Progress Stats */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="text-center p-3 bg-blue-50 rounded-lg">
          <span className="text-2xl font-bold text-blue-600">{activeCount}</span>
          <p className="text-xs text-blue-600">Active</p>
        </div>
        <div className="text-center p-3 bg-green-50 rounded-lg">
          <span className="text-2xl font-bold text-green-600">{summary.byStatus.completed}</span>
          <p className="text-xs text-green-600">Completed</p>
        </div>
        <div className="text-center p-3 bg-purple-50 rounded-lg">
          <span className="text-2xl font-bold text-purple-600">{Math.round(summary.completionRate)}%</span>
          <p className="text-xs text-purple-600">Success Rate</p>
        </div>
      </div>

      {/* Priority Breakdown */}
      <div className="mb-4">
        <p className="text-xs font-medium text-gray-500 uppercase mb-2">By Priority</p>
        <div className="flex gap-1">
          {Object.entries(summary.byPriority).map(([priority, count]) => (
            count > 0 && (
              <div
                key={priority}
                className={`flex-1 text-center py-1 px-2 rounded text-xs font-medium ${priorityColors[priority as keyof typeof priorityColors]}`}
              >
                {count} {priority}
              </div>
            )
          ))}
        </div>
      </div>

      {/* Recent Plans */}
      {summary.recentPlans && summary.recentPlans.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-gray-500 uppercase">Recent Plans</p>
          {summary.recentPlans.slice(0, 3).map((plan) => (
            <Link
              key={plan.id}
              to={`/remediation/${plan.id}`}
              className="block p-3 rounded-lg border border-gray-100 hover:border-gray-200 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-gray-900 truncate">{plan.title}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`px-2 py-0.5 rounded text-xs ${statusColors[plan.status as keyof typeof statusColors]}`}>
                      {plan.status.replace('_', ' ')}
                    </span>
                    <span className="text-xs text-gray-500">
                      {effortLabels[plan.effortEstimate as keyof typeof effortLabels]}
                    </span>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded text-xs capitalize ${priorityColors[plan.priority as keyof typeof priorityColors]}`}>
                  {plan.priority}
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-4">
          <p className="text-gray-500 text-sm">No remediation plans yet</p>
          <p className="text-gray-400 text-xs mt-1">Generate plans from audits or risks</p>
        </div>
      )}

      {/* Effectiveness Score */}
      {summary.avgEffectiveness > 0 && (
        <div className="mt-4 pt-4 border-t border-gray-100">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Avg. Effectiveness</span>
            <div className="flex items-center gap-2">
              <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full"
                  style={{ width: `${summary.avgEffectiveness}%` }}
                />
              </div>
              <span className="text-sm font-medium text-gray-900">{Math.round(summary.avgEffectiveness)}%</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RemediationWidget;
