import { useState } from 'react';
import { PlatformAdminLayout } from './PlatformAdminLayout';

interface CacheItem {
  id: string;
  name: string;
  type: string;
  size: string;
  entries: number;
  lastCleared: string;
}

interface BackgroundJob {
  id: string;
  name: string;
  status: 'running' | 'completed' | 'failed' | 'scheduled' | 'paused';
  schedule: string;
  lastRun: string;
  nextRun: string;
  duration: string;
  enabled: boolean;
}

interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  rolloutPercentage: number;
  targetedPlans: string[];
  createdAt: string;
}

interface MaintenanceTask {
  id: string;
  name: string;
  description: string;
  type: 'vacuum' | 'reindex' | 'analyze' | 'backup' | 'cleanup';
  lastRun: string;
  status: 'idle' | 'running' | 'completed' | 'failed';
  duration?: string;
}

// Mock data
const mockCaches: CacheItem[] = [
  { id: '1', name: 'API Response Cache', type: 'Redis', size: '256 MB', entries: 15420, lastCleared: '2024-01-10T14:30:00Z' },
  { id: '2', name: 'Session Cache', type: 'Redis', size: '128 MB', entries: 3250, lastCleared: '2024-01-09T10:00:00Z' },
  { id: '3', name: 'Query Cache', type: 'In-Memory', size: '64 MB', entries: 890, lastCleared: '2024-01-10T08:00:00Z' },
  { id: '4', name: 'Asset Cache', type: 'CDN', size: '1.2 GB', entries: 45000, lastCleared: '2024-01-08T00:00:00Z' },
  { id: '5', name: 'Template Cache', type: 'In-Memory', size: '32 MB', entries: 125, lastCleared: '2024-01-10T12:00:00Z' },
];

const mockJobs: BackgroundJob[] = [
  { id: '1', name: 'Email Queue Processor', status: 'running', schedule: 'Every 1 minute', lastRun: '2024-01-10T20:54:00Z', nextRun: '2024-01-10T20:55:00Z', duration: '2s', enabled: true },
  { id: '2', name: 'Daily Report Generator', status: 'scheduled', schedule: 'Daily at 6:00 AM', lastRun: '2024-01-10T06:00:00Z', nextRun: '2024-01-11T06:00:00Z', duration: '15m', enabled: true },
  { id: '3', name: 'Audit Log Cleanup', status: 'completed', schedule: 'Weekly on Sunday', lastRun: '2024-01-07T02:00:00Z', nextRun: '2024-01-14T02:00:00Z', duration: '45m', enabled: true },
  { id: '4', name: 'Subscription Renewal Check', status: 'scheduled', schedule: 'Every 6 hours', lastRun: '2024-01-10T18:00:00Z', nextRun: '2024-01-11T00:00:00Z', duration: '5m', enabled: true },
  { id: '5', name: 'AI Model Sync', status: 'paused', schedule: 'Every 12 hours', lastRun: '2024-01-10T12:00:00Z', nextRun: '-', duration: '30m', enabled: false },
  { id: '6', name: 'Database Backup', status: 'completed', schedule: 'Daily at 3:00 AM', lastRun: '2024-01-10T03:00:00Z', nextRun: '2024-01-11T03:00:00Z', duration: '1h 20m', enabled: true },
  { id: '7', name: 'Certificate Expiry Check', status: 'failed', schedule: 'Daily at 9:00 AM', lastRun: '2024-01-10T09:00:00Z', nextRun: '2024-01-11T09:00:00Z', duration: '10s', enabled: true },
];

const mockFeatureFlags: FeatureFlag[] = [
  { id: '1', key: 'ai_risk_assessment', name: 'AI Risk Assessment', description: 'Enable AI-powered risk assessment for audits', enabled: true, rolloutPercentage: 100, targetedPlans: ['professional', 'enterprise'], createdAt: '2024-01-01T00:00:00Z' },
  { id: '2', key: 'new_dashboard_v2', name: 'New Dashboard V2', description: 'Enable the redesigned dashboard experience', enabled: true, rolloutPercentage: 50, targetedPlans: ['starter', 'professional', 'enterprise'], createdAt: '2024-01-05T00:00:00Z' },
  { id: '3', key: 'bulk_import', name: 'Bulk Import', description: 'Allow bulk import of AI systems and vendors', enabled: false, rolloutPercentage: 0, targetedPlans: ['enterprise'], createdAt: '2024-01-08T00:00:00Z' },
  { id: '4', key: 'sso_integration', name: 'SSO Integration', description: 'Enable single sign-on via SAML/OIDC', enabled: true, rolloutPercentage: 100, targetedPlans: ['enterprise'], createdAt: '2023-12-15T00:00:00Z' },
  { id: '5', key: 'api_v2', name: 'API V2', description: 'Enable new API v2 endpoints', enabled: true, rolloutPercentage: 25, targetedPlans: ['professional', 'enterprise'], createdAt: '2024-01-09T00:00:00Z' },
  { id: '6', key: 'real_time_collaboration', name: 'Real-time Collaboration', description: 'Enable real-time collaboration on audits', enabled: false, rolloutPercentage: 0, targetedPlans: ['enterprise'], createdAt: '2024-01-10T00:00:00Z' },
];

const mockMaintenanceTasks: MaintenanceTask[] = [
  { id: '1', name: 'Vacuum Database', description: 'Reclaim storage and update statistics', type: 'vacuum', lastRun: '2024-01-10T02:00:00Z', status: 'idle', duration: '25m' },
  { id: '2', name: 'Reindex Tables', description: 'Rebuild database indexes for optimal query performance', type: 'reindex', lastRun: '2024-01-08T02:00:00Z', status: 'idle', duration: '45m' },
  { id: '3', name: 'Analyze Tables', description: 'Update table statistics for query optimizer', type: 'analyze', lastRun: '2024-01-10T02:30:00Z', status: 'idle', duration: '10m' },
  { id: '4', name: 'Full Backup', description: 'Create a complete database backup', type: 'backup', lastRun: '2024-01-10T03:00:00Z', status: 'completed', duration: '1h 20m' },
  { id: '5', name: 'Cleanup Old Sessions', description: 'Remove expired user sessions', type: 'cleanup', lastRun: '2024-01-10T04:00:00Z', status: 'idle', duration: '5m' },
  { id: '6', name: 'Archive Audit Logs', description: 'Archive audit logs older than 90 days', type: 'cleanup', lastRun: '2024-01-07T05:00:00Z', status: 'idle', duration: '30m' },
];

export function PlatformAdminMaintenance() {
  const [activeTab, setActiveTab] = useState<'cache' | 'jobs' | 'flags' | 'database'>('cache');
  const [caches, setCaches] = useState<CacheItem[]>(mockCaches);
  const [jobs, setJobs] = useState<BackgroundJob[]>(mockJobs);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlag[]>(mockFeatureFlags);
  const [maintenanceTasks, setMaintenanceTasks] = useState<MaintenanceTask[]>(mockMaintenanceTasks);
  const [showFlagModal, setShowFlagModal] = useState(false);
  const [editingFlag, setEditingFlag] = useState<FeatureFlag | null>(null);
  const [clearingCache, setClearingCache] = useState<string | null>(null);
  const [runningTask, setRunningTask] = useState<string | null>(null);

  const handleClearCache = async (cacheId: string) => {
    setClearingCache(cacheId);
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1500));
    setCaches(caches.map(c =>
      c.id === cacheId
        ? { ...c, entries: 0, size: '0 MB', lastCleared: new Date().toISOString() }
        : c
    ));
    setClearingCache(null);
  };

  const handleClearAllCaches = async () => {
    setClearingCache('all');
    await new Promise(resolve => setTimeout(resolve, 2000));
    setCaches(caches.map(c => ({ ...c, entries: 0, size: '0 MB', lastCleared: new Date().toISOString() })));
    setClearingCache(null);
  };

  const handleToggleJob = (jobId: string) => {
    setJobs(jobs.map(j =>
      j.id === jobId
        ? { ...j, enabled: !j.enabled, status: j.enabled ? 'paused' : 'scheduled' }
        : j
    ));
  };

  const handleRunJob = async (jobId: string) => {
    setJobs(jobs.map(j => j.id === jobId ? { ...j, status: 'running' } : j));
    await new Promise(resolve => setTimeout(resolve, 2000));
    setJobs(jobs.map(j =>
      j.id === jobId
        ? { ...j, status: 'completed', lastRun: new Date().toISOString() }
        : j
    ));
  };

  const handleToggleFlag = (flagId: string) => {
    setFeatureFlags(featureFlags.map(f =>
      f.id === flagId ? { ...f, enabled: !f.enabled } : f
    ));
  };

  const handleRunMaintenanceTask = async (taskId: string) => {
    setRunningTask(taskId);
    setMaintenanceTasks(tasks => tasks.map(t =>
      t.id === taskId ? { ...t, status: 'running' } : t
    ));
    await new Promise(resolve => setTimeout(resolve, 3000));
    setMaintenanceTasks(tasks => tasks.map(t =>
      t.id === taskId
        ? { ...t, status: 'completed', lastRun: new Date().toISOString() }
        : t
    ));
    setRunningTask(null);
  };

  const getJobStatusColor = (status: BackgroundJob['status']) => {
    switch (status) {
      case 'running': return 'bg-blue-500/20 text-blue-400';
      case 'completed': return 'bg-green-500/20 text-green-400';
      case 'failed': return 'bg-red-500/20 text-red-400';
      case 'scheduled': return 'bg-yellow-500/20 text-yellow-400';
      case 'paused': return 'bg-gray-500/20 text-gray-400';
    }
  };

  const getTaskStatusColor = (status: MaintenanceTask['status']) => {
    switch (status) {
      case 'running': return 'bg-blue-500/20 text-blue-400';
      case 'completed': return 'bg-green-500/20 text-green-400';
      case 'failed': return 'bg-red-500/20 text-red-400';
      case 'idle': return 'bg-gray-500/20 text-gray-400';
    }
  };

  const formatDate = (dateStr: string) => {
    if (dateStr === '-') return '-';
    return new Date(dateStr).toLocaleString();
  };

  const tabs = [
    { id: 'cache', label: 'Cache', icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4' },
    { id: 'jobs', label: 'Background Jobs', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
    { id: 'flags', label: 'Feature Flags', icon: 'M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9' },
    { id: 'database', label: 'Database', icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4' },
  ];

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-white">Maintenance Tools</h1>
          <p className="text-gray-400 mt-1">Manage caches, background jobs, feature flags, and database maintenance</p>
        </div>

        {/* Tabs */}
        <nav className="flex gap-2 border-b border-gray-700 pb-2">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-t-lg transition-colors ${
                activeTab === tab.id
                  ? 'bg-gray-800 text-white border-b-2 border-indigo-500'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tab.icon} />
              </svg>
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Cache Tab */}
        {activeTab === 'cache' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold text-white">Cache Management</h2>
              <button
                onClick={handleClearAllCaches}
                disabled={clearingCache === 'all'}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-600/50 text-white rounded-lg flex items-center gap-2 transition-colors"
              >
                {clearingCache === 'all' ? (
                  <>
                    <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Clearing...
                  </>
                ) : (
                  <>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Clear All Caches
                  </>
                )}
              </button>
            </div>

            <div className="grid gap-4">
              {caches.map(cache => (
                <div key={cache.id} className="bg-gray-800 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-indigo-600/20 rounded-lg flex items-center justify-center">
                      <svg className="w-6 h-6 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-white font-medium">{cache.name}</h3>
                      <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                        <span className="px-2 py-0.5 bg-gray-700 rounded">{cache.type}</span>
                        <span>{cache.entries.toLocaleString()} entries</span>
                        <span>{cache.size}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right text-sm">
                      <div className="text-gray-400">Last cleared</div>
                      <div className="text-white">{formatDate(cache.lastCleared)}</div>
                    </div>
                    <button
                      onClick={() => handleClearCache(cache.id)}
                      disabled={clearingCache === cache.id || clearingCache === 'all'}
                      className="px-3 py-2 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-700/50 text-white rounded-lg flex items-center gap-2 transition-colors"
                    >
                      {clearingCache === cache.id ? (
                        <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      )}
                      Clear
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Background Jobs Tab */}
        {activeTab === 'jobs' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold text-white">Background Jobs</h2>
              <div className="flex items-center gap-2 text-sm">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                  <span className="text-gray-400">{jobs.filter(j => j.status === 'running').length} running</span>
                </span>
                <span className="text-gray-600">|</span>
                <span className="text-gray-400">{jobs.filter(j => j.enabled).length} enabled</span>
              </div>
            </div>

            <div className="bg-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="text-left p-4 text-gray-400 font-medium">Job</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Status</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Schedule</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Last Run</th>
                    <th className="text-left p-4 text-gray-400 font-medium">Next Run</th>
                    <th className="text-right p-4 text-gray-400 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map(job => (
                    <tr key={job.id} className="border-b border-gray-700/50 last:border-0">
                      <td className="p-4">
                        <div className="text-white font-medium">{job.name}</div>
                        <div className="text-sm text-gray-400">Duration: {job.duration}</div>
                      </td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${getJobStatusColor(job.status)}`}>
                          {job.status}
                        </span>
                      </td>
                      <td className="p-4 text-gray-300">{job.schedule}</td>
                      <td className="p-4 text-gray-300 text-sm">{formatDate(job.lastRun)}</td>
                      <td className="p-4 text-gray-300 text-sm">{formatDate(job.nextRun)}</td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleRunJob(job.id)}
                            disabled={job.status === 'running'}
                            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded disabled:opacity-50"
                            title="Run Now"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleToggleJob(job.id)}
                            className={`p-2 rounded transition-colors ${
                              job.enabled
                                ? 'text-green-400 hover:bg-green-500/20'
                                : 'text-gray-400 hover:bg-gray-700'
                            }`}
                            title={job.enabled ? 'Disable' : 'Enable'}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              {job.enabled ? (
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                              ) : (
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664zM21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                              )}
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Feature Flags Tab */}
        {activeTab === 'flags' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold text-white">Feature Flags</h2>
              <button
                onClick={() => { setEditingFlag(null); setShowFlagModal(true); }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Flag
              </button>
            </div>

            <div className="grid gap-4">
              {featureFlags.map(flag => (
                <div key={flag.id} className="bg-gray-800 rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <h3 className="text-white font-medium">{flag.name}</h3>
                        <code className="px-2 py-0.5 bg-gray-700 rounded text-xs text-gray-300">{flag.key}</code>
                      </div>
                      <p className="text-gray-400 text-sm mt-1">{flag.description}</p>
                      <div className="flex items-center gap-4 mt-3">
                        <div className="flex items-center gap-2">
                          <span className="text-gray-400 text-sm">Rollout:</span>
                          <div className="w-32 bg-gray-700 rounded-full h-2">
                            <div
                              className="bg-indigo-500 h-2 rounded-full transition-all"
                              style={{ width: `${flag.rolloutPercentage}%` }}
                            />
                          </div>
                          <span className="text-white text-sm">{flag.rolloutPercentage}%</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {flag.targetedPlans.map(plan => (
                            <span key={plan} className="px-2 py-0.5 bg-gray-700 text-gray-300 rounded text-xs capitalize">
                              {plan}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => handleToggleFlag(flag.id)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                          flag.enabled
                            ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                            : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
                        }`}
                      >
                        {flag.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                      <button
                        onClick={() => { setEditingFlag(flag); setShowFlagModal(true); }}
                        className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Database Tab */}
        {activeTab === 'database' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold text-white">Database Maintenance</h2>
              <div className="text-sm text-gray-400">
                {runningTask ? (
                  <span className="flex items-center gap-2">
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Task running...
                  </span>
                ) : (
                  'All tasks idle'
                )}
              </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-4 gap-4">
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="text-gray-400 text-sm">Database Size</div>
                <div className="text-2xl font-bold text-white mt-1">4.2 GB</div>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="text-gray-400 text-sm">Total Tables</div>
                <div className="text-2xl font-bold text-white mt-1">48</div>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="text-gray-400 text-sm">Active Connections</div>
                <div className="text-2xl font-bold text-white mt-1">12</div>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="text-gray-400 text-sm">Last Backup</div>
                <div className="text-2xl font-bold text-white mt-1">6h ago</div>
              </div>
            </div>

            <div className="grid gap-4">
              {maintenanceTasks.map(task => (
                <div key={task.id} className="bg-gray-800 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${
                      task.type === 'backup' ? 'bg-green-600/20' :
                      task.type === 'cleanup' ? 'bg-yellow-600/20' :
                      'bg-indigo-600/20'
                    }`}>
                      <svg className={`w-6 h-6 ${
                        task.type === 'backup' ? 'text-green-400' :
                        task.type === 'cleanup' ? 'text-yellow-400' :
                        'text-indigo-400'
                      }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {task.type === 'backup' ? (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                        ) : task.type === 'cleanup' ? (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        ) : (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                        )}
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-white font-medium">{task.name}</h3>
                      <p className="text-gray-400 text-sm">{task.description}</p>
                      <div className="flex items-center gap-3 mt-1 text-sm">
                        <span className={`px-2 py-0.5 rounded text-xs ${getTaskStatusColor(task.status)}`}>
                          {task.status}
                        </span>
                        {task.duration && <span className="text-gray-500">~{task.duration}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right text-sm">
                      <div className="text-gray-400">Last run</div>
                      <div className="text-white">{formatDate(task.lastRun)}</div>
                    </div>
                    <button
                      onClick={() => handleRunMaintenanceTask(task.id)}
                      disabled={runningTask !== null}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg flex items-center gap-2 transition-colors"
                    >
                      {runningTask === task.id ? (
                        <>
                          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                          Running...
                        </>
                      ) : (
                        'Run Now'
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Feature Flag Modal */}
        {showFlagModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg p-6 w-full max-w-md">
              <h2 className="text-xl font-bold text-white mb-4">
                {editingFlag ? 'Edit Feature Flag' : 'New Feature Flag'}
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Name</label>
                  <input
                    type="text"
                    defaultValue={editingFlag?.name || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    placeholder="Feature name"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Key</label>
                  <input
                    type="text"
                    defaultValue={editingFlag?.key || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white font-mono"
                    placeholder="feature_key"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Description</label>
                  <textarea
                    defaultValue={editingFlag?.description || ''}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                    rows={2}
                    placeholder="What does this feature do?"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Rollout Percentage</label>
                  <input
                    type="range"
                    defaultValue={editingFlag?.rolloutPercentage || 0}
                    min="0"
                    max="100"
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Target Plans</label>
                  <div className="flex gap-2">
                    {['starter', 'professional', 'enterprise'].map(plan => (
                      <label key={plan} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          defaultChecked={editingFlag?.targetedPlans.includes(plan)}
                          className="rounded"
                        />
                        <span className="text-white capitalize">{plan}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowFlagModal(false)}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setShowFlagModal(false)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
                >
                  {editingFlag ? 'Save Changes' : 'Create Flag'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
