import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

import authRoutes from './routes/auth';
import auditsRoutes from './routes/audits';
import aiSystemsRoutes from './routes/aiSystems';
import risksRoutes from './routes/risks';
import usersRoutes from './routes/users';
import organizationsRoutes from './routes/organizations';
import apiKeysRoutes from './routes/apiKeys';
import vendorsRoutes from './routes/vendors';
import certificatesRoutes from './routes/certificates';
import auditLogsRoutes from './routes/auditLogs';
import packagesRoutes from './routes/packages';
import frameworksRoutes from './routes/frameworks';
import subscriptionsRoutes from './routes/subscriptions';
import dashboardRoutes from './routes/dashboard';
import reportsRoutes from './routes/reports';
import publicRoutes from './routes/public';
import policiesRoutes from './routes/policies';
import notificationsRoutes from './routes/notifications';
import slackRoutes from './routes/slack';
import invitationsRoutes from './routes/invitations';
import aiCreditsRoutes from './routes/aiCredits';
import platformAdminRoutes from './routes/platformAdmin';
import predictionsRoutes from './routes/predictions';
import remediationRoutes from './routes/remediation';
import evidenceClassificationRoutes from './routes/evidenceClassification';
import enhancedAuditLogsRoutes from './routes/enhancedAuditLogs';
import rbacRoutes from './routes/rbac';
import ssoRoutes from './routes/sso';
import aiOrchestratorRoutes from './routes/aiOrchestrator';
import controlExtractionRoutes from './routes/controlExtraction';
import knowledgeBaseRoutes from './routes/knowledgeBase';
import controlsDashboardRoutes from './routes/controlsDashboard';

// Import BullMQ workers to start them
import { frameworkGenerationWorker, shutdownFrameworkGenerationJob } from './jobs';

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.get('/api', (req, res) => {
  res.json({
    message: 'AuditAI API',
    version: '1.0.0',
    documentation: '/api/docs'
  });
});

// Auth routes
app.use('/api/auth', authRoutes);

// Protected routes
app.use('/api/audits', auditsRoutes);
app.use('/api/ai-systems', aiSystemsRoutes);
app.use('/api/risks', risksRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/organizations', organizationsRoutes);
app.use('/api/api-keys', apiKeysRoutes);
app.use('/api/vendors', vendorsRoutes);
app.use('/api/certificates', certificatesRoutes);
app.use('/api/audit-logs', auditLogsRoutes);
app.use('/api/packages', packagesRoutes);
app.use('/api/frameworks', frameworksRoutes);
app.use('/api/subscriptions', subscriptionsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/policies', policiesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/slack', slackRoutes);
app.use('/api/ai-credits', aiCreditsRoutes);
app.use('/api/predictions', predictionsRoutes);
app.use('/api/remediation', remediationRoutes);
app.use('/api/evidence-classification', evidenceClassificationRoutes);
app.use('/api/enhanced-audit-logs', enhancedAuditLogsRoutes);
app.use('/api/rbac', rbacRoutes);
app.use('/api/sso', ssoRoutes);
app.use('/api/ai/audit', aiOrchestratorRoutes);
app.use('/api/control-extraction', controlExtractionRoutes);
app.use('/api/knowledge-base', knowledgeBaseRoutes);
app.use('/api/controls-dashboard', controlsDashboardRoutes);

// Public routes (no authentication required)
app.use('/api/public', publicRoutes);
app.use('/api/invitations', invitationsRoutes);

// Platform admin routes (separate auth)
app.use('/api/platform-admin', platformAdminRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
  console.log(`
============================================
  AuditAI API Server
============================================
  Status: Running
  Port: ${PORT}
  Environment: ${process.env.NODE_ENV || 'development'}
  Time: ${new Date().toISOString()}
============================================
  BullMQ Workers:
  - Framework Generation Worker: Active
============================================
  `);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('[Server] SIGTERM received, shutting down gracefully...');
  await shutdownFrameworkGenerationJob();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('[Server] SIGINT received, shutting down gracefully...');
  await shutdownFrameworkGenerationJob();
  process.exit(0);
});

export default app;
