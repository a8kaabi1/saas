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
import { RoleManagement } from './pages/settings/RoleManagement';
import { AuditNew } from './pages/AuditNew';
import { AuditDetail } from './pages/AuditDetail';
import { AuditEdit } from './pages/AuditEdit';
import { AuditQuestionnaire } from './pages/AuditQuestionnaire';
import { AuditEvidence } from './pages/AuditEvidence';
import { RiskDetail } from './pages/RiskDetail';
import { RiskEdit } from './pages/RiskEdit';
import { VendorDetail } from './pages/VendorDetail';
import { AiSystemDetail } from './pages/AiSystemDetail';
import { AiSystemEdit } from './pages/AiSystemEdit';
import { Landing } from './pages/Landing';
import { Pricing } from './pages/Pricing';
import { VerifyCertificate } from './pages/VerifyCertificate';
import { Policies } from './pages/Policies';
import { PolicyNew } from './pages/PolicyNew';
import { PolicyDetail } from './pages/PolicyDetail';
import { PolicyEdit } from './pages/PolicyEdit';
import { Reports } from './pages/Reports';
import { Remediation } from './pages/Remediation';
import { SessionTimeoutWarning } from './components/SessionTimeoutWarning';
import { OnboardingTour } from './components/OnboardingTour';
import { ImpersonationBanner } from './components/ImpersonationBanner';
import { NotificationSettings } from './pages/settings/NotificationSettings';
import { AcceptInvitation } from './pages/AcceptInvitation';
import { AiUsage } from './pages/settings/AiUsage';
import { PlatformAdminProvider } from './context/PlatformAdminContext';
import { PlatformAdminLogin } from './pages/platform-admin/PlatformAdminLogin';
import { PlatformAdminDashboard } from './pages/platform-admin/PlatformAdminDashboard';
import { PlatformAdminOrganizations } from './pages/platform-admin/PlatformAdminOrganizations';
import { PlatformAdminUsers } from './pages/platform-admin/PlatformAdminUsers';
import { PlatformAdminSubscriptions } from './pages/platform-admin/PlatformAdminSubscriptions';
import { PlatformAdminAnalytics } from './pages/platform-admin/PlatformAdminAnalytics';
import { PlatformAdminHealth } from './pages/platform-admin/PlatformAdminHealth';
import { PlatformAdminOrganizationDetail } from './pages/platform-admin/PlatformAdminOrganizationDetail';
import { PlatformAdminUserDetail } from './pages/platform-admin/PlatformAdminUserDetail';
import { PlatformAdminAuditLogs } from './pages/platform-admin/PlatformAdminAuditLogs';
import PlatformAdminSecurity from './pages/platform-admin/PlatformAdminSecurity';
import PlatformAdminRevenue from './pages/platform-admin/PlatformAdminRevenue';
import { PlatformAdminUsageAnalytics } from './pages/platform-admin/PlatformAdminUsageAnalytics';
import { PlatformAdminReports } from './pages/platform-admin/PlatformAdminReports';
import { PlatformAdminAnnouncements } from './pages/platform-admin/PlatformAdminAnnouncements';
import { PlatformAdminEmail } from './pages/platform-admin/PlatformAdminEmail';
import { PlatformAdminSupport } from './pages/platform-admin/PlatformAdminSupport';
import { PlatformAdminMaintenance } from './pages/platform-admin/PlatformAdminMaintenance';
import { PlatformAdminConfiguration } from './pages/platform-admin/PlatformAdminConfiguration';
import { PlatformAdminAdmins } from './pages/platform-admin/PlatformAdminAdmins';
import { PlatformAdminCollaboration } from './pages/platform-admin/PlatformAdminCollaboration';
import { Soc2Dashboard } from './pages/Soc2Dashboard';
import { Soc2ControlDetail } from './pages/Soc2ControlDetail';
import { GdprDashboard } from './pages/GdprDashboard';
import { VulnerabilityDashboard } from './pages/VulnerabilityDashboard';
import { PciDssDashboard } from './pages/PciDssDashboard';
import { PentestDashboard } from './pages/PentestDashboard';
import { Iso27001Dashboard } from './pages/Iso27001Dashboard';

// Admin-only roles
const ADMIN_ROLES = ['org_admin'];

// Roles that can create/manage audits
const AUDIT_MANAGER_ROLES = ['org_admin', 'audit_manager'];

function App() {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-background">
        <SessionTimeoutWarning />
        <OnboardingTour />
        <ImpersonationBanner />
        <Routes>
          {/* Public routes */}
          <Route path="/" element={<Landing />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/verify-certificate" element={<VerifyCertificate />} />
          <Route path="/verify-certificate/:certNumber" element={<VerifyCertificate />} />

          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/accept-invitation/:token" element={<AcceptInvitation />} />
          <Route path="/access-denied" element={<AccessDenied />} />

          {/* Platform Admin Routes */}
          <Route path="/platform-admin/login" element={
            <PlatformAdminProvider>
              <PlatformAdminLogin />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin" element={
            <PlatformAdminProvider>
              <PlatformAdminDashboard />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/organizations" element={
            <PlatformAdminProvider>
              <PlatformAdminOrganizations />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/organizations/:id" element={
            <PlatformAdminProvider>
              <PlatformAdminOrganizationDetail />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/users" element={
            <PlatformAdminProvider>
              <PlatformAdminUsers />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/users/:id" element={
            <PlatformAdminProvider>
              <PlatformAdminUserDetail />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/subscriptions" element={
            <PlatformAdminProvider>
              <PlatformAdminSubscriptions />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/analytics" element={
            <PlatformAdminProvider>
              <PlatformAdminAnalytics />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/health" element={
            <PlatformAdminProvider>
              <PlatformAdminHealth />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/audit-logs" element={
            <PlatformAdminProvider>
              <PlatformAdminAuditLogs />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/security" element={
            <PlatformAdminProvider>
              <PlatformAdminSecurity />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/revenue" element={
            <PlatformAdminProvider>
              <PlatformAdminRevenue />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/usage" element={
            <PlatformAdminProvider>
              <PlatformAdminUsageAnalytics />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/reports" element={
            <PlatformAdminProvider>
              <PlatformAdminReports />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/announcements" element={
            <PlatformAdminProvider>
              <PlatformAdminAnnouncements />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/email" element={
            <PlatformAdminProvider>
              <PlatformAdminEmail />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/support" element={
            <PlatformAdminProvider>
              <PlatformAdminSupport />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/maintenance" element={
            <PlatformAdminProvider>
              <PlatformAdminMaintenance />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/configuration" element={
            <PlatformAdminProvider>
              <PlatformAdminConfiguration />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/admins" element={
            <PlatformAdminProvider>
              <PlatformAdminAdmins />
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/collaboration" element={
            <PlatformAdminProvider>
              <PlatformAdminCollaboration />
            </PlatformAdminProvider>
          } />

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

          {/* Audit questionnaire */}
          <Route path="/audits/:id/questionnaire" element={
            <ProtectedRoute>
              <AuditQuestionnaire />
            </ProtectedRoute>
          } />

          {/* Audit evidence upload */}
          <Route path="/audits/:id/evidence" element={
            <ProtectedRoute>
              <AuditEvidence />
            </ProtectedRoute>
          } />

          <Route path="/ai-systems" element={
            <ProtectedRoute>
              <AiSystems />
            </ProtectedRoute>
          } />

          {/* AI Systems create - uses same component with auto-open modal */}
          <Route path="/ai-systems/new" element={
            <ProtectedRoute>
              <AiSystems />
            </ProtectedRoute>
          } />

          {/* AI System detail view */}
          <Route path="/ai-systems/:id" element={
            <ProtectedRoute>
              <AiSystemDetail />
            </ProtectedRoute>
          } />

          {/* AI System edit view */}
          <Route path="/ai-systems/:id/edit" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <AiSystemEdit />
            </ProtectedRoute>
          } />

          <Route path="/policies" element={
            <ProtectedRoute>
              <Policies />
            </ProtectedRoute>
          } />

          <Route path="/policies/new" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <PolicyNew />
            </ProtectedRoute>
          } />

          <Route path="/policies/:id" element={
            <ProtectedRoute>
              <PolicyDetail />
            </ProtectedRoute>
          } />

          {/* Policy edit view */}
          <Route path="/policies/:id/edit" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <PolicyEdit />
            </ProtectedRoute>
          } />

          <Route path="/risks" element={
            <ProtectedRoute>
              <Risks />
            </ProtectedRoute>
          } />

          {/* Risk create - uses same component with auto-open modal */}
          <Route path="/risks/new" element={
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

          {/* Risk edit view */}
          <Route path="/risks/:id/edit" element={
            <ProtectedRoute>
              <RiskEdit />
            </ProtectedRoute>
          } />

          <Route path="/vendors" element={
            <ProtectedRoute>
              <Vendors />
            </ProtectedRoute>
          } />

          {/* Vendor detail view */}
          <Route path="/vendors/:id" element={
            <ProtectedRoute>
              <VendorDetail />
            </ProtectedRoute>
          } />

          <Route path="/certificates" element={
            <ProtectedRoute>
              <Certificates />
            </ProtectedRoute>
          } />

          <Route path="/reports" element={
            <ProtectedRoute>
              <Reports />
            </ProtectedRoute>
          } />

          <Route path="/remediation" element={
            <ProtectedRoute>
              <Remediation />
            </ProtectedRoute>
          } />

          <Route path="/remediation/:id" element={
            <ProtectedRoute>
              <Remediation />
            </ProtectedRoute>
          } />

          {/* SOC 2 Compliance Routes */}
          <Route path="/soc2" element={
            <ProtectedRoute>
              <Soc2Dashboard />
            </ProtectedRoute>
          } />
          <Route path="/soc2/controls/:id" element={
            <ProtectedRoute>
              <Soc2ControlDetail />
            </ProtectedRoute>
          } />

          {/* GDPR Compliance Routes */}
          <Route path="/gdpr" element={
            <ProtectedRoute>
              <GdprDashboard />
            </ProtectedRoute>
          } />

          {/* Vulnerability Management Routes */}
          <Route path="/vulnerabilities" element={
            <ProtectedRoute>
              <VulnerabilityDashboard />
            </ProtectedRoute>
          } />

          {/* PCI-DSS Compliance Routes */}
          <Route path="/pcidss" element={
            <ProtectedRoute>
              <PciDssDashboard />
            </ProtectedRoute>
          } />

          {/* Penetration Test Tracking Routes */}
          <Route path="/pentest" element={
            <ProtectedRoute>
              <PentestDashboard />
            </ProtectedRoute>
          } />

          {/* ISO 27001 Continuous Compliance Routes */}
          <Route path="/iso27001" element={
            <ProtectedRoute>
              <Iso27001Dashboard />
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

          <Route path="/settings/roles" element={
            <ProtectedRoute requiredRoles={ADMIN_ROLES}>
              <RoleManagement />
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

          <Route path="/settings/notifications" element={
            <ProtectedRoute>
              <NotificationSettings />
            </ProtectedRoute>
          } />

          <Route path="/settings/ai-usage" element={
            <ProtectedRoute>
              <AiUsage />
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
