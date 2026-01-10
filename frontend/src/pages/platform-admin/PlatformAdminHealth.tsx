import { useState, useEffect } from 'react';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface HealthData {
  status: string;
  timestamp: string;
  checks: {
    database: {
      status: string;
      latencyMs: number;
    };
    api: {
      status: string;
      errorRate: string;
      requestsLastHour: number;
    };
  };
  system: {
    uptimeSeconds: number;
    uptimeFormatted: string;
    memory: {
      heapUsedMB: number;
      heapTotalMB: number;
      rssMB: number;
    };
  };
  responseTimeMs: number;
}

export function PlatformAdminHealth() {
  const { token } = usePlatformAdmin();
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const fetchHealth = async () => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/health`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const result = await response.json();
        setData(result);
        setLastRefresh(new Date());
      }
    } catch (error) {
      console.error('Failed to fetch health:', error);
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, [token]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-400';
      case 'degraded': return 'text-yellow-400';
      case 'unhealthy': return 'text-red-400';
      default: return 'text-gray-400';
    }
  };

  const getStatusBg = (status: string) => {
    switch (status) {
      case 'healthy': return 'bg-green-900/30 border-green-500/50';
      case 'degraded': return 'bg-yellow-900/30 border-yellow-500/50';
      case 'unhealthy': return 'bg-red-900/30 border-red-500/50';
      default: return 'bg-gray-900/30 border-gray-500/50';
    }
  };

  if (loading) {
    return (
      <PlatformAdminLayout>
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-700 rounded w-48"></div>
          <div className="h-32 bg-gray-800 rounded-xl"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-48 bg-gray-800 rounded-xl"></div>
            ))}
          </div>
        </div>
      </PlatformAdminLayout>
    );
  }

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">System Health</h1>
          <div className="flex items-center gap-4">
            <span className="text-gray-400 text-sm">
              Last refreshed: {lastRefresh.toLocaleTimeString()}
            </span>
            <button
              onClick={fetchHealth}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Refresh
            </button>
          </div>
        </div>

        {/* Overall Status */}
        <div className={`rounded-xl p-6 border ${getStatusBg(data?.status || 'unknown')}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
                data?.status === 'healthy' ? 'bg-green-500' :
                data?.status === 'degraded' ? 'bg-yellow-500' :
                'bg-red-500'
              }`}>
                {data?.status === 'healthy' ? (
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : data?.status === 'degraded' ? (
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                ) : (
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                )}
              </div>
              <div>
                <h2 className={`text-3xl font-bold capitalize ${getStatusColor(data?.status || 'unknown')}`}>
                  {data?.status || 'Unknown'}
                </h2>
                <p className="text-gray-400">Overall system status</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-400">Response Time</p>
              <p className="text-2xl font-bold text-white">{data?.responseTimeMs || 0}ms</p>
            </div>
          </div>
        </div>

        {/* Health Checks Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Database */}
          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Database</h3>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                data?.checks.database.status === 'healthy' ? 'bg-green-900/50 text-green-400' :
                data?.checks.database.status === 'degraded' ? 'bg-yellow-900/50 text-yellow-400' :
                'bg-red-900/50 text-red-400'
              }`}>
                {data?.checks.database.status}
              </span>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Latency</span>
                <span className={`font-medium ${
                  (data?.checks.database.latencyMs || 0) < 100 ? 'text-green-400' :
                  (data?.checks.database.latencyMs || 0) < 500 ? 'text-yellow-400' :
                  'text-red-400'
                }`}>
                  {data?.checks.database.latencyMs || 0}ms
                </span>
              </div>
              <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    (data?.checks.database.latencyMs || 0) < 100 ? 'bg-green-500' :
                    (data?.checks.database.latencyMs || 0) < 500 ? 'bg-yellow-500' :
                    'bg-red-500'
                  }`}
                  style={{ width: `${Math.min((data?.checks.database.latencyMs || 0) / 10, 100)}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* API */}
          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">API</h3>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                data?.checks.api.status === 'healthy' ? 'bg-green-900/50 text-green-400' :
                'bg-yellow-900/50 text-yellow-400'
              }`}>
                {data?.checks.api.status}
              </span>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Error Rate</span>
                <span className={`font-medium ${
                  parseFloat(data?.checks.api.errorRate || '0') < 1 ? 'text-green-400' :
                  parseFloat(data?.checks.api.errorRate || '0') < 5 ? 'text-yellow-400' :
                  'text-red-400'
                }`}>
                  {data?.checks.api.errorRate}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Requests (1h)</span>
                <span className="text-white font-medium">{data?.checks.api.requestsLastHour || 0}</span>
              </div>
            </div>
          </div>

          {/* System */}
          <div className="bg-gray-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">System</h3>
              <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-900/50 text-green-400">
                running
              </span>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Uptime</span>
                <span className="text-white font-medium">{data?.system.uptimeFormatted}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Memory (Heap)</span>
                <span className="text-white font-medium">
                  {data?.system.memory.heapUsedMB || 0}MB / {data?.system.memory.heapTotalMB || 0}MB
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Memory Usage Detail */}
        <div className="bg-gray-800 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-white mb-4">Memory Usage</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <p className="text-gray-400 text-sm mb-2">Heap Used</p>
              <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full"
                  style={{
                    width: `${((data?.system.memory.heapUsedMB || 0) / (data?.system.memory.heapTotalMB || 1)) * 100}%`
                  }}
                ></div>
              </div>
              <p className="text-white font-medium mt-1">{data?.system.memory.heapUsedMB || 0} MB</p>
            </div>
            <div>
              <p className="text-gray-400 text-sm mb-2">Heap Total</p>
              <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                <div className="h-full bg-green-500 rounded-full" style={{ width: '100%' }}></div>
              </div>
              <p className="text-white font-medium mt-1">{data?.system.memory.heapTotalMB || 0} MB</p>
            </div>
            <div>
              <p className="text-gray-400 text-sm mb-2">RSS</p>
              <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                <div className="h-full bg-purple-500 rounded-full" style={{ width: '100%' }}></div>
              </div>
              <p className="text-white font-medium mt-1">{data?.system.memory.rssMB || 0} MB</p>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-gray-800 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-white mb-4">Quick Actions</h3>
          <div className="flex flex-wrap gap-4">
            <button className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Clear Cache
            </button>
            <button className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              View Logs
            </button>
            <button className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              Configure Alerts
            </button>
          </div>
        </div>
      </div>
    </PlatformAdminLayout>
  );
}
