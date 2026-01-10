import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useState, useEffect } from 'react';
import { API_URL } from '../../utils/api';

interface Package {
  id: string;
  name: string;
  slug: string;
  priceMonthly: number;
  priceYearly: number;
  maxFrameworks: number;
  maxAiSystemsPerAudit: number;
  maxEvidenceFiles: number;
  includesRemediation: boolean;
  includesDedicatedAnalyst: boolean;
}

interface ScheduledPackage {
  id: string;
  name: string;
  slug: string;
  priceMonthly: number;
  effectiveDate: string;
}

interface Subscription {
  id: string;
  status: string;
  daysRemaining: number | null;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  package: Package;
  scheduledPackage: ScheduledPackage | null;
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
  pdfUrl: string | null;
  paidAt: string | null;
  createdAt: string;
  packageName: string;
}

export function Billing() {
  const { user, logout, token } = useAuth();
  const [searchParams] = useSearchParams();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [packages, setPackages] = useState<Package[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const [downgrading, setDowngrading] = useState<string | null>(null);
  const [cancellingDowngrade, setCancellingDowngrade] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancellingSubscription, setCancellingSubscription] = useState(false);
  const [reactivating, setReactivating] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Check for checkout result from URL params
  useEffect(() => {
    const checkoutResult = searchParams.get('checkout');
    if (checkoutResult === 'success') {
      setMessage({ type: 'success', text: 'Subscription upgraded successfully!' });
    } else if (checkoutResult === 'cancelled') {
      setMessage({ type: 'error', text: 'Checkout was cancelled.' });
    }
  }, [searchParams]);

  // Fetch current subscription and available packages
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [subRes, pkgRes] = await Promise.all([
          fetch('http://localhost:3001/api/subscriptions/current', {
            headers: { 'Authorization': `Bearer ${token}` },
          }),
          fetch('http://localhost:3001/api/subscriptions/packages', {
            headers: { 'Authorization': `Bearer ${token}` },
          }),
        ]);

        if (subRes.ok) {
          const subData = await subRes.json();
          setSubscription(subData.subscription);
        }

        if (pkgRes.ok) {
          const pkgData = await pkgRes.json();
          setPackages(pkgData.packages);
        }
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchData();
    }
  }, [token]);

  // Fetch invoice history
  useEffect(() => {
    const fetchInvoices = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/subscriptions/invoices', {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        if (response.ok) {
          const data = await response.json();
          setInvoices(data.invoices);
        }
      } catch (error) {
        console.error('Failed to fetch invoices:', error);
      } finally {
        setLoadingInvoices(false);
      }
    };

    if (token) {
      fetchInvoices();
    }
  }, [token]);

  const handleUpgrade = async (packageId: string) => {
    setCheckingOut(packageId);
    setMessage(null);

    try {
      const response = await fetch('http://localhost:3001/api/subscriptions/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ packageId, billingCycle }),
      });

      if (response.ok) {
        const data = await response.json();

        if (data.checkoutUrl) {
          // Redirect to Stripe checkout or mock checkout page
          window.location.href = data.checkoutUrl;
        }
      } else {
        const error = await response.json();
        setMessage({ type: 'error', text: error.message || 'Failed to start checkout' });
      }
    } catch (error) {
      console.error('Checkout error:', error);
      setMessage({ type: 'error', text: 'Failed to start checkout process' });
    } finally {
      setCheckingOut(null);
    }
  };

  const handleDowngrade = async (packageId: string) => {
    setDowngrading(packageId);
    setMessage(null);

    try {
      const response = await fetch('http://localhost:3001/api/subscriptions/downgrade', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ packageId }),
      });

      if (response.ok) {
        const data = await response.json();
        setMessage({
          type: 'success',
          text: data.downgrade.message,
        });
        // Refresh subscription data
        const subRes = await fetch('http://localhost:3001/api/subscriptions/current', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (subRes.ok) {
          const subData = await subRes.json();
          setSubscription(subData.subscription);
        }
      } else {
        const error = await response.json();
        setMessage({ type: 'error', text: error.message || 'Failed to schedule downgrade' });
      }
    } catch (error) {
      console.error('Downgrade error:', error);
      setMessage({ type: 'error', text: 'Failed to schedule downgrade' });
    } finally {
      setDowngrading(null);
    }
  };

  const handleCancelDowngrade = async () => {
    setCancellingDowngrade(true);
    setMessage(null);

    try {
      const response = await fetch('http://localhost:3001/api/subscriptions/downgrade', {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        setMessage({ type: 'success', text: 'Scheduled downgrade has been cancelled' });
        // Refresh subscription data
        const subRes = await fetch('http://localhost:3001/api/subscriptions/current', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (subRes.ok) {
          const subData = await subRes.json();
          setSubscription(subData.subscription);
        }
      } else {
        const error = await response.json();
        setMessage({ type: 'error', text: error.message || 'Failed to cancel downgrade' });
      }
    } catch (error) {
      console.error('Cancel downgrade error:', error);
      setMessage({ type: 'error', text: 'Failed to cancel downgrade' });
    } finally {
      setCancellingDowngrade(false);
    }
  };

  const handleCancelSubscription = async () => {
    setCancellingSubscription(true);
    setMessage(null);

    try {
      const response = await fetch('http://localhost:3001/api/subscriptions/cancel', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setMessage({ type: 'success', text: data.cancellation.message });
        setShowCancelModal(false);
        // Refresh subscription data
        const subRes = await fetch('http://localhost:3001/api/subscriptions/current', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (subRes.ok) {
          const subData = await subRes.json();
          setSubscription(subData.subscription);
        }
      } else {
        const error = await response.json();
        setMessage({ type: 'error', text: error.message || 'Failed to cancel subscription' });
      }
    } catch (error) {
      console.error('Cancel subscription error:', error);
      setMessage({ type: 'error', text: 'Failed to cancel subscription' });
    } finally {
      setCancellingSubscription(false);
    }
  };

  const handleReactivate = async () => {
    setReactivating(true);
    setMessage(null);

    try {
      const response = await fetch('http://localhost:3001/api/subscriptions/reactivate', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        setMessage({ type: 'success', text: 'Your subscription has been reactivated' });
        // Refresh subscription data
        const subRes = await fetch('http://localhost:3001/api/subscriptions/current', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (subRes.ok) {
          const subData = await subRes.json();
          setSubscription(subData.subscription);
        }
      } else {
        const error = await response.json();
        setMessage({ type: 'error', text: error.message || 'Failed to reactivate subscription' });
      }
    } catch (error) {
      console.error('Reactivate error:', error);
      setMessage({ type: 'error', text: 'Failed to reactivate subscription' });
    } finally {
      setReactivating(false);
    }
  };

  const handleOpenPortal = async () => {
    setOpeningPortal(true);
    setMessage(null);

    try {
      const response = await fetch('http://localhost:3001/api/subscriptions/portal', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (data.mode === 'mock') {
          setMessage({ type: 'error', text: data.message });
        } else {
          window.location.href = data.portalUrl;
        }
      } else {
        const error = await response.json();
        setMessage({ type: 'error', text: error.message || 'Failed to open payment portal' });
      }
    } catch (error) {
      console.error('Portal error:', error);
      setMessage({ type: 'error', text: 'Failed to open payment portal' });
    } finally {
      setOpeningPortal(false);
    }
  };

  const handleDownloadInvoice = async (invoiceId: string) => {
    setDownloadingInvoice(invoiceId);
    try {
      const response = await fetch(`http://localhost:3001/api/subscriptions/invoices/${invoiceId}/download`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `invoice-${invoiceId}.html`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        setMessage({ type: 'error', text: 'Failed to download invoice' });
      }
    } catch (error) {
      console.error('Download invoice error:', error);
      setMessage({ type: 'error', text: 'Failed to download invoice' });
    } finally {
      setDownloadingInvoice(null);
    }
  };

  const getPrice = (pkg: Package) => {
    return billingCycle === 'yearly' ? pkg.priceYearly : pkg.priceMonthly;
  };

  const isCurrentPackage = (pkg: Package) => {
    return subscription?.package?.id === pkg.id;
  };

  const isDowngrade = (pkg: Package) => {
    if (!subscription?.package) return false;
    return pkg.priceMonthly < subscription.package.priceMonthly;
  };

  const isScheduledPackage = (pkg: Package) => {
    return subscription?.scheduledPackage?.id === pkg.id;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getStatusBadge = (status: string) => {
    const statusClasses: Record<string, string> = {
      paid: 'bg-green-100 text-green-800',
      open: 'bg-yellow-100 text-yellow-800',
      draft: 'bg-gray-100 text-gray-800',
      void: 'bg-red-100 text-red-800',
      uncollectible: 'bg-red-100 text-red-800',
    };
    return statusClasses[status] || 'bg-gray-100 text-gray-800';
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-primary">AuditAI</h1>
              <nav className="hidden md:flex items-center gap-6 ml-8">
                <Link to="/dashboard" className="text-sm font-medium text-gray-600 hover:text-gray-900">Dashboard</Link>
                <Link to="/audits" className="text-sm font-medium text-gray-600 hover:text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/settings/billing" className="text-sm font-medium text-gray-900">Settings</Link>
              </nav>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.fullName}</span>
              <button onClick={logout} className="text-sm font-medium text-gray-600 hover:text-gray-900">
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex gap-8">
          {/* Settings Sidebar */}
          <div className="w-64 flex-shrink-0">
            <nav className="space-y-1">
              <Link
                to="/settings/profile"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Profile
              </Link>
              <Link
                to="/settings/organization"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Organization
              </Link>
              <Link
                to="/settings/billing"
                className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg"
              >
                Billing
              </Link>
              <Link
                to="/settings/users"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Users
              </Link>
              <Link
                to="/settings/integrations"
                className="flex items-center px-4 py-2 text-sm font-medium text-gray-600 rounded-lg hover:bg-gray-100"
              >
                Integrations
              </Link>
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900">Billing & Subscription</h2>
              <p className="mt-1 text-sm text-gray-600">
                Manage your subscription and billing information.
              </p>
            </div>

            {/* Message */}
            {message && (
              <div className={`mb-6 p-4 rounded-lg ${
                message.type === 'success'
                  ? 'bg-green-50 text-green-800 border border-green-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}>
                {message.text}
              </div>
            )}

            {/* Current Plan */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Current Plan</h3>
              {loading ? (
                <div className="animate-pulse">
                  <div className="h-6 bg-gray-200 rounded w-1/4 mb-2"></div>
                  <div className="h-4 bg-gray-200 rounded w-1/3"></div>
                </div>
              ) : subscription ? (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xl font-bold text-primary">{subscription.package.name}</p>
                      <p className="text-sm text-gray-600">
                        {subscription.status === 'trial'
                          ? `${subscription.daysRemaining} days remaining in trial`
                          : subscription.status === 'active'
                            ? 'Active subscription'
                            : subscription.status === 'past_due'
                              ? 'Payment issue - grace period active'
                              : subscription.status}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-gray-900">
                        ${subscription.package.priceMonthly}
                        <span className="text-sm font-normal text-gray-600">/month</span>
                      </p>
                    </div>
                  </div>

                  {/* Scheduled Downgrade Notice */}
                  {subscription.scheduledPackage && (
                    <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start">
                          <svg className="w-5 h-5 text-amber-600 mt-0.5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <div>
                            <p className="text-sm font-medium text-amber-800">
                              Scheduled plan change
                            </p>
                            <p className="text-sm text-amber-700 mt-1">
                              Your plan will change to <span className="font-semibold">{subscription.scheduledPackage.name}</span> (${subscription.scheduledPackage.priceMonthly}/month) on {formatDate(subscription.scheduledPackage.effectiveDate)}.
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={handleCancelDowngrade}
                          disabled={cancellingDowngrade}
                          className="ml-4 text-sm text-amber-700 hover:text-amber-900 font-medium disabled:opacity-50"
                        >
                          {cancellingDowngrade ? 'Cancelling...' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Payment Issue Notice (past_due status) */}
                  {subscription.status === 'past_due' && (
                    <div className="mt-4 p-4 bg-orange-50 border border-orange-200 rounded-lg">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start">
                          <svg className="w-5 h-5 text-orange-600 mt-0.5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <div>
                            <p className="text-sm font-medium text-orange-800">
                              Payment issue - Action required
                            </p>
                            <p className="text-sm text-orange-700 mt-1">
                              Your most recent payment failed. Please update your payment method to avoid service interruption. You have a 7-day grace period to resolve this issue.
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={handleOpenPortal}
                          disabled={openingPortal}
                          className="ml-4 text-sm bg-orange-600 text-white px-4 py-2 rounded-md hover:bg-orange-700 font-medium disabled:opacity-50 whitespace-nowrap"
                        >
                          {openingPortal ? 'Opening...' : 'Update Payment'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Cancellation Notice */}
                  {subscription.cancelAtPeriodEnd && (
                    <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start">
                          <svg className="w-5 h-5 text-red-600 mt-0.5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                          </svg>
                          <div>
                            <p className="text-sm font-medium text-red-800">
                              Subscription cancellation scheduled
                            </p>
                            <p className="text-sm text-red-700 mt-1">
                              Your subscription will be cancelled on {formatDate(subscription.currentPeriodEnd)}. Your data will be retained for 30 days after cancellation.
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={handleReactivate}
                          disabled={reactivating}
                          className="ml-4 text-sm text-red-700 hover:text-red-900 font-medium disabled:opacity-50"
                        >
                          {reactivating ? 'Reactivating...' : 'Reactivate'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Cancel Subscription Button */}
                  {!subscription.cancelAtPeriodEnd && subscription.status !== 'trial' && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <button
                        onClick={() => setShowCancelModal(true)}
                        className="text-sm text-red-600 hover:text-red-700 font-medium"
                      >
                        Cancel Subscription
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-gray-600">No subscription found</p>
              )}
            </div>

            {/* Upgrade Options */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-gray-900">Upgrade Your Plan</h3>

                {/* Billing cycle toggle */}
                <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg">
                  <button
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                      billingCycle === 'monthly'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    onClick={() => setBillingCycle('yearly')}
                    className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                      billingCycle === 'yearly'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Yearly
                    <span className="ml-1 text-xs text-green-600">(Save 17%)</span>
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="animate-pulse border rounded-lg p-4">
                      <div className="h-6 bg-gray-200 rounded w-1/2 mb-4"></div>
                      <div className="h-8 bg-gray-200 rounded w-1/3 mb-4"></div>
                      <div className="h-4 bg-gray-200 rounded w-full mb-2"></div>
                      <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {packages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className={`border rounded-lg p-4 ${
                        isCurrentPackage(pkg)
                          ? 'border-primary bg-primary/5'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <h4 className="text-lg font-semibold text-gray-900 mb-2">{pkg.name}</h4>
                      <p className="text-2xl font-bold text-gray-900 mb-4">
                        ${getPrice(pkg)}
                        <span className="text-sm font-normal text-gray-600">
                          /{billingCycle === 'yearly' ? 'year' : 'month'}
                        </span>
                      </p>

                      <ul className="text-sm text-gray-600 space-y-2 mb-4">
                        <li className="flex items-center">
                          <svg className="w-4 h-4 mr-2 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                          {pkg.maxFrameworks === -1 ? 'Unlimited' : pkg.maxFrameworks} frameworks
                        </li>
                        <li className="flex items-center">
                          <svg className="w-4 h-4 mr-2 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                          {pkg.maxAiSystemsPerAudit === -1 ? 'Unlimited' : pkg.maxAiSystemsPerAudit} AI systems/audit
                        </li>
                        {pkg.includesRemediation && (
                          <li className="flex items-center">
                            <svg className="w-4 h-4 mr-2 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                            Remediation tracking
                          </li>
                        )}
                        {pkg.includesDedicatedAnalyst && (
                          <li className="flex items-center">
                            <svg className="w-4 h-4 mr-2 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                            Dedicated analyst
                          </li>
                        )}
                      </ul>

                      {isCurrentPackage(pkg) ? (
                        <button
                          disabled
                          className="w-full py-2 px-4 text-sm font-medium text-gray-500 bg-gray-100 rounded-lg cursor-not-allowed"
                        >
                          Current Plan
                        </button>
                      ) : isScheduledPackage(pkg) ? (
                        <button
                          disabled
                          className="w-full py-2 px-4 text-sm font-medium text-amber-700 bg-amber-100 rounded-lg cursor-not-allowed"
                        >
                          Scheduled
                        </button>
                      ) : pkg.slug === 'enterprise' ? (
                        <a
                          href="mailto:sales@auditai.com?subject=Enterprise%20Plan%20Inquiry"
                          className="block w-full py-2 px-4 text-sm font-medium text-center text-primary border border-primary rounded-lg hover:bg-primary hover:text-white transition-colors"
                        >
                          Contact Sales
                        </a>
                      ) : isDowngrade(pkg) ? (
                        <button
                          onClick={() => handleDowngrade(pkg.id)}
                          disabled={downgrading === pkg.id || !!subscription?.scheduledPackage}
                          className="w-full py-2 px-4 text-sm font-medium text-amber-700 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {downgrading === pkg.id ? (
                            <span className="flex items-center justify-center">
                              <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-amber-700" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              Processing...
                            </span>
                          ) : (
                            'Downgrade'
                          )}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpgrade(pkg.id)}
                          disabled={checkingOut === pkg.id}
                          className="w-full py-2 px-4 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {checkingOut === pkg.id ? (
                            <span className="flex items-center justify-center">
                              <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              Processing...
                            </span>
                          ) : (
                            'Upgrade'
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment Method */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Payment Method</h3>
              <p className="text-sm text-gray-600">No payment method on file.</p>
              <button
                onClick={handleOpenPortal}
                disabled={openingPortal}
                className="mt-4 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {openingPortal ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Opening Portal...
                  </span>
                ) : (
                  'Add Payment Method'
                )}
              </button>
            </div>

            {/* Invoice History */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Invoice History</h3>

              {loadingInvoices ? (
                <div className="animate-pulse space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex justify-between items-center p-3 border rounded-lg">
                      <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                      <div className="h-4 bg-gray-200 rounded w-1/6"></div>
                    </div>
                  ))}
                </div>
              ) : invoices.length === 0 ? (
                <div className="text-center py-8">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <p className="mt-2 text-sm text-gray-600">No invoices yet</p>
                  <p className="text-xs text-gray-500">Invoices will appear here once you upgrade to a paid plan.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead>
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Plan</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {invoices.map((invoice) => (
                        <tr key={invoice.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-sm font-medium text-gray-900">
                            {invoice.invoiceNumber}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
                            {formatDate(invoice.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-900">
                            ${(invoice.amount / 100).toFixed(2)} {invoice.currency.toUpperCase()}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${getStatusBadge(invoice.status)}`}>
                              {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
                            {invoice.packageName}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => handleDownloadInvoice(invoice.id)}
                              disabled={downloadingInvoice === invoice.id}
                              className="text-primary hover:text-primary-hover text-sm font-medium disabled:opacity-50"
                            >
                              {downloadingInvoice === invoice.id ? (
                                <span className="flex items-center">
                                  <svg className="animate-spin -ml-1 mr-1 h-4 w-4" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                                  </svg>
                                  Downloading...
                                </span>
                              ) : (
                                'Download'
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Cancellation Confirmation Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
            <div className="flex items-center mb-4">
              <div className="p-2 bg-red-100 rounded-full mr-3">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900">Cancel Subscription?</h3>
            </div>

            <div className="mb-6">
              <p className="text-gray-600 mb-4">
                Are you sure you want to cancel your subscription? Here's what will happen:
              </p>

              <ul className="space-y-2 text-sm text-gray-600">
                <li className="flex items-start">
                  <svg className="w-5 h-5 text-gray-400 mr-2 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                  Your subscription will remain active until {subscription?.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : 'the end of your billing period'}
                </li>
                <li className="flex items-start">
                  <svg className="w-5 h-5 text-gray-400 mr-2 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                  Your data will be retained for 30 days after cancellation
                </li>
                <li className="flex items-start">
                  <svg className="w-5 h-5 text-gray-400 mr-2 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                  You can reactivate your subscription anytime before the period ends
                </li>
              </ul>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowCancelModal(false)}
                className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Keep Subscription
              </button>
              <button
                onClick={handleCancelSubscription}
                disabled={cancellingSubscription}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {cancellingSubscription ? (
                  <span className="flex items-center justify-center">
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Cancelling...
                  </span>
                ) : (
                  'Yes, Cancel'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Billing;
