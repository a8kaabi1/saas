import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useAuth } from '../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface Prediction {
  id: string;
  type: string;
  severity: string;
  title: string;
  description: string;
  confidence: number;
  riskScore: number;
  predictedDate: string | null;
  isAcknowledged: boolean;
  createdAt: string;
}

interface PredictionSummary {
  totalActive: number;
  bySeverity: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  byType: {
    compliance_drift: number;
    risk_escalation: number;
    control_gap: number;
    evidence_expiry: number;
  };
  avgRiskScore: number;
  topPredictions: Prediction[];
  trends: Array<{ date: string; score: number; risks: number }>;
}

export function RiskPredictionsWidget() {
  const { token } = useAuth();
  const [summary, setSummary] = useState<PredictionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const fetchSummary = async () => {
    try {
      const response = await fetch(`${API_URL}/api/predictions/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setSummary(data);
      } else {
        setError('Failed to load predictions');
      }
    } catch (err) {
      setError('Failed to load predictions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, [token]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await fetch(`${API_URL}/api/predictions/generate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      await fetchSummary();
    } catch (err) {
      console.error('Failed to generate predictions:', err);
    } finally {
      setGenerating(false);
    }
  };

  const handleAcknowledge = async (id: string) => {
    try {
      await fetch(`${API_URL}/api/predictions/${id}/acknowledge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      await fetchSummary();
    } catch (err) {
      console.error('Failed to acknowledge:', err);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="animate-pulse">
          <div className="h-5 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="h-32 bg-gray-200 rounded mb-4"></div>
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
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          <p className="text-gray-500 text-sm mb-3">No predictions available</p>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90 disabled:opacity-50"
          >
            {generating ? 'Analyzing...' : 'Generate Predictions'}
          </button>
        </div>
      </div>
    );
  }

  const severityColors = {
    critical: 'bg-red-100 text-red-700 border-red-200',
    high: 'bg-orange-100 text-orange-700 border-orange-200',
    medium: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    low: 'bg-blue-100 text-blue-700 border-blue-200',
  };

  const typeIcons: Record<string, string> = {
    compliance_drift: 'M13 17h8m0 0V9m0 8l-8-8-4 4-6-6',
    risk_escalation: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
    control_gap: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
    evidence_expiry: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          <h3 className="text-lg font-semibold text-gray-900">AI Risk Predictions</h3>
        </div>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="text-sm text-primary hover:text-primary/80 flex items-center gap-1"
        >
          <svg className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          {generating ? 'Analyzing...' : 'Refresh'}
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-4 gap-2 mb-4">
        <div className="text-center p-2 bg-red-50 rounded-lg">
          <span className="text-2xl font-bold text-red-600">{summary.bySeverity.critical}</span>
          <p className="text-xs text-red-600">Critical</p>
        </div>
        <div className="text-center p-2 bg-orange-50 rounded-lg">
          <span className="text-2xl font-bold text-orange-600">{summary.bySeverity.high}</span>
          <p className="text-xs text-orange-600">High</p>
        </div>
        <div className="text-center p-2 bg-yellow-50 rounded-lg">
          <span className="text-2xl font-bold text-yellow-600">{summary.bySeverity.medium}</span>
          <p className="text-xs text-yellow-600">Medium</p>
        </div>
        <div className="text-center p-2 bg-blue-50 rounded-lg">
          <span className="text-2xl font-bold text-blue-600">{summary.bySeverity.low}</span>
          <p className="text-xs text-blue-600">Low</p>
        </div>
      </div>

      {/* Trend Chart */}
      {summary.trends.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-medium text-gray-500 uppercase mb-2">Risk Score Trend</p>
          <div className="h-20">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.trends} margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="riskGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={false} axisLine={false} tickLine={false} />
                <YAxis hide domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f2937',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#fff',
                  }}
                  labelFormatter={(value) => new Date(value).toLocaleDateString()}
                  formatter={(value: number) => [`${value.toFixed(0)}`, 'Score']}
                />
                <Area type="monotone" dataKey="score" stroke="#ef4444" strokeWidth={2} fill="url(#riskGradient)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Top Predictions */}
      {summary.topPredictions.length > 0 ? (
        <div className="space-y-3">
          <p className="text-xs font-medium text-gray-500 uppercase">Active Predictions</p>
          {summary.topPredictions.map((pred) => (
            <div
              key={pred.id}
              className={`p-3 rounded-lg border ${severityColors[pred.severity as keyof typeof severityColors]}`}
            >
              <div className="flex items-start gap-2">
                <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={typeIcons[pred.type] || typeIcons.risk_escalation} />
                </svg>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-sm truncate">{pred.title}</p>
                    <span className="text-xs whitespace-nowrap">
                      {Math.round(pred.confidence * 100)}% confidence
                    </span>
                  </div>
                  <p className="text-xs mt-1 line-clamp-2 opacity-80">{pred.description}</p>
                  {!pred.isAcknowledged && (
                    <button
                      onClick={() => handleAcknowledge(pred.id)}
                      className="text-xs mt-2 underline hover:no-underline"
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-4">
          <p className="text-gray-500 text-sm">No active predictions</p>
          <p className="text-gray-400 text-xs mt-1">Your compliance posture looks good!</p>
        </div>
      )}

      {/* View All Link */}
      {summary.totalActive > 3 && (
        <Link
          to="/risks?tab=predictions"
          className="block text-center text-sm text-primary hover:text-primary/80 mt-4 pt-4 border-t border-gray-100"
        >
          View all {summary.totalActive} predictions
        </Link>
      )}
    </div>
  );
}

export default RiskPredictionsWidget;
