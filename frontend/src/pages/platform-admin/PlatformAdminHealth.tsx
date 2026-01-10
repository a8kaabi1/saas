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

interface HistoricalDataPoint {
  timestamp: string;
  responseTime: number;
  dbLatency: number;
  memoryUsage: number;
  status: 'healthy' | 'degraded' | 'unhealthy';
}

interface ErrorLog {
  id: string;
  timestamp: string;
  level: 'error' | 'warning' | 'info';
  message: string;
  service: string;
  details?: string;
}

interface AlertConfig {
  id: string;
  name: string;
  metric: string;
  condition: string;
  threshold: number;
  enabled: boolean;
  notifyEmail: boolean;
  notifySlack: boolean;
}

type TabType = 'overview' | 'history' | 'logs' | 'alerts';

export function PlatformAdminHealth() {
  const { token } = usePlatformAdmin();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  // Historical data
  const [historicalData, setHistoricalData] = useState<HistoricalDataPoint[]>([]);

  // Error logs
  const [errorLogs, setErrorLogs] = useState<ErrorLog[]>([]);
  const [logFilter, setLogFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');

  // Alerts
  const [alerts, setAlerts] = useState<AlertConfig[]>([]);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [editingAlert, setEditingAlert] = useState<AlertConfig | null>(null);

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
    generateMockData();
    const interval = setInterval(fetchHealth, 30000);
    return () => clearInterval(interval);
  }, [token]);

  // Generate mock historical data and logs
  const generateMockData = () => {
    // Historical data for 7 days
    const history: HistoricalDataPoint[] = [];
    const now = Date.now();
    for (let i = 168; i >= 0; i--) {
      const timestamp = new Date(now - i * 3600000).toISOString();
      history.push({
        timestamp,
        responseTime: Math.floor(Math.random() * 100) + 50,
        dbLatency: Math.floor(Math.random() * 50) + 10,
        memoryUsage: Math.floor(Math.random() * 30) + 60,
        status: Math.random() > 0.05 ? 'healthy' : Math.random() > 0.5 ? 'degraded' : 'unhealthy',
      });
    }
    setHistoricalData(history);

    // Error logs
    const logs: ErrorLog[] = [
      { id: '1', timestamp: new Date(now - 300000).toISOString(), level: 'error', message: 'Database connection timeout', service: 'PostgreSQL', details: 'Connection pool exhausted after 30s' },
      { id: '2', timestamp: new Date(now - 600000).toISOString(), level: 'warning', message: 'High memory usage detected', service: 'API Server', details: 'Memory usage at 85%' },
      { id: '3', timestamp: new Date(now - 1200000).toISOString(), level: 'info', message: 'Cache cleared successfully', service: 'Redis' },
      { id: '4', timestamp: new Date(now - 3600000).toISOString(), level: 'error', message: 'Rate limit exceeded', service: 'API Gateway', details: 'IP 192.168.1.100 exceeded 1000 req/min' },
      { id: '5', timestamp: new Date(now - 7200000).toISOString(), level: 'warning', message: 'SSL certificate expires in 7 days', service: 'Nginx' },
      { id: '6', timestamp: new Date(now - 10800000).toISOString(), level: 'info', message: 'Scheduled backup completed', service: 'PostgreSQL' },
      { id: '7', timestamp: new Date(now - 14400000).toISOString(), level: 'error', message: 'Failed to send email notification', service: 'Email Service', details: 'SMTP connection refused' },
      { id: '8', timestamp: new Date(now - 18000000).toISOString(), level: 'warning', message: 'Slow query detected (>5s)', service: 'PostgreSQL', details: 'Query: SELECT * FROM audit_logs WHERE...' },
    ];
    setErrorLogs(logs);

    // Alert configurations
    const alertConfigs: AlertConfig[] = [
      { id: '1', name: 'High Response Time', metric: 'response_time', condition: '>', threshold: 500, enabled: true, notifyEmail: true, notifySlack: true },
      { id: '2', name: 'Database Latency', metric: 'db_latency', condition: '>', threshold: 200, enabled: true, notifyEmail: true, notifySlack: false },
      { id: '3', name: 'Memory Usage', metric: 'memory_usage', condition: '>', threshold: 90, enabled: true, notifyEmail: true, notifySlack: true },
      { id: '4', name: 'Error Rate', metric: 'error_rate', condition: '>', threshold: 5, enabled: false, notifyEmail: true, notifySlack: false },
    ];
    setAlerts(alertConfigs);
  };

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

  const getLogLevelColor = (level: string) => {
    switch (level) {
      case 'error': return 'bg-red-500/20 text-red-400';
      case 'warning': return 'bg-yellow-500/20 text-yellow-400';
      case 'info': return 'bg-blue-500/20 text-blue-400';
      default: return 'bg-gray-500/20 text-gray-400';
    }
  };

  const toggleAlert = (id: string) => {
    setAlerts(alerts.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a));
  };

  const filteredLogs = errorLogs.filter(log => logFilter === 'all' || log.level === logFilter);

  // Calculate uptime percentage from historical data
  const uptimePercentage = ((historicalData.filter(d => d.status === 'healthy').length / historicalData.length) * 100).toFixed(2);

  // Get daily aggregated data for chart
  const dailyData = [];
  for (let i = 6; i >= 0; i--) {
    const dayStart = new Date();
    dayStart.setDate(dayStart.getDate() - i);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setHours(23, 59, 59, 999);

    const dayPoints = historicalData.filter(d => {
      const t = new Date(d.timestamp).getTime();
      return t >= dayStart.getTime() && t <= dayEnd.getTime();
    });

    if (dayPoints.length > 0) {
      dailyData.push({
        date: dayStart.toLocaleDateString('en-US', { weekday: 'short' }),
        avgResponseTime: Math.round(dayPoints.reduce((sum, p) => sum + p.responseTime, 0) / dayPoints.length),
        avgDbLatency: Math.round(dayPoints.reduce((sum, p) => sum + p.dbLatency, 0) / dayPoints.length),
        avgMemory: Math.round(dayPoints.reduce((sum, p) => sum + p.memoryUsage, 0) / dayPoints.length),
        incidents: dayPoints.filter(p => p.status !== 'healthy').length,
      });
    }
  }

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
        {/* Header */}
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
                data?.status === 'degraded' ? 'bg-yellow-500' : 'bg-red-500'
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
            <div className="flex gap-8">
              <div className="text-center">
                <p className="text-sm text-gray-400">Response Time</p>
                <p className="text-2xl font-bold text-white">{data?.responseTimeMs || 0}ms</p>
              </div>
              <div className="text-center">
                <p className="text-sm text-gray-400">7-Day Uptime</p>
                <p className="text-2xl font-bold text-green-400">{uptimePercentage}%</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-700">
          <nav className="flex gap-4">
            {[
              { key: 'overview', label: 'Overview', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
              { key: 'history', label: 'History', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
              { key: 'logs', label: 'Error Logs', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2' },
              { key: 'alerts', label: 'Alerts', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as TabType)}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-colors ${
                  activeTab === tab.key
                    ? 'border-indigo-500 text-white'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tab.icon} />
                </svg>
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <>
            {/* Health Checks Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Database */}
              <div className="bg-gray-800 rounded-xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-white">Database</h3>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    data?.checks.database.status === 'healthy' ? 'bg-green-900/50 text-green-400' :
                    'bg-yellow-900/50 text-yellow-400'
                  }`}>
                    {data?.checks.database.status}
                  </span>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Latency</span>
                    <span className={`font-medium ${
                      (data?.checks.database.latencyMs || 0) < 100 ? 'text-green-400' : 'text-yellow-400'
                    }`}>
                      {data?.checks.database.latencyMs || 0}ms
                    </span>
                  </div>
                  <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        (data?.checks.database.latencyMs || 0) < 100 ? 'bg-green-500' : 'bg-yellow-500'
                      }`}
                      style={{ width: `${Math.min((data?.checks.database.latencyMs || 0) / 5, 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* API */}
              <div className="bg-gray-800 rounded-xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-white">API</h3>
                  <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-900/50 text-green-400">
                    {data?.checks.api.status}
                  </span>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Error Rate</span>
                    <span className="text-green-400 font-medium">{data?.checks.api.errorRate}</span>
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
                    <span className="text-gray-400">Memory</span>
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
                      style={{ width: `${((data?.system.memory.heapUsedMB || 0) / (data?.system.memory.heapTotalMB || 1)) * 100}%` }}
                    />
                  </div>
                  <p className="text-white font-medium mt-1">{data?.system.memory.heapUsedMB || 0} MB</p>
                </div>
                <div>
                  <p className="text-gray-400 text-sm mb-2">Heap Total</p>
                  <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                    <div className="h-full bg-green-500 rounded-full" style={{ width: '100%' }} />
                  </div>
                  <p className="text-white font-medium mt-1">{data?.system.memory.heapTotalMB || 0} MB</p>
                </div>
                <div>
                  <p className="text-gray-400 text-sm mb-2">RSS</p>
                  <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                    <div className="h-full bg-purple-500 rounded-full" style={{ width: '100%' }} />
                  </div>
                  <p className="text-white font-medium mt-1">{data?.system.memory.rssMB || 0} MB</p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          <div className="space-y-6">
            {/* 7-Day Performance Chart */}
            <div className="bg-gray-800 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-white mb-4">7-Day Performance</h3>
              <div className="flex items-end justify-between h-48 gap-4">
                {dailyData.map((day, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-2">
                    <div className="w-full flex gap-1 h-40 items-end justify-center">
                      <div
                        className="w-4 bg-indigo-500 rounded-t"
                        style={{ height: `${(day.avgResponseTime / 200) * 100}%` }}
                        title={`Response: ${day.avgResponseTime}ms`}
                      />
                      <div
                        className="w-4 bg-green-500 rounded-t"
                        style={{ height: `${(day.avgDbLatency / 100) * 100}%` }}
                        title={`DB Latency: ${day.avgDbLatency}ms`}
                      />
                      <div
                        className="w-4 bg-purple-500 rounded-t"
                        style={{ height: `${day.avgMemory}%` }}
                        title={`Memory: ${day.avgMemory}%`}
                      />
                    </div>
                    <span className="text-xs text-gray-500">{day.date}</span>
                    {day.incidents > 0 && (
                      <span className="text-xs px-1.5 py-0.5 bg-red-500/20 text-red-400 rounded">
                        {day.incidents} incidents
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-center gap-6 mt-4">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-indigo-500 rounded" />
                  <span className="text-sm text-gray-400">Response Time</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-green-500 rounded" />
                  <span className="text-sm text-gray-400">DB Latency</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-purple-500 rounded" />
                  <span className="text-sm text-gray-400">Memory %</span>
                </div>
              </div>
            </div>

            {/* Stats Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Avg Response Time</p>
                <p className="text-2xl font-bold text-white">
                  {Math.round(dailyData.reduce((sum, d) => sum + d.avgResponseTime, 0) / dailyData.length)}ms
                </p>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Avg DB Latency</p>
                <p className="text-2xl font-bold text-white">
                  {Math.round(dailyData.reduce((sum, d) => sum + d.avgDbLatency, 0) / dailyData.length)}ms
                </p>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Avg Memory Usage</p>
                <p className="text-2xl font-bold text-white">
                  {Math.round(dailyData.reduce((sum, d) => sum + d.avgMemory, 0) / dailyData.length)}%
                </p>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Total Incidents</p>
                <p className="text-2xl font-bold text-red-400">
                  {dailyData.reduce((sum, d) => sum + d.incidents, 0)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Error Logs Tab */}
        {activeTab === 'logs' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                {['all', 'error', 'warning', 'info'].map((level) => (
                  <button
                    key={level}
                    onClick={() => setLogFilter(level as typeof logFilter)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      logFilter === level
                        ? 'bg-indigo-600 text-white'
                        : 'bg-gray-800 text-gray-400 hover:text-white'
                    }`}
                  >
                    {level.charAt(0).toUpperCase() + level.slice(1)}
                  </button>
                ))}
              </div>
              <span className="text-gray-400 text-sm">{filteredLogs.length} logs</span>
            </div>

            <div className="bg-gray-800 rounded-xl overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-900">
                    <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Time</th>
                    <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Level</th>
                    <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Service</th>
                    <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-700/50">
                      <td className="px-4 py-3 text-gray-400 text-sm whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 text-xs rounded-full ${getLogLevelColor(log.level)}`}>
                          {log.level.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-white">{log.service}</td>
                      <td className="px-4 py-3">
                        <p className="text-white">{log.message}</p>
                        {log.details && (
                          <p className="text-gray-500 text-sm mt-1">{log.details}</p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Alerts Tab */}
        {activeTab === 'alerts' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">Alert Configurations</h3>
              <button
                onClick={() => { setEditingAlert(null); setShowAlertModal(true); }}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Alert
              </button>
            </div>

            <div className="space-y-3">
              {alerts.map((alert) => (
                <div key={alert.id} className="bg-gray-800 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-3 h-3 rounded-full ${alert.enabled ? 'bg-green-500' : 'bg-gray-500'}`} />
                    <div>
                      <h4 className="text-white font-medium">{alert.name}</h4>
                      <p className="text-gray-400 text-sm">
                        {alert.metric} {alert.condition} {alert.threshold}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      {alert.notifyEmail && (
                        <span className="px-2 py-1 text-xs bg-gray-700 text-gray-300 rounded">Email</span>
                      )}
                      {alert.notifySlack && (
                        <span className="px-2 py-1 text-xs bg-gray-700 text-gray-300 rounded">Slack</span>
                      )}
                    </div>
                    <button
                      onClick={() => toggleAlert(alert.id)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                        alert.enabled
                          ? 'bg-green-600 text-white'
                          : 'bg-gray-700 text-gray-400'
                      }`}
                    >
                      {alert.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    <button
                      onClick={() => { setEditingAlert(alert); setShowAlertModal(true); }}
                      className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Alert Modal */}
      {showAlertModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-gray-800 rounded-xl border border-gray-700 w-full max-w-md">
            <div className="p-6 border-b border-gray-700">
              <h2 className="text-xl font-semibold text-white">
                {editingAlert ? 'Edit Alert' : 'New Alert'}
              </h2>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Name</label>
                <input
                  type="text"
                  defaultValue={editingAlert?.name}
                  className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  placeholder="Alert name..."
                />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Metric</label>
                  <select
                    defaultValue={editingAlert?.metric}
                    className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  >
                    <option value="response_time">Response Time</option>
                    <option value="db_latency">DB Latency</option>
                    <option value="memory_usage">Memory Usage</option>
                    <option value="error_rate">Error Rate</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Condition</label>
                  <select
                    defaultValue={editingAlert?.condition}
                    className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  >
                    <option value=">">Greater than</option>
                    <option value="<">Less than</option>
                    <option value="=">Equals</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Threshold</label>
                  <input
                    type="number"
                    defaultValue={editingAlert?.threshold}
                    className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Notifications</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-gray-300">
                    <input type="checkbox" defaultChecked={editingAlert?.notifyEmail} className="rounded" />
                    Email
                  </label>
                  <label className="flex items-center gap-2 text-gray-300">
                    <input type="checkbox" defaultChecked={editingAlert?.notifySlack} className="rounded" />
                    Slack
                  </label>
                </div>
              </div>
            </div>
            <div className="p-6 border-t border-gray-700 flex justify-end gap-3">
              <button
                onClick={() => setShowAlertModal(false)}
                className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
              >
                Cancel
              </button>
              <button
                onClick={() => setShowAlertModal(false)}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                {editingAlert ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PlatformAdminLayout>
  );
}
