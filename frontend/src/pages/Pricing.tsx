import { Link } from 'react-router-dom';

const packages = [
  {
    name: 'Essential',
    price: '$99',
    period: '/month',
    yearlyPrice: '$990',
    description: 'Perfect for small teams getting started with AI compliance.',
    features: [
      '1 framework',
      '1 AI system per audit',
      '10 evidence files',
      'Basic reporting',
      'Email support',
    ],
    cta: 'Start Free Trial',
    ctaLink: '/register',
    popular: false,
  },
  {
    name: 'Standard',
    price: '$249',
    period: '/month',
    yearlyPrice: '$2,490',
    description: 'For growing organizations scaling their AI governance.',
    features: [
      '3 frameworks',
      '5 AI systems per audit',
      '50 evidence files',
      'Advanced reporting',
      'Priority support',
      'Risk management',
    ],
    cta: 'Start Free Trial',
    ctaLink: '/register',
    popular: true,
  },
  {
    name: 'Comprehensive',
    price: '$499',
    period: '/month',
    yearlyPrice: '$4,990',
    description: 'Complete solution for enterprise AI compliance needs.',
    features: [
      'Unlimited frameworks',
      'Unlimited AI systems',
      'Unlimited evidence files',
      'Remediation guidance',
      'Dedicated analyst',
      'Custom integrations',
      'SLA guarantee',
    ],
    cta: 'Start Free Trial',
    ctaLink: '/register',
    popular: false,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    yearlyPrice: '',
    description: 'Tailored solutions for large organizations with complex requirements.',
    features: [
      'Everything in Comprehensive',
      'Azure AD SSO',
      'Custom SLAs',
      'Dedicated account manager',
      'On-premise deployment',
      'Custom framework support',
      'White-label options',
    ],
    cta: 'Contact Sales',
    ctaLink: '/contact',
    popular: false,
  },
];

const featureMatrix = [
  { feature: 'Frameworks included', essential: '1', standard: '3', comprehensive: 'Unlimited', enterprise: 'Unlimited' },
  { feature: 'AI Systems per audit', essential: '1', standard: '5', comprehensive: 'Unlimited', enterprise: 'Unlimited' },
  { feature: 'Evidence files', essential: '10', standard: '50', comprehensive: 'Unlimited', enterprise: 'Unlimited' },
  { feature: 'Risk management', essential: false, standard: true, comprehensive: true, enterprise: true },
  { feature: 'Vendor management', essential: false, standard: true, comprehensive: true, enterprise: true },
  { feature: 'Remediation guidance', essential: false, standard: false, comprehensive: true, enterprise: true },
  { feature: 'Dedicated analyst', essential: false, standard: false, comprehensive: true, enterprise: true },
  { feature: 'Azure AD SSO', essential: false, standard: false, comprehensive: false, enterprise: true },
  { feature: 'API access', essential: false, standard: true, comprehensive: true, enterprise: true },
  { feature: 'Custom integrations', essential: false, standard: false, comprehensive: true, enterprise: true },
];

export function Pricing() {
  return (
    <div className="min-h-screen bg-white">
      {/* Navigation */}
      <nav className="bg-white border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <Link to="/" className="text-2xl font-bold text-primary">
                AuditAI
              </Link>
            </div>
            <div className="flex items-center gap-4">
              <Link
                to="/login"
                className="text-sm font-medium text-gray-600 hover:text-gray-900"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors"
              >
                Start Free Trial
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Pricing Header */}
      <section className="py-16 bg-gradient-to-b from-blue-50 to-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            Simple, Transparent Pricing
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Choose the plan that fits your organization's AI compliance needs.
            All plans include a 7-day free trial.
          </p>
        </div>
      </section>

      {/* Pricing Cards */}
      <section className="py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {packages.map((pkg) => (
              <div
                key={pkg.name}
                className={`relative bg-white rounded-2xl ${
                  pkg.popular
                    ? 'border-2 border-primary shadow-xl'
                    : 'border border-gray-200 shadow-sm'
                }`}
              >
                {pkg.popular && (
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                    <span className="bg-primary text-white text-xs font-semibold px-3 py-1 rounded-full">
                      Most Popular
                    </span>
                  </div>
                )}
                <div className="p-6">
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    {pkg.name}
                  </h3>
                  <div className="mb-4">
                    <span className="text-4xl font-bold text-gray-900">
                      {pkg.price}
                    </span>
                    {pkg.period && (
                      <span className="text-gray-500">{pkg.period}</span>
                    )}
                    {pkg.yearlyPrice && (
                      <div className="text-sm text-gray-500">
                        or {pkg.yearlyPrice}/year (save 17%)
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-gray-600 mb-6">
                    {pkg.description}
                  </p>
                  <ul className="space-y-3 mb-8">
                    {pkg.features.map((feature) => (
                      <li key={feature} className="flex items-center text-sm text-gray-600">
                        <svg
                          className="w-4 h-4 text-green-500 mr-2 flex-shrink-0"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={pkg.ctaLink}
                    className={`w-full inline-flex items-center justify-center px-4 py-3 rounded-lg font-medium transition-colors ${
                      pkg.popular
                        ? 'bg-primary text-white hover:bg-primary-hover'
                        : 'border border-primary text-primary hover:bg-primary/5'
                    }`}
                  >
                    {pkg.cta}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Comparison Table */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-12">
            Compare Plans
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full bg-white rounded-xl shadow-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-6 py-4 text-left text-sm font-semibold text-gray-900">
                    Feature
                  </th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-gray-900">
                    Essential
                  </th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-primary">
                    Standard
                  </th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-gray-900">
                    Comprehensive
                  </th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-gray-900">
                    Enterprise
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {featureMatrix.map((row) => (
                  <tr key={row.feature}>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {row.feature}
                    </td>
                    <td className="px-6 py-4 text-center text-sm">
                      {typeof row.essential === 'boolean' ? (
                        row.essential ? (
                          <svg className="w-5 h-5 text-green-500 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5 text-gray-300 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )
                      ) : (
                        <span className="text-gray-600">{row.essential}</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center text-sm bg-primary/5">
                      {typeof row.standard === 'boolean' ? (
                        row.standard ? (
                          <svg className="w-5 h-5 text-green-500 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5 text-gray-300 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )
                      ) : (
                        <span className="text-gray-600">{row.standard}</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center text-sm">
                      {typeof row.comprehensive === 'boolean' ? (
                        row.comprehensive ? (
                          <svg className="w-5 h-5 text-green-500 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5 text-gray-300 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )
                      ) : (
                        <span className="text-gray-600">{row.comprehensive}</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center text-sm">
                      {typeof row.enterprise === 'boolean' ? (
                        row.enterprise ? (
                          <svg className="w-5 h-5 text-green-500 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5 text-gray-300 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )
                      ) : (
                        <span className="text-gray-600">{row.enterprise}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-12">
            Frequently Asked Questions
          </h2>
          <div className="space-y-6">
            <div className="bg-gray-50 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Can I switch plans later?
              </h3>
              <p className="text-gray-600">
                Yes, you can upgrade or downgrade your plan at any time. Changes are prorated.
              </p>
            </div>
            <div className="bg-gray-50 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                What happens after my trial ends?
              </h3>
              <p className="text-gray-600">
                After your 7-day trial, you'll need to choose a plan to continue. Your data is preserved.
              </p>
            </div>
            <div className="bg-gray-50 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Do you offer annual billing?
              </h3>
              <p className="text-gray-600">
                Yes, annual billing is available with a 17% discount compared to monthly billing.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-gray-400 text-sm">
              &copy; {new Date().getFullYear()} AuditAI. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Pricing;
