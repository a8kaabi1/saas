import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useState, useEffect } from 'react';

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

interface Subscription {
  id: string;
  status: string;
  daysRemaining: number | null;
  package: Package;
}

export function Billing() {
  const { user, logout, token } = useAuth();
  const [searchParams] = useSearchParams();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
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

  const getPrice = (pkg: Package) => {
    return billingCycle === 'yearly' ? pkg.priceYearly : pkg.priceMonthly;
  };

  const isCurrentPackage = (pkg: Package) => {
    return subscription?.package?.id === pkg.id;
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
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xl font-bold text-primary">{subscription.package.name}</p>
                    <p className="text-sm text-gray-600">
                      {subscription.status === 'trial'
                        ? `${subscription.daysRemaining} days remaining in trial`
                        : subscription.status === 'active'
                          ? 'Active subscription'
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
                      ) : pkg.slug === 'enterprise' ? (
                        <a
                          href="mailto:sales@auditai.com?subject=Enterprise%20Plan%20Inquiry"
                          className="block w-full py-2 px-4 text-sm font-medium text-center text-primary border border-primary rounded-lg hover:bg-primary hover:text-white transition-colors"
                        >
                          Contact Sales
                        </a>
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
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Payment Method</h3>
              <p className="text-sm text-gray-600">No payment method on file.</p>
              <button className="mt-4 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors">
                Add Payment Method
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Billing;
