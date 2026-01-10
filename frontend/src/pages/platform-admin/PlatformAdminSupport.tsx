import { useState, useEffect } from 'react';
import { PlatformAdminLayout } from './PlatformAdminLayout';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface Ticket {
  id: string;
  subject: string;
  description: string;
  status: 'open' | 'pending' | 'closed';
  priority: 'urgent' | 'high' | 'medium' | 'low';
  category: string;
  organizationId: string;
  organizationName: string;
  userId: string;
  userName: string;
  userEmail: string;
  assignedTo: string | null;
  assignedToName: string | null;
  createdAt: string;
  updatedAt: string;
  responseCount: number;
  lastResponse: string | null;
  resolution?: string;
}

interface SupportStats {
  totalTickets: number;
  openTickets: number;
  pendingTickets: number;
  closedTickets: number;
  avgResponseTime: string;
  avgResolutionTime: string;
  ticketsByPriority: { urgent: number; high: number; medium: number; low: number };
  ticketsByCategory: Record<string, number>;
  ticketsTrend: { date: string; opened: number; closed: number }[];
  satisfactionScore: number;
  satisfactionResponses: number;
  topAgents: { name: string; resolved: number; avgTime: string }[];
}

interface Admin {
  id: string;
  fullName: string;
  email: string;
}

type TabType = 'tickets' | 'metrics';

export function PlatformAdminSupport() {
  const { token } = usePlatformAdmin();
  const [activeTab, setActiveTab] = useState<TabType>('tickets');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [stats, setStats] = useState<SupportStats | null>(null);
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [assignedFilter, setAssignedFilter] = useState('all');

  // Ticket detail modal
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [isInternalReply, setIsInternalReply] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    fetchData();
  }, [token, statusFilter, priorityFilter, assignedFilter]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (priorityFilter !== 'all') params.append('priority', priorityFilter);
      if (assignedFilter !== 'all') params.append('assignedTo', assignedFilter);

      const [ticketsRes, statsRes, adminsRes] = await Promise.all([
        fetch(`${API_URL}/api/platform-admin/support/tickets?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/api/platform-admin/support/stats`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/api/platform-admin/support/admins`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (ticketsRes.ok) {
        const data = await ticketsRes.json();
        setTickets(data.tickets || []);
      }
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (adminsRes.ok) {
        const data = await adminsRes.json();
        setAdmins(data.admins || []);
      }
    } catch (error) {
      console.error('Failed to fetch support data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAssign = async (ticketId: string, adminId: string | null) => {
    try {
      await fetch(`${API_URL}/api/platform-admin/support/tickets/${ticketId}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ adminId }),
      });
      fetchData();
    } catch (error) {
      console.error('Failed to assign ticket:', error);
    }
  };

  const handleStatusChange = async (ticketId: string, status: string) => {
    try {
      await fetch(`${API_URL}/api/platform-admin/support/tickets/${ticketId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      fetchData();
    } catch (error) {
      console.error('Failed to update status:', error);
    }
  };

  const handleReply = async () => {
    if (!selectedTicket || !replyContent.trim()) return;

    setSendingReply(true);
    try {
      await fetch(`${API_URL}/api/platform-admin/support/tickets/${selectedTicket.id}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: replyContent, isInternal: isInternalReply }),
      });
      setReplyContent('');
      setIsInternalReply(false);
      alert('Reply sent successfully');
    } catch (error) {
      console.error('Failed to send reply:', error);
    } finally {
      setSendingReply(false);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'high': return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
      case 'medium': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      case 'low': return 'bg-green-500/20 text-green-400 border-green-500/30';
      default: return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-blue-500/20 text-blue-400';
      case 'pending': return 'bg-yellow-500/20 text-yellow-400';
      case 'closed': return 'bg-gray-500/20 text-gray-400';
      default: return 'bg-gray-500/20 text-gray-400';
    }
  };

  const getCategoryLabel = (category: string) => {
    const labels: Record<string, string> = {
      technical: 'Technical',
      billing: 'Billing',
      feature_request: 'Feature Request',
      integration: 'Integration',
      general: 'General',
    };
    return labels[category] || category;
  };

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-white">Support Center</h1>
          <p className="text-gray-400 mt-1">Manage support tickets and track customer issues</p>
        </div>

        {/* Quick Stats */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Total Tickets</p>
              <p className="text-2xl font-bold text-white">{stats.totalTickets}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Open</p>
              <p className="text-2xl font-bold text-blue-400">{stats.openTickets}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Pending</p>
              <p className="text-2xl font-bold text-yellow-400">{stats.pendingTickets}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Closed</p>
              <p className="text-2xl font-bold text-gray-400">{stats.closedTickets}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Avg Response</p>
              <p className="text-2xl font-bold text-green-400">{stats.avgResponseTime}</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-gray-400 text-sm">Satisfaction</p>
              <p className="text-2xl font-bold text-indigo-400">{stats.satisfactionScore}/5</p>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="border-b border-gray-700">
          <nav className="flex gap-4">
            {[
              { key: 'tickets', label: 'Tickets', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2' },
              { key: 'metrics', label: 'Metrics', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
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

        {/* Tickets Tab */}
        {activeTab === 'tickets' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-wrap gap-4">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-300"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="pending">Pending</option>
                <option value="closed">Closed</option>
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-300"
              >
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                value={assignedFilter}
                onChange={(e) => setAssignedFilter(e.target.value)}
                className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-300"
              >
                <option value="all">All Assignments</option>
                <option value="unassigned">Unassigned</option>
                {admins.map(admin => (
                  <option key={admin.id} value={admin.id}>{admin.fullName}</option>
                ))}
              </select>
            </div>

            {/* Tickets List */}
            {loading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
              </div>
            ) : tickets.length === 0 ? (
              <div className="bg-gray-800 rounded-lg border border-gray-700 p-12 text-center">
                <p className="text-gray-400">No tickets found matching the filters.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {tickets.map(ticket => (
                  <div
                    key={ticket.id}
                    className="bg-gray-800 rounded-lg border border-gray-700 p-4 hover:border-gray-600 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-gray-500 text-sm font-mono">{ticket.id}</span>
                          <span className={`px-2 py-0.5 text-xs rounded-full border ${getPriorityColor(ticket.priority)}`}>
                            {ticket.priority.toUpperCase()}
                          </span>
                          <span className={`px-2 py-0.5 text-xs rounded-full ${getStatusColor(ticket.status)}`}>
                            {ticket.status}
                          </span>
                          <span className="px-2 py-0.5 text-xs rounded-full bg-gray-700 text-gray-300">
                            {getCategoryLabel(ticket.category)}
                          </span>
                        </div>
                        <h3
                          className="text-white font-medium cursor-pointer hover:text-indigo-400"
                          onClick={() => setSelectedTicket(ticket)}
                        >
                          {ticket.subject}
                        </h3>
                        <p className="text-gray-400 text-sm mt-1 line-clamp-1">{ticket.description}</p>
                        <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
                          <span>{ticket.userName} ({ticket.organizationName})</span>
                          <span>{ticket.responseCount} responses</span>
                          <span>Created {new Date(ticket.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <select
                          value={ticket.assignedTo || ''}
                          onChange={(e) => handleAssign(ticket.id, e.target.value || null)}
                          className="px-2 py-1 bg-gray-900 border border-gray-700 rounded text-sm text-gray-300"
                        >
                          <option value="">Unassigned</option>
                          {admins.map(admin => (
                            <option key={admin.id} value={admin.id}>{admin.fullName}</option>
                          ))}
                        </select>
                        <select
                          value={ticket.status}
                          onChange={(e) => handleStatusChange(ticket.id, e.target.value)}
                          className="px-2 py-1 bg-gray-900 border border-gray-700 rounded text-sm text-gray-300"
                        >
                          <option value="open">Open</option>
                          <option value="pending">Pending</option>
                          <option value="closed">Closed</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Metrics Tab */}
        {activeTab === 'metrics' && stats && (
          <div className="space-y-6">
            {/* Priority & Category Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Tickets by Priority</h3>
                <div className="space-y-3">
                  {Object.entries(stats.ticketsByPriority).map(([priority, count]) => (
                    <div key={priority} className="flex items-center justify-between">
                      <span className={`px-2 py-1 text-xs rounded-full border ${getPriorityColor(priority)}`}>
                        {priority.toUpperCase()}
                      </span>
                      <div className="flex-1 mx-4">
                        <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${priority === 'urgent' ? 'bg-red-500' : priority === 'high' ? 'bg-orange-500' : priority === 'medium' ? 'bg-yellow-500' : 'bg-green-500'}`}
                            style={{ width: `${(count / stats.openTickets) * 100}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-white font-medium">{count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Tickets by Category</h3>
                <div className="space-y-3">
                  {Object.entries(stats.ticketsByCategory).map(([category, count]) => (
                    <div key={category} className="flex items-center justify-between">
                      <span className="text-gray-300">{getCategoryLabel(category)}</span>
                      <div className="flex-1 mx-4">
                        <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-500"
                            style={{ width: `${(count / stats.totalTickets) * 100}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-white font-medium">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Ticket Trend */}
            <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
              <h3 className="text-lg font-semibold text-white mb-4">Ticket Trend (Last 7 Days)</h3>
              <div className="flex items-end justify-between h-32 gap-2">
                {stats.ticketsTrend.map((day, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full flex gap-1 justify-center" style={{ height: '100px' }}>
                      <div
                        className="w-3 bg-blue-500 rounded-t"
                        style={{ height: `${(day.opened / 10) * 100}%` }}
                        title={`Opened: ${day.opened}`}
                      />
                      <div
                        className="w-3 bg-green-500 rounded-t"
                        style={{ height: `${(day.closed / 10) * 100}%` }}
                        title={`Closed: ${day.closed}`}
                      />
                    </div>
                    <span className="text-xs text-gray-500">{new Date(day.date).toLocaleDateString('en-US', { weekday: 'short' })}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-center gap-6 mt-4">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-blue-500 rounded"></div>
                  <span className="text-sm text-gray-400">Opened</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-green-500 rounded"></div>
                  <span className="text-sm text-gray-400">Closed</span>
                </div>
              </div>
            </div>

            {/* Top Agents */}
            <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
              <h3 className="text-lg font-semibold text-white mb-4">Top Support Agents</h3>
              <div className="space-y-3">
                {stats.topAgents.map((agent, i) => (
                  <div key={i} className="flex items-center justify-between p-3 bg-gray-900 rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-indigo-600 rounded-full flex items-center justify-center text-white font-medium">
                        {i + 1}
                      </div>
                      <span className="text-white">{agent.name}</span>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="text-center">
                        <p className="text-white font-semibold">{agent.resolved}</p>
                        <p className="text-xs text-gray-500">Resolved</p>
                      </div>
                      <div className="text-center">
                        <p className="text-white font-semibold">{agent.avgTime}</p>
                        <p className="text-xs text-gray-500">Avg Time</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Ticket Detail Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-gray-800 rounded-xl border border-gray-700 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-700 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-gray-500 font-mono">{selectedTicket.id}</span>
                  <span className={`px-2 py-0.5 text-xs rounded-full border ${getPriorityColor(selectedTicket.priority)}`}>
                    {selectedTicket.priority.toUpperCase()}
                  </span>
                  <span className={`px-2 py-0.5 text-xs rounded-full ${getStatusColor(selectedTicket.status)}`}>
                    {selectedTicket.status}
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-white">{selectedTicket.subject}</h2>
              </div>
              <button
                onClick={() => setSelectedTicket(null)}
                className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Ticket Info */}
              <div className="grid grid-cols-2 gap-4 p-4 bg-gray-900 rounded-lg">
                <div>
                  <p className="text-xs text-gray-500">From</p>
                  <p className="text-white">{selectedTicket.userName}</p>
                  <p className="text-gray-400 text-sm">{selectedTicket.userEmail}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Organization</p>
                  <p className="text-white">{selectedTicket.organizationName}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Created</p>
                  <p className="text-white">{new Date(selectedTicket.createdAt).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Assigned To</p>
                  <p className="text-white">{selectedTicket.assignedToName || 'Unassigned'}</p>
                </div>
              </div>

              {/* Description */}
              <div className="p-4 bg-gray-900 rounded-lg">
                <p className="text-xs text-gray-500 mb-2">Description</p>
                <p className="text-gray-300">{selectedTicket.description}</p>
              </div>

              {/* Reply Section */}
              <div className="space-y-3">
                <h3 className="text-white font-medium">Send Reply</h3>
                <textarea
                  value={replyContent}
                  onChange={(e) => setReplyContent(e.target.value)}
                  rows={4}
                  className="w-full px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                  placeholder="Type your reply..."
                />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm text-gray-400">
                    <input
                      type="checkbox"
                      checked={isInternalReply}
                      onChange={(e) => setIsInternalReply(e.target.checked)}
                      className="rounded border-gray-700 bg-gray-900 text-indigo-600"
                    />
                    Internal note (not visible to customer)
                  </label>
                  <button
                    onClick={handleReply}
                    disabled={!replyContent.trim() || sendingReply}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {sendingReply ? 'Sending...' : 'Send Reply'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </PlatformAdminLayout>
  );
}
