import { useState } from 'react';
import { PlatformAdminLayout } from './PlatformAdminLayout';

interface AdminTask {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  assignedTo: string;
  assignedBy: string;
  entityType: 'organization' | 'user' | 'ticket' | 'general';
  entityId?: string;
  entityName?: string;
  dueDate: string;
  createdAt: string;
  completedAt?: string;
}

interface InternalNote {
  id: string;
  entityType: 'organization' | 'user' | 'ticket';
  entityId: string;
  entityName: string;
  content: string;
  authorId: string;
  authorName: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

interface HandoffNote {
  id: string;
  fromAdminId: string;
  fromAdminName: string;
  toAdminId: string;
  toAdminName: string;
  subject: string;
  content: string;
  relatedEntities: { type: string; id: string; name: string }[];
  isRead: boolean;
  createdAt: string;
}

interface ActivityItem {
  id: string;
  type: 'note_added' | 'task_created' | 'task_completed' | 'handoff_sent' | 'entity_updated';
  adminName: string;
  description: string;
  entityType?: string;
  entityName?: string;
  timestamp: string;
}

// Mock data
const mockTasks: AdminTask[] = [
  { id: '1', title: 'Review TechCorp billing dispute', description: 'Customer claims they were double charged for January', priority: 'high', status: 'in_progress', assignedTo: 'Bob Billing', assignedBy: 'Sarah Support', entityType: 'organization', entityId: 'org1', entityName: 'TechCorp Inc', dueDate: '2024-01-12', createdAt: '2024-01-10T10:00:00Z' },
  { id: '2', title: 'Complete security audit for FinanceAI', description: 'Annual security review requested', priority: 'urgent', status: 'pending', assignedTo: 'System Administrator', assignedBy: 'Test Admin', entityType: 'organization', entityId: 'org2', entityName: 'FinanceAI Corp', dueDate: '2024-01-11', createdAt: '2024-01-10T08:00:00Z' },
  { id: '3', title: 'Follow up with user migration request', description: 'User wants to move to different org', priority: 'medium', status: 'pending', assignedTo: 'Sarah Support', assignedBy: 'System Administrator', entityType: 'user', entityId: 'user1', entityName: 'john@techcorp.com', dueDate: '2024-01-13', createdAt: '2024-01-09T15:00:00Z' },
  { id: '4', title: 'Update knowledge base article', description: 'Add new EU AI Act compliance guide', priority: 'low', status: 'completed', assignedTo: 'Test Admin', assignedBy: 'System Administrator', entityType: 'general', dueDate: '2024-01-10', createdAt: '2024-01-08T11:00:00Z', completedAt: '2024-01-10T09:30:00Z' },
  { id: '5', title: 'Investigate slow API response times', description: 'Multiple orgs reporting latency issues', priority: 'high', status: 'in_progress', assignedTo: 'System Administrator', assignedBy: 'Sarah Support', entityType: 'general', dueDate: '2024-01-11', createdAt: '2024-01-10T14:00:00Z' },
];

const mockNotes: InternalNote[] = [
  { id: '1', entityType: 'organization', entityId: 'org1', entityName: 'TechCorp Inc', content: 'Customer has been having billing issues since November. They\'re on the Professional plan but may need custom pricing due to volume.', authorId: '4', authorName: 'Bob Billing', isPinned: true, createdAt: '2024-01-10T09:00:00Z', updatedAt: '2024-01-10T09:00:00Z' },
  { id: '2', entityType: 'organization', entityId: 'org1', entityName: 'TechCorp Inc', content: 'Had a call with their CTO. They want to expand to 50+ users by Q2. Need to discuss enterprise plan.', authorId: '3', authorName: 'Sarah Support', isPinned: false, createdAt: '2024-01-09T14:30:00Z', updatedAt: '2024-01-09T14:30:00Z' },
  { id: '3', entityType: 'user', entityId: 'user1', entityName: 'john@techcorp.com', content: 'This user is the primary contact for TechCorp. VIP treatment requested by management.', authorId: '1', authorName: 'System Administrator', isPinned: true, createdAt: '2024-01-08T11:00:00Z', updatedAt: '2024-01-08T11:00:00Z' },
  { id: '4', entityType: 'organization', entityId: 'org2', entityName: 'FinanceAI Corp', content: 'Enterprise customer - requires SOC 2 compliance documentation for their auditors.', authorId: '1', authorName: 'System Administrator', isPinned: true, createdAt: '2024-01-07T10:00:00Z', updatedAt: '2024-01-07T10:00:00Z' },
  { id: '5', entityType: 'ticket', entityId: 'ticket1', entityName: 'Ticket #1234', content: 'Customer reached out via phone as well. Very frustrated - escalate if not resolved by EOD.', authorId: '3', authorName: 'Sarah Support', isPinned: false, createdAt: '2024-01-10T16:00:00Z', updatedAt: '2024-01-10T16:00:00Z' },
];

const mockHandoffs: HandoffNote[] = [
  { id: '1', fromAdminId: '3', fromAdminName: 'Sarah Support', toAdminId: '2', toAdminName: 'Test Admin', subject: 'TechCorp escalation - need help', content: 'Hey, TechCorp is having ongoing issues that I can\'t resolve. They need someone with more access to look at their billing history and potentially adjust their plan. The main contact is John and he\'s quite frustrated at this point. Please prioritize when you can.', relatedEntities: [{ type: 'organization', id: 'org1', name: 'TechCorp Inc' }, { type: 'ticket', id: 'ticket1', name: 'Ticket #1234' }], isRead: false, createdAt: '2024-01-10T17:00:00Z' },
  { id: '2', fromAdminId: '1', fromAdminName: 'System Administrator', toAdminId: '3', toAdminName: 'Sarah Support', subject: 'Shift handoff - ongoing issues', content: 'End of day handoff: FinanceAI security audit is ongoing, TechCorp billing issue still unresolved, and we have 3 new tickets that came in this afternoon. The API latency issue seems to be related to our DB connection pool - engineering is looking into it.', relatedEntities: [{ type: 'organization', id: 'org2', name: 'FinanceAI Corp' }], isRead: true, createdAt: '2024-01-10T18:00:00Z' },
  { id: '3', fromAdminId: '4', fromAdminName: 'Bob Billing', toAdminId: '1', toAdminName: 'System Administrator', subject: 'Refund approval needed', content: 'Need your approval for a $599 refund to StartupXYZ. They were charged twice due to a payment gateway glitch. I\'ve documented everything in the ticket.', relatedEntities: [{ type: 'ticket', id: 'ticket2', name: 'Ticket #1245' }], isRead: true, createdAt: '2024-01-10T15:30:00Z' },
];

const mockActivities: ActivityItem[] = [
  { id: '1', type: 'handoff_sent', adminName: 'Sarah Support', description: 'sent a handoff note to Test Admin', timestamp: '2024-01-10T17:00:00Z' },
  { id: '2', type: 'note_added', adminName: 'Sarah Support', description: 'added a note', entityType: 'ticket', entityName: 'Ticket #1234', timestamp: '2024-01-10T16:00:00Z' },
  { id: '3', type: 'task_created', adminName: 'Sarah Support', description: 'assigned a task to System Administrator', timestamp: '2024-01-10T14:00:00Z' },
  { id: '4', type: 'task_completed', adminName: 'Test Admin', description: 'completed task "Update knowledge base article"', timestamp: '2024-01-10T09:30:00Z' },
  { id: '5', type: 'note_added', adminName: 'Bob Billing', description: 'added a note', entityType: 'organization', entityName: 'TechCorp Inc', timestamp: '2024-01-10T09:00:00Z' },
  { id: '6', type: 'entity_updated', adminName: 'System Administrator', description: 'updated organization settings', entityType: 'organization', entityName: 'FinanceAI Corp', timestamp: '2024-01-10T08:30:00Z' },
];

const priorityColors: Record<AdminTask['priority'], string> = {
  low: 'bg-gray-500/20 text-gray-400',
  medium: 'bg-blue-500/20 text-blue-400',
  high: 'bg-orange-500/20 text-orange-400',
  urgent: 'bg-red-500/20 text-red-400',
};

const statusColors: Record<AdminTask['status'], string> = {
  pending: 'bg-yellow-500/20 text-yellow-400',
  in_progress: 'bg-blue-500/20 text-blue-400',
  completed: 'bg-green-500/20 text-green-400',
  cancelled: 'bg-gray-500/20 text-gray-400',
};

const entityTypeColors: Record<string, string> = {
  organization: 'bg-purple-500/20 text-purple-400',
  user: 'bg-cyan-500/20 text-cyan-400',
  ticket: 'bg-orange-500/20 text-orange-400',
  general: 'bg-gray-500/20 text-gray-400',
};

export function PlatformAdminCollaboration() {
  const [activeTab, setActiveTab] = useState<'tasks' | 'notes' | 'handoffs' | 'activity'>('tasks');
  const [tasks, setTasks] = useState<AdminTask[]>(mockTasks);
  const [notes] = useState<InternalNote[]>(mockNotes);
  const [handoffs, setHandoffs] = useState<HandoffNote[]>(mockHandoffs);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [showHandoffModal, setShowHandoffModal] = useState(false);
  const [taskFilter, setTaskFilter] = useState<'all' | 'my' | 'pending' | 'completed'>('all');
  const [noteFilter, setNoteFilter] = useState<InternalNote['entityType'] | 'all'>('all');

  const filteredTasks = tasks.filter(t => {
    if (taskFilter === 'my') return t.assignedTo === 'Test Admin';
    if (taskFilter === 'pending') return t.status === 'pending' || t.status === 'in_progress';
    if (taskFilter === 'completed') return t.status === 'completed';
    return true;
  });

  const filteredNotes = noteFilter === 'all' ? notes : notes.filter(n => n.entityType === noteFilter);

  const unreadHandoffs = handoffs.filter(h => !h.isRead).length;

  const handleMarkHandoffRead = (id: string) => {
    setHandoffs(handoffs.map(h => h.id === id ? { ...h, isRead: true } : h));
  };

  const handleUpdateTaskStatus = (id: string, status: AdminTask['status']) => {
    setTasks(tasks.map(t => t.id === id ? { ...t, status, completedAt: status === 'completed' ? new Date().toISOString() : undefined } : t));
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString();
  };

  const formatRelativeTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  const tabs = [
    { id: 'tasks', label: 'Tasks', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4', badge: tasks.filter(t => t.status === 'pending' || t.status === 'in_progress').length },
    { id: 'notes', label: 'Notes', icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
    { id: 'handoffs', label: 'Handoffs', icon: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4', badge: unreadHandoffs },
    { id: 'activity', label: 'Activity', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  ];

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-white">Collaboration</h1>
            <p className="text-gray-400 mt-1">Internal notes, task assignments, and handoffs between admins</p>
          </div>
          <div className="flex gap-2">
            {activeTab === 'tasks' && (
              <button
                onClick={() => setShowTaskModal(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                New Task
              </button>
            )}
            {activeTab === 'notes' && (
              <button
                onClick={() => setShowNoteModal(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Note
              </button>
            )}
            {activeTab === 'handoffs' && (
              <button
                onClick={() => setShowHandoffModal(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                New Handoff
              </button>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-gray-400 text-sm">Open Tasks</div>
            <div className="text-2xl font-bold text-white mt-1">{tasks.filter(t => t.status !== 'completed' && t.status !== 'cancelled').length}</div>
          </div>
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-gray-400 text-sm">Urgent Tasks</div>
            <div className="text-2xl font-bold text-red-400 mt-1">{tasks.filter(t => t.priority === 'urgent' && t.status !== 'completed').length}</div>
          </div>
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-gray-400 text-sm">Unread Handoffs</div>
            <div className="text-2xl font-bold text-yellow-400 mt-1">{unreadHandoffs}</div>
          </div>
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-gray-400 text-sm">Total Notes</div>
            <div className="text-2xl font-bold text-white mt-1">{notes.length}</div>
          </div>
        </div>

        {/* Tabs */}
        <nav className="flex gap-2 border-b border-gray-700 pb-2">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-t-lg transition-colors relative ${
                activeTab === tab.id
                  ? 'bg-gray-800 text-white border-b-2 border-indigo-500'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tab.icon} />
              </svg>
              {tab.label}
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="px-1.5 py-0.5 bg-red-500 text-white text-xs rounded-full">{tab.badge}</span>
              )}
            </button>
          ))}
        </nav>

        {/* Tasks Tab */}
        {activeTab === 'tasks' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex gap-2">
              {(['all', 'my', 'pending', 'completed'] as const).map(filter => (
                <button
                  key={filter}
                  onClick={() => setTaskFilter(filter)}
                  className={`px-3 py-1.5 rounded-lg text-sm capitalize transition-colors ${
                    taskFilter === filter ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  {filter === 'my' ? 'My Tasks' : filter}
                </button>
              ))}
            </div>

            {/* Tasks List */}
            <div className="space-y-3">
              {filteredTasks.map(task => (
                <div key={task.id} className="bg-gray-800 rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-white font-medium">{task.title}</h3>
                        <span className={`px-2 py-0.5 rounded text-xs ${priorityColors[task.priority]}`}>
                          {task.priority}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-xs ${statusColors[task.status]}`}>
                          {task.status.replace('_', ' ')}
                        </span>
                        {task.entityName && (
                          <span className={`px-2 py-0.5 rounded text-xs ${entityTypeColors[task.entityType]}`}>
                            {task.entityName}
                          </span>
                        )}
                      </div>
                      <p className="text-gray-400 text-sm mt-1">{task.description}</p>
                      <div className="flex items-center gap-4 mt-2 text-sm">
                        <span className="text-gray-500">Assigned to: <span className="text-gray-300">{task.assignedTo}</span></span>
                        <span className="text-gray-500">Due: <span className={`${new Date(task.dueDate) < new Date() && task.status !== 'completed' ? 'text-red-400' : 'text-gray-300'}`}>{formatDate(task.dueDate)}</span></span>
                      </div>
                    </div>
                    {task.status !== 'completed' && task.status !== 'cancelled' && (
                      <div className="flex gap-2">
                        {task.status === 'pending' && (
                          <button
                            onClick={() => handleUpdateTaskStatus(task.id, 'in_progress')}
                            className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded"
                          >
                            Start
                          </button>
                        )}
                        <button
                          onClick={() => handleUpdateTaskStatus(task.id, 'completed')}
                          className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-sm rounded"
                        >
                          Complete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Notes Tab */}
        {activeTab === 'notes' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex gap-2">
              <button
                onClick={() => setNoteFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                  noteFilter === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                }`}
              >
                All
              </button>
              {(['organization', 'user', 'ticket'] as const).map(type => (
                <button
                  key={type}
                  onClick={() => setNoteFilter(type)}
                  className={`px-3 py-1.5 rounded-lg text-sm capitalize transition-colors ${
                    noteFilter === type ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  {type}s
                </button>
              ))}
            </div>

            {/* Notes List */}
            <div className="space-y-3">
              {filteredNotes.map(note => (
                <div key={note.id} className={`bg-gray-800 rounded-lg p-4 ${note.isPinned ? 'border-l-4 border-yellow-500' : ''}`}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-xs ${entityTypeColors[note.entityType]}`}>
                          {note.entityType}
                        </span>
                        <span className="text-white font-medium">{note.entityName}</span>
                        {note.isPinned && (
                          <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
                          </svg>
                        )}
                      </div>
                      <p className="text-gray-300 mt-2">{note.content}</p>
                      <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
                        <span>By {note.authorName}</span>
                        <span>{formatRelativeTime(note.createdAt)}</span>
                      </div>
                    </div>
                    <button className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded">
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

        {/* Handoffs Tab */}
        {activeTab === 'handoffs' && (
          <div className="space-y-3">
            {handoffs.map(handoff => (
              <div
                key={handoff.id}
                className={`bg-gray-800 rounded-lg p-4 ${!handoff.isRead ? 'border-l-4 border-indigo-500' : ''}`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 bg-indigo-600 rounded-full flex items-center justify-center text-white text-sm font-medium">
                        {handoff.fromAdminName.charAt(0)}
                      </div>
                      <div>
                        <span className="text-white font-medium">{handoff.fromAdminName}</span>
                        <span className="text-gray-400 mx-2">→</span>
                        <span className="text-white font-medium">{handoff.toAdminName}</span>
                      </div>
                      {!handoff.isRead && (
                        <span className="px-2 py-0.5 bg-indigo-500 text-white text-xs rounded">New</span>
                      )}
                    </div>
                    <h3 className="text-white font-medium">{handoff.subject}</h3>
                    <p className="text-gray-400 mt-1">{handoff.content}</p>
                    {handoff.relatedEntities.length > 0 && (
                      <div className="flex items-center gap-2 mt-3">
                        <span className="text-gray-500 text-sm">Related:</span>
                        {handoff.relatedEntities.map((entity, i) => (
                          <span key={i} className={`px-2 py-0.5 rounded text-xs ${entityTypeColors[entity.type]}`}>
                            {entity.name}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="text-sm text-gray-500 mt-2">{formatRelativeTime(handoff.createdAt)}</div>
                  </div>
                  {!handoff.isRead && (
                    <button
                      onClick={() => handleMarkHandoffRead(handoff.id)}
                      className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-white text-sm rounded"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Activity Tab */}
        {activeTab === 'activity' && (
          <div className="space-y-2">
            {mockActivities.map(activity => (
              <div key={activity.id} className="bg-gray-800 rounded-lg p-4 flex items-center gap-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  activity.type === 'task_completed' ? 'bg-green-600' :
                  activity.type === 'handoff_sent' ? 'bg-indigo-600' :
                  activity.type === 'note_added' ? 'bg-yellow-600' :
                  'bg-gray-600'
                }`}>
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {activity.type === 'task_completed' ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    ) : activity.type === 'handoff_sent' ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                    ) : activity.type === 'note_added' ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    )}
                  </svg>
                </div>
                <div className="flex-1">
                  <div className="text-white">
                    <span className="font-medium">{activity.adminName}</span>
                    <span className="text-gray-400"> {activity.description}</span>
                    {activity.entityName && (
                      <span className={`ml-2 px-2 py-0.5 rounded text-xs ${entityTypeColors[activity.entityType || 'general']}`}>
                        {activity.entityName}
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-gray-500 mt-1">{formatRelativeTime(activity.timestamp)}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Task Modal */}
        {showTaskModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg p-6 w-full max-w-md">
              <h2 className="text-xl font-bold text-white mb-4">New Task</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Title</label>
                  <input type="text" className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white" placeholder="Task title" />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Description</label>
                  <textarea className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white" rows={3} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Priority</label>
                    <select className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white">
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Assign To</label>
                    <select className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white">
                      <option>System Administrator</option>
                      <option>Test Admin</option>
                      <option>Sarah Support</option>
                      <option>Bob Billing</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Due Date</label>
                  <input type="date" className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white" />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button onClick={() => setShowTaskModal(false)} className="px-4 py-2 text-gray-400 hover:text-white">Cancel</button>
                <button onClick={() => setShowTaskModal(false)} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">Create Task</button>
              </div>
            </div>
          </div>
        )}

        {/* Note Modal */}
        {showNoteModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg p-6 w-full max-w-md">
              <h2 className="text-xl font-bold text-white mb-4">Add Note</h2>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Entity Type</label>
                    <select className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white">
                      <option value="organization">Organization</option>
                      <option value="user">User</option>
                      <option value="ticket">Ticket</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-gray-400 text-sm mb-1">Entity</label>
                    <input type="text" className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white" placeholder="Search..." />
                  </div>
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Note</label>
                  <textarea className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white" rows={4} placeholder="Add internal note..." />
                </div>
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="rounded" />
                  <span className="text-white">Pin this note</span>
                </label>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button onClick={() => setShowNoteModal(false)} className="px-4 py-2 text-gray-400 hover:text-white">Cancel</button>
                <button onClick={() => setShowNoteModal(false)} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">Add Note</button>
              </div>
            </div>
          </div>
        )}

        {/* Handoff Modal */}
        {showHandoffModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg p-6 w-full max-w-lg">
              <h2 className="text-xl font-bold text-white mb-4">New Handoff Note</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-gray-400 text-sm mb-1">To Admin</label>
                  <select className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white">
                    <option>System Administrator</option>
                    <option>Test Admin</option>
                    <option>Sarah Support</option>
                    <option>Bob Billing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Subject</label>
                  <input type="text" className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white" placeholder="Handoff subject" />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Message</label>
                  <textarea className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white" rows={5} placeholder="Describe what needs to be handed off..." />
                </div>
                <div>
                  <label className="block text-gray-400 text-sm mb-1">Related Entities (optional)</label>
                  <input type="text" className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white" placeholder="Search organizations, users, tickets..." />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button onClick={() => setShowHandoffModal(false)} className="px-4 py-2 text-gray-400 hover:text-white">Cancel</button>
                <button onClick={() => setShowHandoffModal(false)} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">Send Handoff</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
