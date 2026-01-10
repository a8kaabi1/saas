import { useState, useEffect } from 'react';
import { PlatformAdminLayout } from './PlatformAdminLayout';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  variables: string[];
  category: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface EmailHistory {
  id: string;
  type: 'bulk' | 'organization';
  subject: string;
  recipientCount: number;
  organizationCount?: number;
  organizationName?: string;
  status: 'queued' | 'sending' | 'delivered' | 'failed';
  sentAt: string | null;
  deliveredCount: number;
  failedCount: number;
  openedCount: number;
  openRate?: number;
  createdAt: string;
  createdBy: string;
}

interface EmailStats {
  totalSent: number;
  totalDelivered: number;
  totalFailed: number;
  totalOpened: number;
  deliveryRate: number;
  openRate: number;
  lastWeek: { sent: number; delivered: number; opened: number };
  lastMonth: { sent: number; delivered: number; opened: number };
  byCategory: { category: string; count: number; openRate: number }[];
}

interface Organization {
  id: string;
  name: string;
  slug: string;
}

const PACKAGE_OPTIONS = [
  { value: 'free', label: 'Free' },
  { value: 'starter', label: 'Starter' },
  { value: 'professional', label: 'Professional' },
  { value: 'enterprise', label: 'Enterprise' },
];

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'trialing', label: 'Trialing' },
  { value: 'past_due', label: 'Past Due' },
  { value: 'canceled', label: 'Canceled' },
];

const CATEGORY_OPTIONS = [
  { value: 'onboarding', label: 'Onboarding' },
  { value: 'billing', label: 'Billing' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'system', label: 'System' },
  { value: 'general', label: 'General' },
];

type TabType = 'compose' | 'templates' | 'history';

export function PlatformAdminEmail() {
  const { token } = usePlatformAdmin();
  const [activeTab, setActiveTab] = useState<TabType>('compose');
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [history, setHistory] = useState<EmailHistory[]>([]);
  const [stats, setStats] = useState<EmailStats | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // Compose form state
  const [composeMode, setComposeMode] = useState<'organization' | 'bulk'>('bulk');
  const [selectedOrg, setSelectedOrg] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [targetPackages, setTargetPackages] = useState<string[]>([]);
  const [targetStatuses, setTargetStatuses] = useState<string[]>([]);

  // Template modal
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    subject: '',
    body: '',
    variables: '',
    category: 'general',
  });

  useEffect(() => {
    fetchData();
  }, [token]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [templatesRes, historyRes, statsRes, orgsRes] = await Promise.all([
        fetch(`${API_URL}/api/platform-admin/email/templates`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/api/platform-admin/email/history`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/api/platform-admin/email/stats`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/api/platform-admin/organizations`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (templatesRes.ok) {
        const data = await templatesRes.json();
        setTemplates(data.templates || []);
      }
      if (historyRes.ok) {
        const data = await historyRes.json();
        setHistory(data.emails || []);
      }
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (orgsRes.ok) {
        const data = await orgsRes.json();
        setOrganizations(data.organizations || []);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplate(templateId);
    const template = templates.find(t => t.id === templateId);
    if (template) {
      setSubject(template.subject);
      setBody(template.body);
    }
  };

  const handleSend = async () => {
    if (!subject || !body) {
      alert('Please provide subject and body');
      return;
    }

    setSending(true);
    try {
      const endpoint = composeMode === 'organization' ? '/api/platform-admin/email/send-to-org' : '/api/platform-admin/email/send-bulk';
      const payload = composeMode === 'organization'
        ? { organizationId: selectedOrg, subject, body }
        : { subject, body, targetPackages, targetStatuses };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (response.ok) {
        alert(data.message);
        // Reset form
        setSubject('');
        setBody('');
        setSelectedTemplate('');
        setSelectedOrg('');
        setTargetPackages([]);
        setTargetStatuses([]);
        fetchData();
      } else {
        alert(data.message || 'Failed to send email');
      }
    } catch (error) {
      console.error('Send email error:', error);
      alert('Failed to send email');
    } finally {
      setSending(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!templateForm.name || !templateForm.subject || !templateForm.body) {
      alert('Please fill in all required fields');
      return;
    }

    try {
      const url = editingTemplate
        ? `/api/platform-admin/email/templates/${editingTemplate.id}`
        : '/api/platform-admin/email/templates';

      const response = await fetch(url, {
        method: editingTemplate ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...templateForm,
          variables: templateForm.variables.split(',').map(v => v.trim()).filter(Boolean),
        }),
      });

      if (response.ok) {
        setShowTemplateModal(false);
        setEditingTemplate(null);
        setTemplateForm({ name: '', subject: '', body: '', variables: '', category: 'general' });
        fetchData();
      }
    } catch (error) {
      console.error('Save template error:', error);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('Are you sure you want to delete this template?')) return;

    try {
      await fetch(`${API_URL}/api/platform-admin/email/templates/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchData();
    } catch (error) {
      console.error('Delete template error:', error);
    }
  };

  const openEditTemplate = (template: EmailTemplate) => {
    setEditingTemplate(template);
    setTemplateForm({
      name: template.name,
      subject: template.subject,
      body: template.body,
      variables: template.variables.join(', '),
      category: template.category,
    });
    setShowTemplateModal(true);
  };

  const togglePackage = (pkg: string) => {
    setTargetPackages(prev =>
      prev.includes(pkg) ? prev.filter(p => p !== pkg) : [...prev, pkg]
    );
  };

  const toggleStatus = (status: string) => {
    setTargetStatuses(prev =>
      prev.includes(status) ? prev.filter(s => s !== status) : [...prev, status]
    );
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'delivered': return 'text-green-400 bg-green-500/20';
      case 'sending': return 'text-blue-400 bg-blue-500/20';
      case 'queued': return 'text-yellow-400 bg-yellow-500/20';
      case 'failed': return 'text-red-400 bg-red-500/20';
      default: return 'text-gray-400 bg-gray-500/20';
    }
  };

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-white">Email Tools</h1>
          <p className="text-gray-400 mt-1">Send emails to organizations and manage templates</p>
        </div>

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Total Sent</p>
              <p className="text-2xl font-bold text-white">{stats.totalSent}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Delivered</p>
              <p className="text-2xl font-bold text-green-400">{stats.totalDelivered}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Failed</p>
              <p className="text-2xl font-bold text-red-400">{stats.totalFailed}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Opened</p>
              <p className="text-2xl font-bold text-blue-400">{stats.totalOpened}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Delivery Rate</p>
              <p className="text-2xl font-bold text-white">{stats.deliveryRate}%</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Open Rate</p>
              <p className="text-2xl font-bold text-white">{stats.openRate}%</p>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="border-b border-gray-700">
          <nav className="flex gap-4">
            {[
              { key: 'compose', label: 'Compose', icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
              { key: 'templates', label: 'Templates', icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z' },
              { key: 'history', label: 'History', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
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

        {/* Compose Tab */}
        {activeTab === 'compose' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Compose Email</h3>

                {/* Mode Selection */}
                <div className="flex gap-4 mb-6">
                  <button
                    onClick={() => setComposeMode('bulk')}
                    className={`flex-1 py-3 rounded-lg border transition-colors ${
                      composeMode === 'bulk'
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-gray-900 border-gray-700 text-gray-400 hover:border-gray-600'
                    }`}
                  >
                    <svg className="w-5 h-5 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    Bulk Email
                  </button>
                  <button
                    onClick={() => setComposeMode('organization')}
                    className={`flex-1 py-3 rounded-lg border transition-colors ${
                      composeMode === 'organization'
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-gray-900 border-gray-700 text-gray-400 hover:border-gray-600'
                    }`}
                  >
                    <svg className="w-5 h-5 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                    Single Organization
                  </button>
                </div>

                {/* Organization Selection (for single org mode) */}
                {composeMode === 'organization' && (
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-300 mb-2">Select Organization</label>
                    <select
                      value={selectedOrg}
                      onChange={(e) => setSelectedOrg(e.target.value)}
                      className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                    >
                      <option value="">Choose an organization...</option>
                      {organizations.map(org => (
                        <option key={org.id} value={org.id}>{org.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Target Segments (for bulk mode) */}
                {composeMode === 'bulk' && (
                  <>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        Target Packages <span className="text-gray-500">(leave empty for all)</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {PACKAGE_OPTIONS.map(pkg => (
                          <button
                            key={pkg.value}
                            onClick={() => togglePackage(pkg.value)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                              targetPackages.includes(pkg.value)
                                ? 'bg-indigo-600 text-white'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                            }`}
                          >
                            {pkg.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        Target Statuses <span className="text-gray-500">(leave empty for all)</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {STATUS_OPTIONS.map(status => (
                          <button
                            key={status.value}
                            onClick={() => toggleStatus(status.value)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                              targetStatuses.includes(status.value)
                                ? 'bg-indigo-600 text-white'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                            }`}
                          >
                            {status.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* Template Selection */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-300 mb-2">Use Template (Optional)</label>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => handleTemplateSelect(e.target.value)}
                    className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  >
                    <option value="">Start from scratch...</option>
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>

                {/* Subject */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-300 mb-2">Subject *</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                    placeholder="Email subject..."
                  />
                </div>

                {/* Body */}
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-300 mb-2">Body *</label>
                  <textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    rows={10}
                    className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white font-mono text-sm"
                    placeholder="Email body (HTML supported)..."
                  />
                </div>

                {/* Send Button */}
                <button
                  onClick={handleSend}
                  disabled={sending || !subject || !body || (composeMode === 'organization' && !selectedOrg)}
                  className="w-full py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {sending ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                      Sending...
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                      </svg>
                      Send Email
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Preview */}
            <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
              <h3 className="text-lg font-semibold text-white mb-4">Preview</h3>
              <div className="bg-white rounded-lg p-4 text-gray-900">
                <div className="border-b pb-2 mb-4">
                  <p className="font-semibold">{subject || 'Email Subject'}</p>
                </div>
                <div
                  className="prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{ __html: body || '<p class="text-gray-400">Email body preview...</p>' }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Templates Tab */}
        {activeTab === 'templates' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold text-white">Email Templates</h3>
              <button
                onClick={() => {
                  setEditingTemplate(null);
                  setTemplateForm({ name: '', subject: '', body: '', variables: '', category: 'general' });
                  setShowTemplateModal(true);
                }}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                New Template
              </button>
            </div>

            {loading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
              </div>
            ) : templates.length === 0 ? (
              <div className="bg-gray-800 rounded-lg border border-gray-700 p-12 text-center">
                <p className="text-gray-400">No templates found. Create your first template.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {templates.map(template => (
                  <div key={template.id} className="bg-gray-800 rounded-lg border border-gray-700 p-6">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h4 className="text-white font-semibold">{template.name}</h4>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-700 text-gray-300">
                          {template.category}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => openEditTemplate(template)}
                          className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDeleteTemplate(template.id)}
                          className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-gray-700 rounded"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                    <p className="text-gray-400 text-sm mb-2">Subject: {template.subject}</p>
                    {template.variables.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {template.variables.map(v => (
                          <span key={v} className="text-xs px-1.5 py-0.5 bg-indigo-500/20 text-indigo-400 rounded">
                            {`{{${v}}}`}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-white">Email History</h3>

            {loading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
              </div>
            ) : history.length === 0 ? (
              <div className="bg-gray-800 rounded-lg border border-gray-700 p-12 text-center">
                <p className="text-gray-400">No emails sent yet.</p>
              </div>
            ) : (
              <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-900">
                      <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Subject</th>
                      <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Type</th>
                      <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Recipients</th>
                      <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Status</th>
                      <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Open Rate</th>
                      <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">Sent At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                    {history.map(email => (
                      <tr key={email.id} className="hover:bg-gray-700/50">
                        <td className="px-4 py-3 text-white">{email.subject}</td>
                        <td className="px-4 py-3">
                          <span className="text-xs px-2 py-1 rounded-full bg-gray-700 text-gray-300">
                            {email.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-300">
                          {email.recipientCount}
                          {email.organizationCount && ` (${email.organizationCount} orgs)`}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-1 rounded-full ${getStatusColor(email.status)}`}>
                            {email.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-300">
                          {email.openRate ? `${email.openRate}%` : '-'}
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-sm">
                          {email.sentAt ? new Date(email.sentAt).toLocaleString() : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Template Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-gray-800 rounded-xl border border-gray-700 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-700">
              <h2 className="text-xl font-semibold text-white">
                {editingTemplate ? 'Edit Template' : 'Create Template'}
              </h2>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Name *</label>
                <input
                  type="text"
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  placeholder="Template name..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Category</label>
                <select
                  value={templateForm.category}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, category: e.target.value }))}
                  className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                >
                  {CATEGORY_OPTIONS.map(cat => (
                    <option key={cat.value} value={cat.value}>{cat.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Subject *</label>
                <input
                  type="text"
                  value={templateForm.subject}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, subject: e.target.value }))}
                  className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  placeholder="Email subject..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Body * (HTML)</label>
                <textarea
                  value={templateForm.body}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, body: e.target.value }))}
                  rows={8}
                  className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white font-mono text-sm"
                  placeholder="<h1>Hello {{user_name}}</h1>..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Variables <span className="text-gray-500">(comma-separated)</span>
                </label>
                <input
                  type="text"
                  value={templateForm.variables}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, variables: e.target.value }))}
                  className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  placeholder="user_name, organization_name, ..."
                />
              </div>
            </div>
            <div className="p-6 border-t border-gray-700 flex justify-end gap-3">
              <button
                onClick={() => setShowTemplateModal(false)}
                className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveTemplate}
                disabled={!templateForm.name || !templateForm.subject || !templateForm.body}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {editingTemplate ? 'Update Template' : 'Create Template'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PlatformAdminLayout>
  );
}
