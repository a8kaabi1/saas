import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { Dashboard } from './pages/Dashboard';
import { Audits } from './pages/Audits';
import { AiSystems } from './pages/AiSystems';
import { Risks } from './pages/Risks';
import { Vendors } from './pages/Vendors';
import { Certificates } from './pages/Certificates';
import { AccessDenied } from './pages/AccessDenied';
import { Billing } from './pages/settings/Billing';
import { Users } from './pages/settings/Users';
import { Integrations } from './pages/settings/Integrations';
import { Profile } from './pages/settings/Profile';
import { Organization } from './pages/settings/Organization';
import { AuditLogs } from './pages/settings/AuditLogs';
import { AuditNew } from './pages/AuditNew';
import { AuditDetail } from './pages/AuditDetail';
import { AuditEdit } from './pages/AuditEdit';
import { RiskDetail } from './pages/RiskDetail';

// Admin-only roles
const ADMIN_ROLES = ['org_admin'];

// Roles that can create/manage audits
const AUDIT_MANAGER_ROLES = ['org_admin', 'audit_manager'];

function App() {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-background">
        <Routes>
          {/* Public routes */}
          <Route path="/" element={
            <div className="flex items-center justify-center min-h-screen">
              <div className="text-center">
                <h1 className="text-4xl font-bold text-primary mb-4">AuditAI</h1>
                <p className="text-lg text-muted-foreground mb-8">
                  AI-Powered Compliance Audit Platform
                </p>
                <div className="space-x-4">
                  <a
                    href="/login"
                    className="inline-flex items-center justify-center px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
                  >
                    Login
                  </a>
                  <a
                    href="/register"
                    className="inline-flex items-center justify-center px-6 py-3 border border-primary text-primary rounded-lg hover:bg-primary/5 transition-colors"
                  >
                    Start Free Trial
                  </a>
                </div>
              </div>
            </div>
          } />

          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/access-denied" element={<AccessDenied />} />

          {/* Protected routes */}
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          } />

          <Route path="/audits" element={
            <ProtectedRoute>
              <Audits />
            </ProtectedRoute>
          } />

          {/* Audit creation requires audit_manager or org_admin role */}
          <Route path="/audits/new" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <AuditNew />
            </ProtectedRoute>
          } />

          {/* Audit detail view */}
          <Route path="/audits/:id" element={
            <ProtectedRoute>
              <AuditDetail />
            </ProtectedRoute>
          } />

          {/* Audit edit requires audit_manager or org_admin role */}
          <Route path="/audits/:id/edit" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <AuditEdit />
            </ProtectedRoute>
          } />

          <Route path="/ai-systems" element={
            <ProtectedRoute>
              <AiSystems />
            </ProtectedRoute>
          } />

          <Route path="/ai-systems/*" element={
            <ProtectedRoute>
              <AiSystems />
            </ProtectedRoute>
          } />

          <Route path="/policies" element={
            <ProtectedRoute>
              <div className="p-8">Policies Page (Coming Soon)</div>
            </ProtectedRoute>
          } />

          <Route path="/risks" element={
            <ProtectedRoute>
              <Risks />
            </ProtectedRoute>
          } />

          {/* Risk detail view */}
          <Route path="/risks/:id" element={
            <ProtectedRoute>
              <RiskDetail />
            </ProtectedRoute>
          } />

          <Route path="/vendors" element={
            <ProtectedRoute>
              <Vendors />
            </ProtectedRoute>
          } />

          <Route path="/certificates" element={
            <ProtectedRoute>
              <Certificates />
            </ProtectedRoute>
          } />

          {/* Admin-only routes */}
          <Route path="/settings/billing" element={
            <ProtectedRoute requiredRoles={ADMIN_ROLES}>
              <Billing />
            </ProtectedRoute>
          } />

          <Route path="/settings/users" element={
            <ProtectedRoute requiredRoles={ADMIN_ROLES}>
              <Users />
            </ProtectedRoute>
          } />

          <Route path="/settings/integrations" element={
            <ProtectedRoute requiredRoles={ADMIN_ROLES}>
              <Integrations />
            </ProtectedRoute>
          } />

          <Route path="/settings/audit-logs" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <AuditLogs />
            </ProtectedRoute>
          } />

          {/* General settings routes (accessible by all authenticated users) */}
          <Route path="/settings/profile" element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          } />

          <Route path="/settings/organization" element={
            <ProtectedRoute>
              <Organization />
            </ProtectedRoute>
          } />

          <Route path="/settings" element={
            <ProtectedRoute>
              <div className="p-8">Settings (Coming Soon)</div>
            </ProtectedRoute>
          } />

          {/* Catch all - 404 */}
          <Route path="*" element={
            <div className="flex items-center justify-center min-h-screen">
              <div className="text-center">
                <h1 className="text-6xl font-bold text-gray-300 mb-4">404</h1>
                <p className="text-lg text-muted-foreground">Page not found</p>
                <a href="/" className="text-primary hover:underline mt-4 inline-block">
                  Go Home
                </a>
              </div>
            </div>
          } />
        </Routes>
      </div>
    </AuthProvider>
  );
}

export default App;
