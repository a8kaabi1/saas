import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PlatformAdminProtectedRoute } from './components/PlatformAdminProtectedRoute';
import { PageLoader, PlatformAdminPageLoader } from './components/PageLoader';
import { SessionTimeoutWarning } from './components/SessionTimeoutWarning';
import { OnboardingTour } from './components/OnboardingTour';
import { ImpersonationBanner } from './components/ImpersonationBanner';
import { PlatformAdminProvider } from './context/PlatformAdminContext';

// Lazy load all pages for code splitting
// Public pages
const Landing = lazy(() => import('./pages/Landing').then(m => ({ default: m.Landing })));
const Login = lazy(() => import('./pages/Login').then(m => ({ default: m.Login })));
const Register = lazy(() => import('./pages/Register').then(m => ({ default: m.Register })));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword').then(m => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import('./pages/ResetPassword').then(m => ({ default: m.ResetPassword })));
const Pricing = lazy(() => import('./pages/Pricing').then(m => ({ default: m.Pricing })));
const VerifyCertificate = lazy(() => import('./pages/VerifyCertificate').then(m => ({ default: m.VerifyCertificate })));
const AcceptInvitation = lazy(() => import('./pages/AcceptInvitation').then(m => ({ default: m.AcceptInvitation })));
const AccessDenied = lazy(() => import('./pages/AccessDenied').then(m => ({ default: m.AccessDenied })));

// Core pages
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const Audits = lazy(() => import('./pages/Audits').then(m => ({ default: m.Audits })));
const AuditNew = lazy(() => import('./pages/AuditNew').then(m => ({ default: m.AuditNew })));
const AuditDetail = lazy(() => import('./pages/AuditDetail').then(m => ({ default: m.AuditDetail })));
const AuditEdit = lazy(() => import('./pages/AuditEdit').then(m => ({ default: m.AuditEdit })));
const AuditQuestionnaire = lazy(() => import('./pages/AuditQuestionnaire').then(m => ({ default: m.AuditQuestionnaire })));
const AuditEvidence = lazy(() => import('./pages/AuditEvidence').then(m => ({ default: m.AuditEvidence })));
const AiSystems = lazy(() => import('./pages/AiSystems').then(m => ({ default: m.AiSystems })));
const AiSystemDetail = lazy(() => import('./pages/AiSystemDetail').then(m => ({ default: m.AiSystemDetail })));
const AiSystemEdit = lazy(() => import('./pages/AiSystemEdit').then(m => ({ default: m.AiSystemEdit })));
const Policies = lazy(() => import('./pages/Policies').then(m => ({ default: m.Policies })));
const PolicyNew = lazy(() => import('./pages/PolicyNew').then(m => ({ default: m.PolicyNew })));
const PolicyDetail = lazy(() => import('./pages/PolicyDetail').then(m => ({ default: m.PolicyDetail })));
const PolicyEdit = lazy(() => import('./pages/PolicyEdit').then(m => ({ default: m.PolicyEdit })));
const Risks = lazy(() => import('./pages/Risks').then(m => ({ default: m.Risks })));
const RiskDetail = lazy(() => import('./pages/RiskDetail').then(m => ({ default: m.RiskDetail })));
const RiskEdit = lazy(() => import('./pages/RiskEdit').then(m => ({ default: m.RiskEdit })));
const Vendors = lazy(() => import('./pages/Vendors').then(m => ({ default: m.Vendors })));
const VendorDetail = lazy(() => import('./pages/VendorDetail').then(m => ({ default: m.VendorDetail })));
const Certificates = lazy(() => import('./pages/Certificates').then(m => ({ default: m.Certificates })));
const Reports = lazy(() => import('./pages/Reports').then(m => ({ default: m.Reports })));
const Remediation = lazy(() => import('./pages/Remediation').then(m => ({ default: m.Remediation })));
const ControlExtraction = lazy(() => import('./pages/ControlExtraction').then(m => ({ default: m.ControlExtraction })));
const ControlExtractionDetail = lazy(() => import('./pages/ControlExtractionDetail').then(m => ({ default: m.ControlExtractionDetail })));
const ControlsDashboard = lazy(() => import('./pages/ControlsDashboard').then(m => ({ default: m.ControlsDashboard })));

// Settings pages
const Billing = lazy(() => import('./pages/settings/Billing').then(m => ({ default: m.Billing })));
const Users = lazy(() => import('./pages/settings/Users').then(m => ({ default: m.Users })));
const Integrations = lazy(() => import('./pages/settings/Integrations').then(m => ({ default: m.Integrations })));
const Profile = lazy(() => import('./pages/settings/Profile').then(m => ({ default: m.Profile })));
const Organization = lazy(() => import('./pages/settings/Organization').then(m => ({ default: m.Organization })));
const AuditLogs = lazy(() => import('./pages/settings/AuditLogs').then(m => ({ default: m.AuditLogs })));
const RoleManagement = lazy(() => import('./pages/settings/RoleManagement').then(m => ({ default: m.RoleManagement })));
const NotificationSettings = lazy(() => import('./pages/settings/NotificationSettings').then(m => ({ default: m.NotificationSettings })));
const AiUsage = lazy(() => import('./pages/settings/AiUsage').then(m => ({ default: m.AiUsage })));

// Platform Admin pages (separate chunk)
const PlatformAdminLogin = lazy(() => import('./pages/platform-admin/PlatformAdminLogin').then(m => ({ default: m.PlatformAdminLogin })));
const PlatformAdminDashboard = lazy(() => import('./pages/platform-admin/PlatformAdminDashboard').then(m => ({ default: m.PlatformAdminDashboard })));
const PlatformAdminOrganizations = lazy(() => import('./pages/platform-admin/PlatformAdminOrganizations').then(m => ({ default: m.PlatformAdminOrganizations })));
const PlatformAdminOrganizationDetail = lazy(() => import('./pages/platform-admin/PlatformAdminOrganizationDetail').then(m => ({ default: m.PlatformAdminOrganizationDetail })));
const PlatformAdminUsers = lazy(() => import('./pages/platform-admin/PlatformAdminUsers').then(m => ({ default: m.PlatformAdminUsers })));
const PlatformAdminUserDetail = lazy(() => import('./pages/platform-admin/PlatformAdminUserDetail').then(m => ({ default: m.PlatformAdminUserDetail })));
const PlatformAdminSubscriptions = lazy(() => import('./pages/platform-admin/PlatformAdminSubscriptions').then(m => ({ default: m.PlatformAdminSubscriptions })));
const PlatformAdminAnalytics = lazy(() => import('./pages/platform-admin/PlatformAdminAnalytics').then(m => ({ default: m.PlatformAdminAnalytics })));
const PlatformAdminHealth = lazy(() => import('./pages/platform-admin/PlatformAdminHealth').then(m => ({ default: m.PlatformAdminHealth })));
const PlatformAdminAuditLogs = lazy(() => import('./pages/platform-admin/PlatformAdminAuditLogs').then(m => ({ default: m.PlatformAdminAuditLogs })));
const PlatformAdminSecurity = lazy(() => import('./pages/platform-admin/PlatformAdminSecurity'));
const PlatformAdminRevenue = lazy(() => import('./pages/platform-admin/PlatformAdminRevenue'));
const PlatformAdminUsageAnalytics = lazy(() => import('./pages/platform-admin/PlatformAdminUsageAnalytics').then(m => ({ default: m.PlatformAdminUsageAnalytics })));
const PlatformAdminReports = lazy(() => import('./pages/platform-admin/PlatformAdminReports').then(m => ({ default: m.PlatformAdminReports })));
const PlatformAdminAnnouncements = lazy(() => import('./pages/platform-admin/PlatformAdminAnnouncements').then(m => ({ default: m.PlatformAdminAnnouncements })));
const PlatformAdminEmail = lazy(() => import('./pages/platform-admin/PlatformAdminEmail').then(m => ({ default: m.PlatformAdminEmail })));
const PlatformAdminSupport = lazy(() => import('./pages/platform-admin/PlatformAdminSupport').then(m => ({ default: m.PlatformAdminSupport })));
const PlatformAdminMaintenance = lazy(() => import('./pages/platform-admin/PlatformAdminMaintenance').then(m => ({ default: m.PlatformAdminMaintenance })));
const PlatformAdminConfiguration = lazy(() => import('./pages/platform-admin/PlatformAdminConfiguration').then(m => ({ default: m.PlatformAdminConfiguration })));
const PlatformAdminAdmins = lazy(() => import('./pages/platform-admin/PlatformAdminAdmins').then(m => ({ default: m.PlatformAdminAdmins })));
const PlatformAdminCollaboration = lazy(() => import('./pages/platform-admin/PlatformAdminCollaboration').then(m => ({ default: m.PlatformAdminCollaboration })));
const PlatformAdminControlExtraction = lazy(() => import('./pages/platform-admin/PlatformAdminControlExtraction').then(m => ({ default: m.PlatformAdminControlExtraction })));
const PlatformAdminControlExtractionDetail = lazy(() => import('./pages/platform-admin/PlatformAdminControlExtractionDetail').then(m => ({ default: m.PlatformAdminControlExtractionDetail })));
const PlatformAdminKnowledgeBase = lazy(() => import('./pages/platform-admin/PlatformAdminKnowledgeBase').then(m => ({ default: m.PlatformAdminKnowledgeBase })));
const PlatformAdminControlsDashboard = lazy(() => import('./pages/platform-admin/PlatformAdminControlsDashboard').then(m => ({ default: m.PlatformAdminControlsDashboard })));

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
          <Route path="/" element={
            <Suspense fallback={<PageLoader />}>
              <Landing />
            </Suspense>
          } />
          <Route path="/pricing" element={
            <Suspense fallback={<PageLoader />}>
              <Pricing />
            </Suspense>
          } />
          <Route path="/verify-certificate" element={
            <Suspense fallback={<PageLoader />}>
              <VerifyCertificate />
            </Suspense>
          } />
          <Route path="/verify-certificate/:certNumber" element={
            <Suspense fallback={<PageLoader />}>
              <VerifyCertificate />
            </Suspense>
          } />

          <Route path="/login" element={
            <Suspense fallback={<PageLoader />}>
              <Login />
            </Suspense>
          } />
          <Route path="/register" element={
            <Suspense fallback={<PageLoader />}>
              <Register />
            </Suspense>
          } />
          <Route path="/forgot-password" element={
            <Suspense fallback={<PageLoader />}>
              <ForgotPassword />
            </Suspense>
          } />
          <Route path="/reset-password/:token" element={
            <Suspense fallback={<PageLoader />}>
              <ResetPassword />
            </Suspense>
          } />
          <Route path="/accept-invitation/:token" element={
            <Suspense fallback={<PageLoader />}>
              <AcceptInvitation />
            </Suspense>
          } />
          <Route path="/access-denied" element={
            <Suspense fallback={<PageLoader />}>
              <AccessDenied />
            </Suspense>
          } />

          {/* Platform Admin Routes */}
          <Route path="/platform-admin/login" element={
            <PlatformAdminProvider>
              <Suspense fallback={<PlatformAdminPageLoader />}>
                <PlatformAdminLogin />
              </Suspense>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminDashboard />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/organizations" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminOrganizations />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/organizations/:id" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminOrganizationDetail />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/users" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminUsers />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/users/:id" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminUserDetail />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/subscriptions" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminSubscriptions />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/analytics" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminAnalytics />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/health" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminHealth />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/audit-logs" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminAuditLogs />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/security" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminSecurity />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/revenue" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminRevenue />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/usage" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminUsageAnalytics />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/reports" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminReports />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/announcements" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminAnnouncements />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/email" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminEmail />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/support" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminSupport />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/maintenance" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminMaintenance />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/configuration" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminConfiguration />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/admins" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminAdmins />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/collaboration" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminCollaboration />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/control-extraction" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminControlExtraction />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/control-extraction/:id" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminControlExtractionDetail />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/knowledge-base" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminKnowledgeBase />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />
          <Route path="/platform-admin/controls-dashboard" element={
            <PlatformAdminProvider>
              <PlatformAdminProtectedRoute>
                <Suspense fallback={<PlatformAdminPageLoader />}>
                  <PlatformAdminControlsDashboard />
                </Suspense>
              </PlatformAdminProtectedRoute>
            </PlatformAdminProvider>
          } />

          {/* Protected routes */}
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Dashboard />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/audits" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Audits />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Audit creation requires audit_manager or org_admin role */}
          <Route path="/audits/new" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <AuditNew />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Audit detail view */}
          <Route path="/audits/:id" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <AuditDetail />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Audit edit requires audit_manager or org_admin role */}
          <Route path="/audits/:id/edit" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <AuditEdit />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Audit questionnaire */}
          <Route path="/audits/:id/questionnaire" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <AuditQuestionnaire />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Audit evidence upload */}
          <Route path="/audits/:id/evidence" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <AuditEvidence />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/ai-systems" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <AiSystems />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* AI Systems create - uses same component with auto-open modal */}
          <Route path="/ai-systems/new" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <AiSystems />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* AI System detail view */}
          <Route path="/ai-systems/:id" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <AiSystemDetail />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* AI System edit view */}
          <Route path="/ai-systems/:id/edit" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <AiSystemEdit />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/policies" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Policies />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/policies/new" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <PolicyNew />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/policies/:id" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <PolicyDetail />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Policy edit view */}
          <Route path="/policies/:id/edit" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <PolicyEdit />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/risks" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Risks />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Risk create - uses same component with auto-open modal */}
          <Route path="/risks/new" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Risks />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Risk detail view */}
          <Route path="/risks/:id" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <RiskDetail />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Risk edit view */}
          <Route path="/risks/:id/edit" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <RiskEdit />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/vendors" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Vendors />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Vendor detail view */}
          <Route path="/vendors/:id" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <VendorDetail />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/certificates" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Certificates />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/reports" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Reports />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/remediation" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Remediation />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/remediation/:id" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Remediation />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Control Extraction routes */}
          <Route path="/control-extraction" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <ControlExtraction />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/control-extraction/:id" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <ControlExtractionDetail />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Controls Dashboard */}
          <Route path="/controls-dashboard" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <ControlsDashboard />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* Admin-only routes */}
          <Route path="/settings/billing" element={
            <ProtectedRoute requiredRoles={ADMIN_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <Billing />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/settings/users" element={
            <ProtectedRoute requiredRoles={ADMIN_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <Users />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/settings/integrations" element={
            <ProtectedRoute requiredRoles={ADMIN_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <Integrations />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/settings/audit-logs" element={
            <ProtectedRoute requiredRoles={AUDIT_MANAGER_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <AuditLogs />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/settings/roles" element={
            <ProtectedRoute requiredRoles={ADMIN_ROLES}>
              <Suspense fallback={<PageLoader />}>
                <RoleManagement />
              </Suspense>
            </ProtectedRoute>
          } />

          {/* General settings routes (accessible by all authenticated users) */}
          <Route path="/settings/profile" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Profile />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/settings/organization" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Organization />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/settings/notifications" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <NotificationSettings />
              </Suspense>
            </ProtectedRoute>
          } />

          <Route path="/settings/ai-usage" element={
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <AiUsage />
              </Suspense>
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
