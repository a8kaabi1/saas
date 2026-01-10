import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import { PlatformAdminLayout } from './PlatformAdminLayout';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface Subscription {
  id: string;
  organization: { id: string; name: string; slug: string };
  package: { id: string; name: string; slug: string; priceMonthly: number };
  status: string;
  trialEndsAt: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  stripeSubscriptionId: string | null;
  recentInvoices: Array<{ id: string; status: string; amount: number; createdAt: string }>;
  createdAt: string;
}

interface Package {
  id: string;
  name: string;
  slug: string;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  status: string;
  amount: number;
  currency: string;
  description: string | null;
  periodStart: string;
  periodEnd: string;
  paidAt: string | null;
  createdAt: string;
  organization: { id: string; name: string };
  package: string;
  pdfUrl: string | null;
  hostedInvoiceUrl: string | null;
}

export function PlatformAdminSubscriptions() {
  const { token } = usePlatformAdmin();
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'subscriptions' | 'invoices'>('subscriptions');

  // Subscription filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [packageFilter, setPackageFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Invoice filters
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('all');
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoiceTotalPages, setInvoiceTotalPages] = useState(1);

  // Modals
  const [selectedSub, setSelectedSub] = useState<Subscription | null>(null);
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [showChangeModal, setShowChangeModal] = useState(false);
  const [showOverrideStatusModal, setShowOverrideStatusModal] = useState(false);
  const [showAdjustCreditsModal, setShowAdjustCreditsModal] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [showCreateInvoiceModal, setShowCreateInvoiceModal] = useState(false);
  const [showUpdateInvoiceModal, setShowUpdateInvoiceModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  // Form state
  const [extendDays, setExtendDays] = useState(14);
  const [newPackageId, setNewPackageId] = useState('');
  const [overrideStatus, setOverrideStatus] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [creditAdjustment, setCreditAdjustment] = useState({ amount: 0, type: 'bonus', description: '' });
  const [refundForm, setRefundForm] = useState({ amount: 0, reason: '', refundCredits: false });
  const [newInvoice, setNewInvoice] = useState({ amount: 0, description: '', status: 'draft' });
  const [invoiceUpdateStatus, setInvoiceUpdateStatus] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchSubscriptions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
        ...(statusFilter !== 'all' && { status: statusFilter }),
        ...(packageFilter !== 'all' && { package: packageFilter }),
      });
      const response = await fetch(`${API_URL}/api/platform-admin/subscriptions?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setSubscriptions(data.subscriptions);
        setPackages(data.packages);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Failed to fetch subscriptions:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: invoicePage.toString(),
        limit: '20',
        ...(invoiceStatusFilter !== 'all' && { status: invoiceStatusFilter }),
      });
      const response = await fetch(`${API_URL}/api/platform-admin/invoices?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setInvoices(data.invoices);
        setInvoiceTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Failed to fetch invoices:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'subscriptions') {
      fetchSubscriptions();
    } else {
      fetchInvoices();
    }
  }, [token, page, statusFilter, packageFilter, activeTab, invoicePage, invoiceStatusFilter]);

  const handleExtendTrial = async () => {
    if (!selectedSub) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/subscriptions/${selectedSub.id}/extend-trial`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ days: extendDays }),
      });
      if (response.ok) {
        setShowExtendModal(false);
        setSelectedSub(null);
        fetchSubscriptions();
      }
    } catch (error) {
      console.error('Extend trial failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleChangePlan = async () => {
    if (!selectedSub || !newPackageId) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/subscriptions/${selectedSub.id}/change-plan`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ packageId: newPackageId }),
      });
      if (response.ok) {
        setShowChangeModal(false);
        setSelectedSub(null);
        setNewPackageId('');
        fetchSubscriptions();
      }
    } catch (error) {
      console.error('Change plan failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleOverrideStatus = async () => {
    if (!selectedSub || !overrideStatus) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/subscriptions/${selectedSub.id}/override-status`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: overrideStatus, reason: overrideReason }),
      });
      if (response.ok) {
        setShowOverrideStatusModal(false);
        setSelectedSub(null);
        setOverrideStatus('');
        setOverrideReason('');
        fetchSubscriptions();
      }
    } catch (error) {
      console.error('Override status failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleAdjustCredits = async () => {
    if (!selectedSub || creditAdjustment.amount === 0) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/organizations/${selectedSub.organization.id}/adjust-credits`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(creditAdjustment),
      });
      if (response.ok) {
        const data = await response.json();
        alert(`Credits adjusted: ${data.transaction.adjustment}\nNew balance: ${data.organization.aiCreditsBalance}`);
        setShowAdjustCreditsModal(false);
        setSelectedSub(null);
        setCreditAdjustment({ amount: 0, type: 'bonus', description: '' });
      }
    } catch (error) {
      console.error('Adjust credits failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefund = async () => {
    if (!selectedSub || refundForm.amount <= 0) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/subscriptions/${selectedSub.id}/refund`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(refundForm),
      });
      if (response.ok) {
        const data = await response.json();
        let message = `Refund processed: $${refundForm.amount}`;
        if (data.refund.creditsDeducted) {
          message += `\nCredits deducted: ${data.refund.creditsDeducted}`;
        }
        alert(message);
        setShowRefundModal(false);
        setSelectedSub(null);
        setRefundForm({ amount: 0, reason: '', refundCredits: false });
      }
    } catch (error) {
      console.error('Refund failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateInvoice = async () => {
    if (!selectedSub || newInvoice.amount <= 0) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/invoices`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subscriptionId: selectedSub.id,
          ...newInvoice,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        alert(`Invoice created: ${data.invoice.invoiceNumber}`);
        setShowCreateInvoiceModal(false);
        setSelectedSub(null);
        setNewInvoice({ amount: 0, description: '', status: 'draft' });
        if (activeTab === 'invoices') {
          fetchInvoices();
        }
      }
    } catch (error) {
      console.error('Create invoice failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateInvoice = async () => {
    if (!selectedInvoice || !invoiceUpdateStatus) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/invoices/${selectedInvoice.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: invoiceUpdateStatus }),
      });
      if (response.ok) {
        setShowUpdateInvoiceModal(false);
        setSelectedInvoice(null);
        setInvoiceUpdateStatus('');
        fetchInvoices();
      }
    } catch (error) {
      console.error('Update invoice failed:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-900/50 text-green-400';
      case 'trial': return 'bg-yellow-900/50 text-yellow-400';
      case 'past_due': return 'bg-red-900/50 text-red-400';
      case 'canceled': return 'bg-gray-700 text-gray-400';
      case 'expired': return 'bg-gray-700 text-gray-500';
      default: return 'bg-gray-700 text-gray-400';
    }
  };

  const getInvoiceStatusColor = (status: string) => {
    switch (status) {
      case 'paid': return 'bg-green-900/50 text-green-400';
      case 'open': return 'bg-yellow-900/50 text-yellow-400';
      case 'draft': return 'bg-gray-700 text-gray-400';
      case 'void': return 'bg-red-900/50 text-red-400';
      case 'uncollectible': return 'bg-red-900/50 text-red-500';
      default: return 'bg-gray-700 text-gray-400';
    }
  };

  return (
    <PlatformAdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">Subscription & Invoice Management</h1>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-gray-700">
          <button
            onClick={() => { setActiveTab('subscriptions'); setPage(1); }}
            className={`px-4 py-2 font-medium border-b-2 transition-colors ${
              activeTab === 'subscriptions'
                ? 'text-indigo-400 border-indigo-400'
                : 'text-gray-400 border-transparent hover:text-white'
            }`}
          >
            Subscriptions
          </button>
          <button
            onClick={() => { setActiveTab('invoices'); setInvoicePage(1); }}
            className={`px-4 py-2 font-medium border-b-2 transition-colors ${
              activeTab === 'invoices'
                ? 'text-indigo-400 border-indigo-400'
                : 'text-gray-400 border-transparent hover:text-white'
            }`}
          >
            Invoices
          </button>
        </div>

        {activeTab === 'subscriptions' && (
          <>
            {/* Filters */}
            <div className="flex flex-wrap gap-4">
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="past_due">Past Due</option>
                <option value="canceled">Canceled</option>
                <option value="expired">Expired</option>
              </select>
              <select
                value={packageFilter}
                onChange={(e) => { setPackageFilter(e.target.value); setPage(1); }}
                className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Packages</option>
                {packages.map(pkg => (
                  <option key={pkg.id} value={pkg.slug}>{pkg.name}</option>
                ))}
              </select>
            </div>

            {/* Subscriptions Table */}
            <div className="bg-gray-800 rounded-xl overflow-hidden">
              {loading ? (
                <div className="p-8 text-center text-gray-400">Loading...</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-left text-gray-400 text-sm bg-gray-800/50">
                        <th className="px-4 py-3 font-medium">Organization</th>
                        <th className="px-4 py-3 font-medium">Package</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Period End</th>
                        <th className="px-4 py-3 font-medium">Invoices</th>
                        <th className="px-4 py-3 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subscriptions.map((sub) => (
                        <tr key={sub.id} className="border-t border-gray-700 hover:bg-gray-700/30">
                          <td className="px-4 py-3">
                            <Link
                              to={`/platform-admin/organizations/${sub.organization.id}`}
                              className="text-white font-medium hover:text-indigo-400"
                            >
                              {sub.organization.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-1 bg-indigo-900/50 text-indigo-300 rounded text-xs">
                              {sub.package.name}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(sub.status)}`}>
                              {sub.status}
                            </span>
                            {sub.cancelAtPeriodEnd && (
                              <span className="ml-2 text-xs text-gray-500">(canceling)</span>
                            )}
                            {sub.status === 'trial' && sub.trialEndsAt && (
                              <p className="text-gray-500 text-xs mt-1">
                                Trial ends: {new Date(sub.trialEndsAt).toLocaleDateString()}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-gray-300 text-sm">
                            {new Date(sub.currentPeriodEnd).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1">
                              {sub.recentInvoices.slice(0, 3).map((inv) => (
                                <span
                                  key={inv.id}
                                  className={`w-2 h-2 rounded-full ${
                                    inv.status === 'paid' ? 'bg-green-500' :
                                    inv.status === 'open' ? 'bg-yellow-500' :
                                    'bg-gray-500'
                                  }`}
                                  title={`${inv.status}: $${(inv.amount / 100).toFixed(2)}`}
                                />
                              ))}
                              {sub.recentInvoices.length > 0 && (
                                <span className="text-gray-500 text-xs ml-1">
                                  ${(sub.recentInvoices[0]?.amount / 100 || 0).toFixed(0)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1">
                              {sub.status === 'trial' && (
                                <button
                                  onClick={() => { setSelectedSub(sub); setShowExtendModal(true); }}
                                  className="p-1.5 text-gray-400 hover:text-yellow-400 hover:bg-gray-700 rounded-lg"
                                  title="Extend Trial"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                </button>
                              )}
                              <button
                                onClick={() => { setSelectedSub(sub); setNewPackageId(sub.package.id); setShowChangeModal(true); }}
                                className="p-1.5 text-gray-400 hover:text-indigo-400 hover:bg-gray-700 rounded-lg"
                                title="Change Plan"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                                </svg>
                              </button>
                              <button
                                onClick={() => { setSelectedSub(sub); setOverrideStatus(sub.status); setShowOverrideStatusModal(true); }}
                                className="p-1.5 text-gray-400 hover:text-orange-400 hover:bg-gray-700 rounded-lg"
                                title="Override Status"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                              </button>
                              <button
                                onClick={() => { setSelectedSub(sub); setShowAdjustCreditsModal(true); }}
                                className="p-1.5 text-gray-400 hover:text-green-400 hover:bg-gray-700 rounded-lg"
                                title="Adjust AI Credits"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                              </button>
                              <button
                                onClick={() => { setSelectedSub(sub); setShowCreateInvoiceModal(true); }}
                                className="p-1.5 text-gray-400 hover:text-blue-400 hover:bg-gray-700 rounded-lg"
                                title="Create Invoice"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                              </button>
                              <button
                                onClick={() => { setSelectedSub(sub); setShowRefundModal(true); }}
                                className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-gray-700 rounded-lg"
                                title="Process Refund"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                                </svg>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded-lg disabled:opacity-50 hover:bg-gray-700"
                >
                  Previous
                </button>
                <span className="text-gray-400">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded-lg disabled:opacity-50 hover:bg-gray-700"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}

        {activeTab === 'invoices' && (
          <>
            {/* Invoice Filters */}
            <div className="flex flex-wrap gap-4">
              <select
                value={invoiceStatusFilter}
                onChange={(e) => { setInvoiceStatusFilter(e.target.value); setInvoicePage(1); }}
                className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Status</option>
                <option value="draft">Draft</option>
                <option value="open">Open</option>
                <option value="paid">Paid</option>
                <option value="void">Void</option>
                <option value="uncollectible">Uncollectible</option>
              </select>
            </div>

            {/* Invoices Table */}
            <div className="bg-gray-800 rounded-xl overflow-hidden">
              {loading ? (
                <div className="p-8 text-center text-gray-400">Loading...</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-left text-gray-400 text-sm bg-gray-800/50">
                        <th className="px-4 py-3 font-medium">Invoice #</th>
                        <th className="px-4 py-3 font-medium">Organization</th>
                        <th className="px-4 py-3 font-medium">Amount</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Period</th>
                        <th className="px-4 py-3 font-medium">Created</th>
                        <th className="px-4 py-3 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={inv.id} className="border-t border-gray-700 hover:bg-gray-700/30">
                          <td className="px-4 py-3 text-white font-mono text-sm">{inv.invoiceNumber}</td>
                          <td className="px-4 py-3">
                            <Link
                              to={`/platform-admin/organizations/${inv.organization.id}`}
                              className="text-white font-medium hover:text-indigo-400"
                            >
                              {inv.organization.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-white font-medium">
                            ${inv.amount.toFixed(2)}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getInvoiceStatusColor(inv.status)}`}>
                              {inv.status}
                            </span>
                            {inv.paidAt && (
                              <p className="text-gray-500 text-xs mt-1">
                                Paid: {new Date(inv.paidAt).toLocaleDateString()}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-gray-300 text-sm">
                            {new Date(inv.periodStart).toLocaleDateString()} - {new Date(inv.periodEnd).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-gray-400 text-sm">
                            {new Date(inv.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => { setSelectedInvoice(inv); setInvoiceUpdateStatus(inv.status); setShowUpdateInvoiceModal(true); }}
                                className="p-1.5 text-gray-400 hover:text-indigo-400 hover:bg-gray-700 rounded-lg"
                                title="Update Status"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                              </button>
                              {inv.hostedInvoiceUrl && (
                                <a
                                  href={inv.hostedInvoiceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 text-gray-400 hover:text-blue-400 hover:bg-gray-700 rounded-lg"
                                  title="View Invoice"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                  </svg>
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Invoice Pagination */}
            {invoiceTotalPages > 1 && (
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={() => setInvoicePage(p => Math.max(1, p - 1))}
                  disabled={invoicePage === 1}
                  className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded-lg disabled:opacity-50 hover:bg-gray-700"
                >
                  Previous
                </button>
                <span className="text-gray-400">
                  Page {invoicePage} of {invoiceTotalPages}
                </span>
                <button
                  onClick={() => setInvoicePage(p => Math.min(invoiceTotalPages, p + 1))}
                  disabled={invoicePage === invoiceTotalPages}
                  className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded-lg disabled:opacity-50 hover:bg-gray-700"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}

        {/* Extend Trial Modal */}
        {showExtendModal && selectedSub && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Extend Trial</h3>
              <p className="text-gray-400 mb-4">
                Extend trial for <span className="text-white">{selectedSub.organization.name}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Days to add</label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={extendDays}
                  onChange={(e) => setExtendDays(parseInt(e.target.value) || 14)}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowExtendModal(false); setSelectedSub(null); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleExtendTrial}
                  disabled={actionLoading}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Extending...' : 'Extend Trial'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Change Plan Modal */}
        {showChangeModal && selectedSub && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Change Plan</h3>
              <p className="text-gray-400 mb-4">
                Change plan for <span className="text-white">{selectedSub.organization.name}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Select new package</label>
                <select
                  value={newPackageId}
                  onChange={(e) => setNewPackageId(e.target.value)}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                >
                  {packages.map(pkg => (
                    <option key={pkg.id} value={pkg.id}>{pkg.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowChangeModal(false); setSelectedSub(null); setNewPackageId(''); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleChangePlan}
                  disabled={actionLoading || newPackageId === selectedSub.package.id}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Changing...' : 'Change Plan'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Override Status Modal */}
        {showOverrideStatusModal && selectedSub && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Override Subscription Status</h3>
              <p className="text-gray-400 mb-4">
                Override status for <span className="text-white">{selectedSub.organization.name}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">New Status</label>
                <select
                  value={overrideStatus}
                  onChange={(e) => setOverrideStatus(e.target.value)}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                >
                  <option value="trial">Trial</option>
                  <option value="active">Active</option>
                  <option value="past_due">Past Due</option>
                  <option value="canceled">Canceled</option>
                  <option value="expired">Expired</option>
                </select>
              </div>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Reason (optional)</label>
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g., Customer requested manual activation"
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="bg-yellow-900/30 text-yellow-400 text-sm p-3 rounded-lg mb-4">
                <strong>Warning:</strong> Overriding status may affect billing and access. Use with caution.
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowOverrideStatusModal(false); setSelectedSub(null); setOverrideStatus(''); setOverrideReason(''); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleOverrideStatus}
                  disabled={actionLoading || overrideStatus === selectedSub.status}
                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Overriding...' : 'Override Status'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Adjust Credits Modal */}
        {showAdjustCreditsModal && selectedSub && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Adjust AI Credits</h3>
              <p className="text-gray-400 mb-4">
                Adjust credits for <span className="text-white">{selectedSub.organization.name}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Type</label>
                <select
                  value={creditAdjustment.type}
                  onChange={(e) => setCreditAdjustment({ ...creditAdjustment, type: e.target.value })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                >
                  <option value="bonus">Bonus</option>
                  <option value="subscription_grant">Subscription Grant</option>
                  <option value="refund">Refund</option>
                  <option value="reset">Reset to Amount</option>
                </select>
              </div>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">
                  {creditAdjustment.type === 'reset' ? 'Set Balance To' : 'Amount (positive to add, negative to subtract)'}
                </label>
                <input
                  type="number"
                  value={creditAdjustment.amount}
                  onChange={(e) => setCreditAdjustment({ ...creditAdjustment, amount: parseInt(e.target.value) || 0 })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Description</label>
                <input
                  type="text"
                  value={creditAdjustment.description}
                  onChange={(e) => setCreditAdjustment({ ...creditAdjustment, description: e.target.value })}
                  placeholder="e.g., Compensation for service issue"
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowAdjustCreditsModal(false); setSelectedSub(null); setCreditAdjustment({ amount: 0, type: 'bonus', description: '' }); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAdjustCredits}
                  disabled={actionLoading || creditAdjustment.amount === 0}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-green-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Adjusting...' : 'Adjust Credits'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Refund Modal */}
        {showRefundModal && selectedSub && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Process Refund</h3>
              <p className="text-gray-400 mb-4">
                Process refund for <span className="text-white">{selectedSub.organization.name}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Refund Amount ($)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={refundForm.amount}
                  onChange={(e) => setRefundForm({ ...refundForm, amount: parseFloat(e.target.value) || 0 })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Reason</label>
                <input
                  type="text"
                  value={refundForm.reason}
                  onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                  placeholder="e.g., Customer request, Service issue"
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="mb-4">
                <label className="flex items-center gap-2 text-gray-300">
                  <input
                    type="checkbox"
                    checked={refundForm.refundCredits}
                    onChange={(e) => setRefundForm({ ...refundForm, refundCredits: e.target.checked })}
                    className="w-4 h-4 rounded bg-gray-700 border-gray-600 text-indigo-600 focus:ring-indigo-500"
                  />
                  Also deduct proportional AI credits
                </label>
              </div>
              <div className="bg-red-900/30 text-red-400 text-sm p-3 rounded-lg mb-4">
                <strong>Note:</strong> This processes the internal refund accounting. Actual payment refund through Stripe should be processed separately.
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowRefundModal(false); setSelectedSub(null); setRefundForm({ amount: 0, reason: '', refundCredits: false }); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRefund}
                  disabled={actionLoading || refundForm.amount <= 0}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Processing...' : 'Process Refund'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Create Invoice Modal */}
        {showCreateInvoiceModal && selectedSub && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Create Manual Invoice</h3>
              <p className="text-gray-400 mb-4">
                Create invoice for <span className="text-white">{selectedSub.organization.name}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Amount ($)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newInvoice.amount}
                  onChange={(e) => setNewInvoice({ ...newInvoice, amount: parseFloat(e.target.value) || 0 })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Description</label>
                <input
                  type="text"
                  value={newInvoice.description}
                  onChange={(e) => setNewInvoice({ ...newInvoice, description: e.target.value })}
                  placeholder="e.g., Additional services, Overage charges"
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">Initial Status</label>
                <select
                  value={newInvoice.status}
                  onChange={(e) => setNewInvoice({ ...newInvoice, status: e.target.value })}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                >
                  <option value="draft">Draft</option>
                  <option value="open">Open</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowCreateInvoiceModal(false); setSelectedSub(null); setNewInvoice({ amount: 0, description: '', status: 'draft' }); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateInvoice}
                  disabled={actionLoading || newInvoice.amount <= 0}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Creating...' : 'Create Invoice'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Update Invoice Modal */}
        {showUpdateInvoiceModal && selectedInvoice && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-white mb-4">Update Invoice Status</h3>
              <p className="text-gray-400 mb-4">
                Update invoice <span className="text-white font-mono">{selectedInvoice.invoiceNumber}</span>
              </p>
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">New Status</label>
                <select
                  value={invoiceUpdateStatus}
                  onChange={(e) => setInvoiceUpdateStatus(e.target.value)}
                  className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
                >
                  <option value="draft">Draft</option>
                  <option value="open">Open</option>
                  <option value="paid">Paid</option>
                  <option value="void">Void</option>
                  <option value="uncollectible">Uncollectible</option>
                </select>
              </div>
              {invoiceUpdateStatus === 'void' && (
                <div className="bg-yellow-900/30 text-yellow-400 text-sm p-3 rounded-lg mb-4">
                  <strong>Warning:</strong> Voiding an invoice is permanent and cannot be undone.
                </div>
              )}
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => { setShowUpdateInvoiceModal(false); setSelectedInvoice(null); setInvoiceUpdateStatus(''); }}
                  className="px-4 py-2 text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateInvoice}
                  disabled={actionLoading || invoiceUpdateStatus === selectedInvoice.status}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white rounded-lg"
                >
                  {actionLoading ? 'Updating...' : 'Update Status'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PlatformAdminLayout>
  );
}
