import { ReactNode, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navigation */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo and Nav */}
            <div className="flex items-center gap-8">
              <Link to="/dashboard" className="text-xl font-bold text-indigo-600">
                AuditAI
              </Link>
              <nav className="hidden md:flex items-center gap-4">
                <Link to="/dashboard" className="text-sm font-medium text-gray-600 hover:text-gray-900">Dashboard</Link>
                <Link to="/audits" className="text-sm font-medium text-gray-600 hover:text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-600 hover:text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
                <Link to="/remediation" className="text-sm font-medium text-gray-600 hover:text-gray-900">Remediation</Link>
                <Link to="/control-extraction" className="text-sm font-medium text-gray-600 hover:text-gray-900">Control Extraction</Link>
                <Link to="/controls-dashboard" className="text-sm font-medium text-gray-600 hover:text-gray-900">Controls</Link>
                <Link to="/reports" className="text-sm font-medium text-gray-600 hover:text-gray-900">Reports</Link>

                {/* Settings Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setSettingsOpen(!settingsOpen)}
                    className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900"
                  >
                    Settings
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {settingsOpen && (
                    <div className="absolute left-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-50">
                      <div className="py-1">
                        <Link
                          to="/settings/profile"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          Profile
                        </Link>
                        <Link
                          to="/settings/organization"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          Organization
                        </Link>
                        {(user?.role === 'org_admin') && (
                          <>
                            <Link
                              to="/settings/users"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              User Management
                            </Link>
                            <Link
                              to="/settings/billing"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              Billing
                            </Link>
                            <Link
                              to="/settings/integrations"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                              onClick={() => setSettingsOpen(false)}
                            >
                              Integrations
                            </Link>
                          </>
                        )}
                        {(user?.role === 'org_admin' || user?.role === 'audit_manager') && (
                          <Link
                            to="/settings/audit-logs"
                            className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                            onClick={() => setSettingsOpen(false)}
                          >
                            Audit Logs
                          </Link>
                        )}
                        <Link
                          to="/settings/notifications"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          Notifications
                        </Link>
                        <Link
                          to="/settings/ai-usage"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setSettingsOpen(false)}
                        >
                          AI Usage
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              </nav>
            </div>

            {/* User area */}
            <div className="flex items-center gap-4">
              <NotificationBell />
              <span className="text-sm text-gray-600">
                {user?.fullName} ({user?.role?.replace('_', ' ')})
              </span>
              <button
                onClick={handleLogout}
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
}

export default Layout;
