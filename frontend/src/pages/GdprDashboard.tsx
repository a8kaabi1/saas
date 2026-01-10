import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import {
  CheckCircle,
  Clock,
  Plus,
  RefreshCw,
  Globe,
  Database,
  FileCheck,
  UserCheck,
  Building2,
  BarChart3
} from 'lucide-react';

interface DashboardMetrics {
  totalDataInventories: number;
  activeDataInventories: number;
  totalDataFlows: number;
  crossBorderTransfers: number;
  activeConsents: number;
  totalConsentRecords: number;
  openDsars: number;
  overdueDsars: number;
  completedDsars30d: number;
  averageDsarResolutionDays: number;
  activeProcessors: number;
  processorsDpaExpiring30d: number;
  dataByLawfulBasis: Record<string, number>;
  dsarsByType: Record<string, number>;
}

interface Dsar {
  id: string;
  referenceNumber: string;
  requestType: string;
  status: string;
  dataSubjectName: string;
  receivedAt: string;
  deadlineAt: string;
  slaStatus: string;
  slaDaysRemaining: number;
}

interface ExpiringDpa {
  id: string;
  name: string;
  dpaExpiresAt: string;
  riskRating: string;
}

const LAWFUL_BASIS_LABELS: Record<string, string> = {
  consent: 'Consent',
  contract: 'Contract',
  legal_obligation: 'Legal Obligation',
  vital_interests: 'Vital Interests',
  public_task: 'Public Task',
  legitimate_interests: 'Legitimate Interests'
};

const DSAR_TYPE_LABELS: Record<string, string> = {
  access: 'Access',
  rectification: 'Rectification',
  erasure: 'Erasure',
  portability: 'Data Portability',
  restriction: 'Restriction',
  objection: 'Objection'
};

const SLA_STATUS_COLORS: Record<string, string> = {
  on_track: 'text-green-600 bg-green-100',
  at_risk: 'text-yellow-600 bg-yellow-100',
  overdue: 'text-red-600 bg-red-100'
};

export function GdprDashboard() {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [recentDsars, setRecentDsars] = useState<Dsar[]>([]);
  const [expiringDpas, setExpiringDpas] = useState<ExpiringDpa[]>([]);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'inventory' | 'dsars' | 'processors'>('dashboard');

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      const response = await api.get('/api/gdpr/dashboard', token || '');
      setMetrics(response.data.metrics);
      setRecentDsars(response.data.recentDsars || []);
      setExpiringDpas(response.data.expiringDpas || []);
    } catch (error) {
      console.error('Error fetching GDPR dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const refreshMetrics = async () => {
    setRefreshing(true);
    try {
      await api.post('/api/gdpr/dashboard/refresh', {}, token || '');
      await fetchDashboard();
    } catch (error) {
      console.error('Error refreshing metrics:', error);
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">GDPR Data Mapping</h1>
            <p className="text-muted-foreground">
              Personal data inventory, consent management, and DSAR tracking
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={refreshMetrics}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg hover:bg-accent"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-border">
          <nav className="flex gap-4">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
              { id: 'inventory', label: 'Data Inventory', icon: Database },
              { id: 'dsars', label: 'DSAR Requests', icon: FileCheck },
              { id: 'processors', label: 'Data Processors', icon: Building2 }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Metrics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Data Inventories</p>
                    <p className="text-3xl font-bold text-foreground">{metrics?.activeDataInventories || 0}</p>
                  </div>
                  <div className="p-3 bg-blue-100 rounded-full">
                    <Database className="h-6 w-6 text-blue-600" />
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">{metrics?.totalDataFlows || 0} data flows</span>
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Open DSARs</p>
                    <p className="text-3xl font-bold text-foreground">{metrics?.openDsars || 0}</p>
                  </div>
                  <div className="p-3 bg-yellow-100 rounded-full">
                    <FileCheck className="h-6 w-6 text-yellow-600" />
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 text-sm">
                  {metrics?.overdueDsars ? (
                    <span className="text-red-600">{metrics.overdueDsars} overdue</span>
                  ) : (
                    <span className="text-green-600">All on track</span>
                  )}
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Active Consents</p>
                    <p className="text-3xl font-bold text-foreground">{metrics?.activeConsents || 0}</p>
                  </div>
                  <div className="p-3 bg-green-100 rounded-full">
                    <UserCheck className="h-6 w-6 text-green-600" />
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">{metrics?.totalConsentRecords || 0} records</span>
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Data Processors</p>
                    <p className="text-3xl font-bold text-foreground">{metrics?.activeProcessors || 0}</p>
                  </div>
                  <div className="p-3 bg-purple-100 rounded-full">
                    <Building2 className="h-6 w-6 text-purple-600" />
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 text-sm">
                  {metrics?.processorsDpaExpiring30d ? (
                    <span className="text-yellow-600">{metrics.processorsDpaExpiring30d} DPA expiring</span>
                  ) : (
                    <span className="text-green-600">All DPAs valid</span>
                  )}
                </div>
              </div>
            </div>

            {/* Additional metrics row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">Cross-Border Transfers</h3>
                  <Globe className="h-5 w-5 text-muted-foreground" />
                </div>
                <div className="text-center py-4">
                  <p className="text-4xl font-bold text-foreground">{metrics?.crossBorderTransfers || 0}</p>
                  <p className="text-sm text-muted-foreground mt-1">Active transfers documented</p>
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">DSAR Resolution</h3>
                  <Clock className="h-5 w-5 text-muted-foreground" />
                </div>
                <div className="text-center py-4">
                  <p className="text-4xl font-bold text-foreground">{metrics?.completedDsars30d || 0}</p>
                  <p className="text-sm text-muted-foreground mt-1">Completed last 30 days</p>
                </div>
              </div>
            </div>

            {/* Two column layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Recent DSARs */}
              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">Recent DSARs</h3>
                  <button
                    onClick={() => setActiveTab('dsars')}
                    className="text-sm text-primary hover:underline"
                  >
                    View All →
                  </button>
                </div>
                {recentDsars.length === 0 ? (
                  <div className="text-center py-8">
                    <FileCheck className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">No DSAR requests yet</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentDsars.map((dsar) => (
                      <div
                        key={dsar.id}
                        className="flex items-center justify-between p-3 bg-accent/50 rounded-lg"
                      >
                        <div>
                          <p className="font-medium">{dsar.referenceNumber}</p>
                          <p className="text-sm text-muted-foreground">
                            {dsar.dataSubjectName} • {DSAR_TYPE_LABELS[dsar.requestType] || dsar.requestType}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className={`px-2 py-1 rounded-full text-xs ${SLA_STATUS_COLORS[dsar.slaStatus]}`}>
                            {dsar.slaDaysRemaining > 0 ? `${dsar.slaDaysRemaining} days left` : 'Overdue'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Expiring DPAs */}
              <div className="bg-card border border-border rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">Expiring DPAs</h3>
                  <button
                    onClick={() => setActiveTab('processors')}
                    className="text-sm text-primary hover:underline"
                  >
                    View All →
                  </button>
                </div>
                {expiringDpas.length === 0 ? (
                  <div className="text-center py-8">
                    <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
                    <p className="text-muted-foreground">No DPAs expiring soon</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {expiringDpas.map((processor) => (
                      <div
                        key={processor.id}
                        className="flex items-center justify-between p-3 bg-accent/50 rounded-lg"
                      >
                        <div>
                          <p className="font-medium">{processor.name}</p>
                          <p className="text-sm text-muted-foreground">
                            Expires: {new Date(processor.dpaExpiresAt).toLocaleDateString()}
                          </p>
                        </div>
                        <span className={`px-2 py-1 rounded-full text-xs ${
                          processor.riskRating === 'high' ? 'bg-red-100 text-red-700' :
                          processor.riskRating === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                          'bg-green-100 text-green-700'
                        }`}>
                          {processor.riskRating} risk
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Lawful Basis Distribution */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Processing by Lawful Basis</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {Object.entries(LAWFUL_BASIS_LABELS).map(([key, label]) => (
                  <div key={key} className="text-center p-4 bg-accent/50 rounded-lg">
                    <p className="text-2xl font-bold text-foreground">
                      {metrics?.dataByLawfulBasis?.[key] || 0}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Data Inventory Tab */}
        {activeTab === 'inventory' && (
          <DataInventorySection />
        )}

        {/* DSARs Tab */}
        {activeTab === 'dsars' && (
          <DsarSection />
        )}

        {/* Processors Tab */}
        {activeTab === 'processors' && (
          <ProcessorsSection />
        )}
      </div>
    </Layout>
  );
}

// Data Inventory Section
function DataInventorySection() {
  const { token } = useAuth();
  const [inventories, setInventories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetchInventories();
  }, []);

  const fetchInventories = async () => {
    try {
      const response = await api.get('/api/gdpr/data-inventory', token || '');
      setInventories(response.data);
    } catch (error) {
      console.error('Error fetching inventories:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          Add Data Inventory
        </button>
      </div>

      {inventories.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center">
          <Database className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium mb-2">No Data Inventories</h3>
          <p className="text-muted-foreground mb-4">Start documenting your personal data processing activities.</p>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Create First Inventory
          </button>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-accent/50">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-medium">Name</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Category</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Lawful Basis</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Purpose</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Data Flows</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {inventories.map((inventory) => (
                <tr key={inventory.id} className="hover:bg-accent/30">
                  <td className="px-4 py-3">
                    <p className="font-medium">{inventory.name}</p>
                    {inventory.description && (
                      <p className="text-sm text-muted-foreground line-clamp-1">{inventory.description}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm capitalize">{inventory.dataCategory.replace('_', ' ')}</td>
                  <td className="px-4 py-3 text-sm">{LAWFUL_BASIS_LABELS[inventory.lawfulBasis]}</td>
                  <td className="px-4 py-3 text-sm line-clamp-1">{inventory.purpose}</td>
                  <td className="px-4 py-3 text-sm">{inventory._count?.dataFlows || 0}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      inventory.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                    }`}>
                      {inventory.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <DataInventoryModal
          onClose={() => setShowModal(false)}
          onSuccess={() => {
            setShowModal(false);
            fetchInventories();
          }}
        />
      )}
    </div>
  );
}

// DSAR Section
function DsarSection() {
  const { token } = useAuth();
  const [dsars, setDsars] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetchDsars();
  }, []);

  const fetchDsars = async () => {
    try {
      const response = await api.get('/api/gdpr/dsars', token || '');
      setDsars(response.data);
    } catch (error) {
      console.error('Error fetching DSARs:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          New DSAR
        </button>
      </div>

      {dsars.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center">
          <FileCheck className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium mb-2">No DSAR Requests</h3>
          <p className="text-muted-foreground">No data subject access requests to process.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-accent/50">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-medium">Reference</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Type</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Data Subject</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Received</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Deadline</th>
                <th className="text-left px-4 py-3 text-sm font-medium">SLA Status</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {dsars.map((dsar) => (
                <tr key={dsar.id} className="hover:bg-accent/30">
                  <td className="px-4 py-3 font-mono text-sm">{dsar.referenceNumber}</td>
                  <td className="px-4 py-3 text-sm">{DSAR_TYPE_LABELS[dsar.requestType]}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{dsar.dataSubjectName}</p>
                    <p className="text-sm text-muted-foreground">{dsar.dataSubjectEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">{new Date(dsar.receivedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-sm">{new Date(dsar.deadlineAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-full text-xs ${SLA_STATUS_COLORS[dsar.slaStatus]}`}>
                      {dsar.slaDaysRemaining > 0 ? `${dsar.slaDaysRemaining} days` : 'Overdue'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      dsar.status === 'completed' ? 'bg-green-100 text-green-700' :
                      dsar.status === 'rejected' ? 'bg-red-100 text-red-700' :
                      'bg-blue-100 text-blue-700'
                    }`}>
                      {dsar.status.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <DsarModal
          onClose={() => setShowModal(false)}
          onSuccess={() => {
            setShowModal(false);
            fetchDsars();
          }}
        />
      )}
    </div>
  );
}

// Processors Section
function ProcessorsSection() {
  const { token } = useAuth();
  const [processors, setProcessors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetchProcessors();
  }, []);

  const fetchProcessors = async () => {
    try {
      const response = await api.get('/api/gdpr/processors', token || '');
      setProcessors(response.data);
    } catch (error) {
      console.error('Error fetching processors:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          Add Processor
        </button>
      </div>

      {processors.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center">
          <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium mb-2">No Data Processors</h3>
          <p className="text-muted-foreground">Start documenting your third-party data processors.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-accent/50">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-medium">Name</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Country</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Service</th>
                <th className="text-left px-4 py-3 text-sm font-medium">DPA Status</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Risk Rating</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {processors.map((processor) => (
                <tr key={processor.id} className="hover:bg-accent/30">
                  <td className="px-4 py-3">
                    <p className="font-medium">{processor.name}</p>
                    <p className="text-sm text-muted-foreground">{processor.contactEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">{processor.country}</td>
                  <td className="px-4 py-3 text-sm line-clamp-1">{processor.serviceDescription}</td>
                  <td className="px-4 py-3">
                    {processor.dpaSignedAt ? (
                      <span className="text-green-600 text-sm">
                        Signed {new Date(processor.dpaSignedAt).toLocaleDateString()}
                      </span>
                    ) : (
                      <span className="text-red-600 text-sm">Not signed</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      processor.riskRating === 'high' ? 'bg-red-100 text-red-700' :
                      processor.riskRating === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                      'bg-green-100 text-green-700'
                    }`}>
                      {processor.riskRating}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      processor.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                    }`}>
                      {processor.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <ProcessorModal
          onClose={() => setShowModal(false)}
          onSuccess={() => {
            setShowModal(false);
            fetchProcessors();
          }}
        />
      )}
    </div>
  );
}

// Modal Components
function DataInventoryModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const { token } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    dataCategory: 'personal_data',
    lawfulBasis: 'legitimate_interests',
    purpose: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/api/gdpr/data-inventory', formData, token || '');
      onSuccess();
    } catch (error) {
      console.error('Error creating inventory:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background rounded-lg p-6 w-full max-w-lg">
        <h2 className="text-xl font-bold mb-4">Add Data Inventory</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={2}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Data Category</label>
              <select
                value={formData.dataCategory}
                onChange={(e) => setFormData({ ...formData, dataCategory: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              >
                <option value="personal_data">Personal Data</option>
                <option value="special_category">Special Category</option>
                <option value="criminal_data">Criminal Data</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Lawful Basis</label>
              <select
                value={formData.lawfulBasis}
                onChange={(e) => setFormData({ ...formData, lawfulBasis: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              >
                {Object.entries(LAWFUL_BASIS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Purpose *</label>
            <textarea
              value={formData.purpose}
              onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={2}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-border rounded-lg hover:bg-accent">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">
              {submitting ? 'Saving...' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DsarModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const { token } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    requestType: 'access',
    dataSubjectName: '',
    dataSubjectEmail: '',
    requestDetails: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/api/gdpr/dsars', formData, token || '');
      onSuccess();
    } catch (error) {
      console.error('Error creating DSAR:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background rounded-lg p-6 w-full max-w-lg">
        <h2 className="text-xl font-bold mb-4">New DSAR Request</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Request Type *</label>
            <select
              value={formData.requestType}
              onChange={(e) => setFormData({ ...formData, requestType: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
            >
              {Object.entries(DSAR_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Data Subject Name *</label>
            <input
              type="text"
              value={formData.dataSubjectName}
              onChange={(e) => setFormData({ ...formData, dataSubjectName: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Data Subject Email *</label>
            <input
              type="email"
              value={formData.dataSubjectEmail}
              onChange={(e) => setFormData({ ...formData, dataSubjectEmail: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Request Details *</label>
            <textarea
              value={formData.requestDetails}
              onChange={(e) => setFormData({ ...formData, requestDetails: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={3}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-border rounded-lg hover:bg-accent">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">
              {submitting ? 'Creating...' : 'Create DSAR'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProcessorModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const { token } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    country: '',
    contactEmail: '',
    serviceDescription: '',
    riskRating: 'medium'
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/api/gdpr/processors', formData, token || '');
      onSuccess();
    } catch (error) {
      console.error('Error creating processor:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background rounded-lg p-6 w-full max-w-lg">
        <h2 className="text-xl font-bold mb-4">Add Data Processor</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Processor Name *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Country *</label>
              <input
                type="text"
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Risk Rating</label>
              <select
                value={formData.riskRating}
                onChange={(e) => setFormData({ ...formData, riskRating: e.target.value })}
                className="w-full px-3 py-2 border border-border rounded-lg"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Contact Email *</label>
            <input
              type="email"
              value={formData.contactEmail}
              onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Service Description *</label>
            <textarea
              value={formData.serviceDescription}
              onChange={(e) => setFormData({ ...formData, serviceDescription: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-lg"
              rows={2}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-border rounded-lg hover:bg-accent">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">
              {submitting ? 'Saving...' : 'Add Processor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default GdprDashboard;
