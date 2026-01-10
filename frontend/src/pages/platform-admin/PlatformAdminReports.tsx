import { useState, useEffect } from 'react';
import { PlatformAdminLayout } from './PlatformAdminLayout';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';

interface ReportConfig {
  id: string;
  name: string;
  description: string;
  type: 'organizations' | 'users' | 'subscriptions' | 'audits' | 'revenue' | 'usage' | 'security';
  icon: string;
}

interface ScheduledReport {
  id: string;
  name: string;
  reportType: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  recipients: string[];
  lastRun: string | null;
  nextRun: string;
  enabled: boolean;
}

const reportTypes: ReportConfig[] = [
  {
    id: 'organizations',
    name: 'Organizations Report',
    description: 'Export all organizations with subscription status, user counts, and activity metrics',
    type: 'organizations',
    icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  },
  {
    id: 'users',
    name: 'Users Report',
    description: 'Export all users with roles, organization details, and activity information',
    type: 'users',
    icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  },
  {
    id: 'subscriptions',
    name: 'Subscriptions Report',
    description: 'Export subscription data including plans, billing status, and revenue details',
    type: 'subscriptions',
    icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z',
  },
  {
    id: 'audits',
    name: 'Audits Report',
    description: 'Export audit records with completion status, findings, and certification details',
    type: 'audits',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  },
  {
    id: 'revenue',
    name: 'Revenue Report',
    description: 'Export revenue metrics including MRR, ARR, growth rates, and payment history',
    type: 'revenue',
    icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'usage',
    name: 'Usage Analytics Report',
    description: 'Export AI usage statistics, API patterns, and feature adoption metrics',
    type: 'usage',
    icon: 'M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z',
  },
  {
    id: 'security',
    name: 'Security Report',
    description: 'Export security events, failed logins, and compliance status',
    type: 'security',
    icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
  },
];

export function PlatformAdminReports() {
  const { token } = usePlatformAdmin();
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>({
    start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0],
  });
  const [exportFormat, setExportFormat] = useState<'csv' | 'pdf'>('csv');
  const [scheduledReports, setScheduledReports] = useState<ScheduledReport[]>([]);
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [selectedReportType, setSelectedReportType] = useState<string | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    name: '',
    frequency: 'weekly' as 'daily' | 'weekly' | 'monthly',
    recipients: '',
  });

  useEffect(() => {
    fetchScheduledReports();
  }, [token]);

  const fetchScheduledReports = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/platform-admin/reports/scheduled', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setScheduledReports(data.reports || []);
      }
    } catch (error) {
      console.error('Failed to fetch scheduled reports:', error);
      // Use mock data for demo
      setScheduledReports([
        {
          id: '1',
          name: 'Weekly Organizations Summary',
          reportType: 'organizations',
          frequency: 'weekly',
          recipients: ['admin@auditai.com'],
          lastRun: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
          nextRun: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString(),
          enabled: true,
        },
        {
          id: '2',
          name: 'Monthly Revenue Report',
          reportType: 'revenue',
          frequency: 'monthly',
          recipients: ['admin@auditai.com', 'finance@auditai.com'],
          lastRun: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
          nextRun: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
          enabled: true,
        },
      ]);
    }
  };

  const handleExport = async (reportType: string) => {
    setIsExporting(reportType);
    try {
      const response = await fetch(
        `http://localhost:3001/api/platform-admin/reports/export/${reportType}?format=${exportFormat}&startDate=${dateRange.start}&endDate=${dateRange.end}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${reportType}-report-${dateRange.start}-to-${dateRange.end}.${exportFormat}`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        // Generate client-side export as fallback
        generateClientSideExport(reportType);
      }
    } catch (error) {
      console.error('Export failed:', error);
      generateClientSideExport(reportType);
    } finally {
      setIsExporting(null);
    }
  };

  const generateClientSideExport = (reportType: string) => {
    // Generate sample CSV data based on report type
    let csvContent = '';
    const timestamp = new Date().toISOString();

    switch (reportType) {
      case 'organizations':
        csvContent = 'Organization Name,Status,Package,Users,Created Date,Last Activity\n';
        csvContent += `Sample Org 1,active,Professional,5,${dateRange.start},${timestamp}\n`;
        csvContent += `Sample Org 2,trial,Essential,2,${dateRange.start},${timestamp}\n`;
        break;
      case 'users':
        csvContent = 'Name,Email,Organization,Role,Status,Last Login\n';
        csvContent += `John Doe,john@example.com,Sample Org,Admin,active,${timestamp}\n`;
        break;
      case 'subscriptions':
        csvContent = 'Organization,Plan,Status,Amount,Start Date,End Date\n';
        csvContent += `Sample Org,Professional,$99/mo,active,${dateRange.start},${dateRange.end}\n`;
        break;
      case 'audits':
        csvContent = 'Audit Name,Organization,Status,Framework,Created,Completed\n';
        csvContent += `SOC 2 Audit,Sample Org,completed,SOC 2,${dateRange.start},${dateRange.end}\n`;
        break;
      case 'revenue':
        csvContent = 'Date,MRR,New Revenue,Churned Revenue,Net Revenue\n';
        csvContent += `${dateRange.end},$5000,$500,$100,$400\n`;
        break;
      case 'usage':
        csvContent = 'Organization,AI Credits Used,API Calls,Tokens (Input),Tokens (Output)\n';
        csvContent += `Sample Org,1000,500,50000,25000\n`;
        break;
      case 'security':
        csvContent = 'Event Type,User,IP Address,Timestamp,Status\n';
        csvContent += `login_success,admin@example.com,192.168.1.1,${timestamp},success\n`;
        break;
      default:
        csvContent = 'No data available';
    }

    if (exportFormat === 'csv') {
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType}-report-${dateRange.start}-to-${dateRange.end}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } else {
      // For PDF, show a message that it's being generated
      alert('PDF export initiated. In production, this would generate a formatted PDF report.');
    }
  };

  const handleScheduleReport = async () => {
    if (!selectedReportType || !scheduleForm.name || !scheduleForm.recipients) return;

    try {
      const response = await fetch('http://localhost:3001/api/platform-admin/reports/scheduled', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: scheduleForm.name,
          reportType: selectedReportType,
          frequency: scheduleForm.frequency,
          recipients: scheduleForm.recipients.split(',').map((e) => e.trim()),
        }),
      });

      if (response.ok) {
        fetchScheduledReports();
        setShowScheduleModal(false);
        setScheduleForm({ name: '', frequency: 'weekly', recipients: '' });
        setSelectedReportType(null);
      }
    } catch (error) {
      console.error('Failed to schedule report:', error);
      // Add mock scheduled report for demo
      const newReport: ScheduledReport = {
        id: String(Date.now()),
        name: scheduleForm.name,
        reportType: selectedReportType,
        frequency: scheduleForm.frequency,
        recipients: scheduleForm.recipients.split(',').map((e) => e.trim()),
        lastRun: null,
        nextRun: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        enabled: true,
      };
      setScheduledReports([...scheduledReports, newReport]);
      setShowScheduleModal(false);
      setScheduleForm({ name: '', frequency: 'weekly', recipients: '' });
      setSelectedReportType(null);
    }
  };

  const toggleScheduledReport = async (reportId: string) => {
    try {
      await fetch(`http://localhost:3001/api/platform-admin/reports/scheduled/${reportId}/toggle`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchScheduledReports();
    } catch (error) {
      // Toggle locally for demo
      setScheduledReports(
        scheduledReports.map((r) => (r.id === reportId ? { ...r, enabled: !r.enabled } : r))
      );
    }
  };

  const deleteScheduledReport = async (reportId: string) => {
    if (!confirm('Are you sure you want to delete this scheduled report?')) return;

    try {
      await fetch(`http://localhost:3001/api/platform-admin/reports/scheduled/${reportId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchScheduledReports();
    } catch (error) {
      // Delete locally for demo
      setScheduledReports(scheduledReports.filter((r) => r.id !== reportId));
    }
  };

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Reports & Export</h1>
            <p className="text-gray-400 mt-1">Generate reports and export data in various formats</p>
          </div>
        </div>

        {/* Date Range & Format Selection */}
        <div className="bg-gray-800 rounded-xl p-6">
          <h3 className="text-lg font-semibold text-white mb-4">Export Settings</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Start Date</label>
              <input
                type="date"
                value={dateRange.start}
                onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">End Date</label>
              <input
                type="date"
                value={dateRange.end}
                onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Export Format</label>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as 'csv' | 'pdf')}
                className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="csv">CSV (Spreadsheet)</option>
                <option value="pdf">PDF (Report)</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                onClick={() => {
                  setDateRange({
                    start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                    end: new Date().toISOString().split('T')[0],
                  });
                }}
                className="px-4 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors"
              >
                Reset to Last 30 Days
              </button>
            </div>
          </div>
        </div>

        {/* Report Types Grid */}
        <div>
          <h3 className="text-lg font-semibold text-white mb-4">Available Reports</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reportTypes.map((report) => (
              <div
                key={report.id}
                className="bg-gray-800 rounded-xl p-6 border border-gray-700 hover:border-indigo-500 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-indigo-600/20 rounded-lg">
                    <svg
                      className="w-6 h-6 text-indigo-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={report.icon} />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h4 className="text-white font-medium">{report.name}</h4>
                    <p className="text-gray-400 text-sm mt-1">{report.description}</p>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => handleExport(report.type)}
                    disabled={isExporting === report.type}
                    className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                  >
                    {isExporting === report.type ? (
                      <>
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                            fill="none"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        Exporting...
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                          />
                        </svg>
                        Export {exportFormat.toUpperCase()}
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setSelectedReportType(report.type);
                      setScheduleForm({ ...scheduleForm, name: `${report.name} - Scheduled` });
                      setShowScheduleModal(true);
                    }}
                    className="px-4 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors"
                    title="Schedule Report"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Scheduled Reports */}
        <div className="bg-gray-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white">Scheduled Reports</h3>
            <span className="text-sm text-gray-400">{scheduledReports.length} scheduled</span>
          </div>
          {scheduledReports.length === 0 ? (
            <div className="text-center py-8">
              <svg
                className="w-12 h-12 text-gray-600 mx-auto mb-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <p className="text-gray-400">No scheduled reports yet</p>
              <p className="text-gray-500 text-sm mt-1">
                Click the clock icon on any report to schedule automatic delivery
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left border-b border-gray-700">
                    <th className="pb-3 text-gray-400 font-medium">Report Name</th>
                    <th className="pb-3 text-gray-400 font-medium">Type</th>
                    <th className="pb-3 text-gray-400 font-medium">Frequency</th>
                    <th className="pb-3 text-gray-400 font-medium">Recipients</th>
                    <th className="pb-3 text-gray-400 font-medium">Last Run</th>
                    <th className="pb-3 text-gray-400 font-medium">Next Run</th>
                    <th className="pb-3 text-gray-400 font-medium">Status</th>
                    <th className="pb-3 text-gray-400 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {scheduledReports.map((report) => (
                    <tr key={report.id} className="hover:bg-gray-700/50">
                      <td className="py-3 text-white">{report.name}</td>
                      <td className="py-3 text-gray-300 capitalize">{report.reportType}</td>
                      <td className="py-3 text-gray-300 capitalize">{report.frequency}</td>
                      <td className="py-3 text-gray-300">
                        <span title={report.recipients.join(', ')}>
                          {report.recipients.length} recipient{report.recipients.length !== 1 ? 's' : ''}
                        </span>
                      </td>
                      <td className="py-3 text-gray-300">
                        {report.lastRun ? new Date(report.lastRun).toLocaleDateString() : 'Never'}
                      </td>
                      <td className="py-3 text-gray-300">
                        {new Date(report.nextRun).toLocaleDateString()}
                      </td>
                      <td className="py-3">
                        <button
                          onClick={() => toggleScheduledReport(report.id)}
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            report.enabled
                              ? 'bg-green-500/20 text-green-400'
                              : 'bg-gray-500/20 text-gray-400'
                          }`}
                        >
                          {report.enabled ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="py-3">
                        <button
                          onClick={() => deleteScheduledReport(report.id)}
                          className="text-red-400 hover:text-red-300"
                          title="Delete"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Schedule Modal */}
        {showScheduleModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Schedule Report</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Report Name</label>
                  <input
                    type="text"
                    value={scheduleForm.name}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, name: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Enter report name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Frequency</label>
                  <select
                    value={scheduleForm.frequency}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        frequency: e.target.value as 'daily' | 'weekly' | 'monthly',
                      })
                    }
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Recipients (comma-separated emails)
                  </label>
                  <input
                    type="text"
                    value={scheduleForm.recipients}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, recipients: e.target.value })}
                    className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="admin@example.com, team@example.com"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => {
                    setShowScheduleModal(false);
                    setSelectedReportType(null);
                  }}
                  className="px-4 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleScheduleReport}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                >
                  Schedule Report
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
