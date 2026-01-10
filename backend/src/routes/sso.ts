import express from 'express';
import { PrismaClient, SsoProvider } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { authenticateToken } from '../middleware/auth';
import ssoService from '../services/ssoService';

const router = express.Router();
const prisma = new PrismaClient();

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Middleware to check if user is org_admin
const requireOrgAdmin = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const user = (req as any).user;
  if (user.role !== 'org_admin') {
    return res.status(403).json({ error: 'Only organization admins can manage SSO' });
  }
  next();
};

// Get available SSO providers
router.get('/providers', authenticateToken, async (req, res) => {
  try {
    const providers = ssoService.getAvailableProviders();
    res.json(providers);
  } catch (error) {
    console.error('Error fetching providers:', error);
    res.status(500).json({ error: 'Failed to fetch providers' });
  }
});

// Get SSO configuration for organization
router.get('/configuration', authenticateToken, async (req, res) => {
  try {
    const user = (req as any).user;
    const config = await ssoService.getSsoConfiguration(user.organizationId);

    if (!config) {
      return res.json({ configured: false });
    }

    // Don't expose sensitive fields
    const { clientSecret, scimBearerToken, ...safeConfig } = config;
    res.json({
      configured: true,
      ...safeConfig,
      hasClientSecret: !!clientSecret,
      hasScimToken: !!scimBearerToken,
    });
  } catch (error) {
    console.error('Error fetching SSO config:', error);
    res.status(500).json({ error: 'Failed to fetch SSO configuration' });
  }
});

// Create or update SSO configuration
router.put('/configuration', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      provider,
      clientId,
      tenantId,
      clientSecret,
      isActive,
      // SAML
      samlEntityId,
      samlAcsUrl,
      samlSloUrl,
      samlCertificate,
      samlMetadataUrl,
      // JIT
      jitProvisioningEnabled,
      jitDefaultRole,
      jitAttributeMappings,
      // SCIM
      scimEnabled,
      scimEndpoint,
      scimSyncGroups,
      scimAutoProvision,
      scimAutoDeprovision,
      // Domain
      allowedDomains,
      enforceOnlySSO,
    } = req.body;

    if (!provider || !clientId) {
      return res.status(400).json({ error: 'Provider and clientId are required' });
    }

    const config = await ssoService.upsertSsoConfiguration(user.organizationId, {
      provider: provider as SsoProvider,
      clientId,
      tenantId,
      clientSecret,
      isActive,
      samlEntityId,
      samlAcsUrl,
      samlSloUrl,
      samlCertificate,
      samlMetadataUrl,
      jitProvisioningEnabled,
      jitDefaultRole,
      jitAttributeMappings,
      scimEnabled,
      scimEndpoint,
      scimSyncGroups,
      scimAutoProvision,
      scimAutoDeprovision,
      allowedDomains,
      enforceOnlySSO,
    });

    res.json(config);
  } catch (error) {
    console.error('Error updating SSO config:', error);
    res.status(500).json({ error: 'Failed to update SSO configuration' });
  }
});

// Delete SSO configuration
router.delete('/configuration', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;

    await prisma.ssoConfiguration.delete({
      where: { organizationId: user.organizationId },
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting SSO config:', error);
    res.status(500).json({ error: 'Failed to delete SSO configuration' });
  }
});

// Generate SCIM token
router.post('/scim/token', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;
    const token = await ssoService.generateScimToken(user.organizationId);

    res.json({
      token,
      message: 'Save this token - it will not be shown again',
    });
  } catch (error) {
    console.error('Error generating SCIM token:', error);
    res.status(500).json({ error: 'Failed to generate SCIM token' });
  }
});

// Get SCIM logs
router.get('/scim/logs', authenticateToken, requireOrgAdmin, async (req, res) => {
  try {
    const user = (req as any).user;
    const limit = parseInt(req.query.limit as string) || 50;

    const logs = await ssoService.getScimLogs(user.organizationId, limit);
    res.json(logs);
  } catch (error) {
    console.error('Error fetching SCIM logs:', error);
    res.status(500).json({ error: 'Failed to fetch SCIM logs' });
  }
});

// OAuth: Start SSO login flow
router.get('/oauth/:organizationSlug/authorize', async (req, res) => {
  try {
    const { organizationSlug } = req.params;

    // Find organization by slug
    const organization = await prisma.organization.findUnique({
      where: { slug: organizationSlug },
    });

    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const redirectUri = `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/sso/oauth/callback`;
    const authUrl = await ssoService.getAuthorizationUrl(organization.id, redirectUri);

    res.redirect(authUrl);
  } catch (error: any) {
    console.error('Error starting SSO:', error);
    res.redirect(`${FRONTEND_URL}/login?error=${encodeURIComponent(error.message)}`);
  }
});

// OAuth: Handle callback
router.get('/oauth/callback', async (req, res) => {
  try {
    const { code, state, error: oauthError } = req.query;

    if (oauthError) {
      return res.redirect(`${FRONTEND_URL}/login?error=${encodeURIComponent(oauthError as string)}`);
    }

    if (!code || !state) {
      return res.redirect(`${FRONTEND_URL}/login?error=Invalid+callback+parameters`);
    }

    // Decode state to get organization ID
    let stateData: { organizationId: string; random: string; timestamp: number };
    try {
      stateData = JSON.parse(Buffer.from(state as string, 'base64url').toString());
    } catch {
      return res.redirect(`${FRONTEND_URL}/login?error=Invalid+state+parameter`);
    }

    // Verify state timestamp (max 10 minutes)
    if (Date.now() - stateData.timestamp > 10 * 60 * 1000) {
      return res.redirect(`${FRONTEND_URL}/login?error=SSO+session+expired`);
    }

    const redirectUri = `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/sso/oauth/callback`;

    // Exchange code for tokens
    const tokens = await ssoService.exchangeCodeForToken(
      stateData.organizationId,
      code as string,
      redirectUri
    );

    // Get user info
    const userInfo = await ssoService.getUserInfo(stateData.organizationId, tokens.access_token);

    // Try to find existing user
    let user = await prisma.user.findUnique({
      where: { email: userInfo.email },
    });

    // JIT provisioning if user doesn't exist
    if (!user) {
      const config = await ssoService.getSsoConfiguration(stateData.organizationId);
      if (config?.jitProvisioningEnabled) {
        const result = await ssoService.jitProvision(stateData.organizationId, userInfo);
        user = result.user;
      } else {
        return res.redirect(`${FRONTEND_URL}/login?error=User+not+found.+Contact+your+administrator.`);
      }
    }

    // Verify user is in the correct organization
    if (user.organizationId !== stateData.organizationId) {
      return res.redirect(`${FRONTEND_URL}/login?error=User+belongs+to+different+organization`);
    }

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // Generate JWT token
    const jwtToken = jwt.sign(
      {
        userId: user.id,
        organizationId: user.organizationId,
        email: user.email,
        role: user.role,
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Redirect to frontend with token
    res.redirect(`${FRONTEND_URL}/sso/callback?token=${jwtToken}`);
  } catch (error: any) {
    console.error('SSO callback error:', error);
    res.redirect(`${FRONTEND_URL}/login?error=${encodeURIComponent(error.message || 'SSO+login+failed')}`);
  }
});

// SAML: Get SP metadata
router.get('/saml/:organizationSlug/metadata', async (req, res) => {
  try {
    const { organizationSlug } = req.params;

    const organization = await prisma.organization.findUnique({
      where: { slug: organizationSlug },
    });

    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const config = await ssoService.getSsoConfiguration(organization.id);
    if (!config || config.provider !== 'saml_generic') {
      return res.status(400).json({ error: 'SAML not configured' });
    }

    const metadata = ssoService.generateSamlMetadata(organization.id, config);
    res.type('application/xml').send(metadata);
  } catch (error) {
    console.error('Error generating SAML metadata:', error);
    res.status(500).json({ error: 'Failed to generate metadata' });
  }
});

// SAML: ACS endpoint (Assertion Consumer Service)
router.post('/saml/callback/:organizationId', async (req, res) => {
  try {
    const { organizationId } = req.params;
    const { SAMLResponse } = req.body;

    // In a production implementation, you would:
    // 1. Parse and validate the SAML response
    // 2. Verify the signature using the IdP's certificate
    // 3. Extract user attributes from the assertion
    // 4. Create/update user and generate JWT

    // For now, return a placeholder response
    res.redirect(`${FRONTEND_URL}/login?error=SAML+implementation+pending`);
  } catch (error: any) {
    console.error('SAML callback error:', error);
    res.redirect(`${FRONTEND_URL}/login?error=${encodeURIComponent(error.message || 'SAML+login+failed')}`);
  }
});

// SCIM 2.0 Endpoints

// SCIM: Get users (for IdP to query)
router.get('/scim/:organizationSlug/Users', async (req, res) => {
  try {
    const { organizationSlug } = req.params;
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const token = authHeader.split(' ')[1];
    const organization = await prisma.organization.findUnique({
      where: { slug: organizationSlug },
    });

    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    // Verify token
    const isValid = await ssoService.verifyScimToken(organization.id, token);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    // Get users
    const users = await prisma.user.findMany({
      where: { organizationId: organization.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Format as SCIM ListResponse
    const scimResponse = {
      schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
      totalResults: users.length,
      Resources: users.map(u => ({
        schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
        id: u.id,
        userName: u.email,
        name: {
          formatted: u.fullName,
        },
        emails: [{ value: u.email, primary: true }],
        active: true,
        meta: {
          resourceType: 'User',
          created: u.createdAt.toISOString(),
          lastModified: u.updatedAt.toISOString(),
        },
      })),
    };

    res.json(scimResponse);
  } catch (error) {
    console.error('SCIM get users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// SCIM: Create user
router.post('/scim/:organizationSlug/Users', async (req, res) => {
  try {
    const { organizationSlug } = req.params;
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const token = authHeader.split(' ')[1];
    const organization = await prisma.organization.findUnique({
      where: { slug: organizationSlug },
    });

    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const isValid = await ssoService.verifyScimToken(organization.id, token);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    const config = await ssoService.getSsoConfiguration(organization.id);
    if (!config) {
      return res.status(400).json({ error: 'SSO not configured' });
    }

    const user = await ssoService.scimProvisionUser(config.id, req.body);

    res.status(201).json({
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
      id: user.id,
      userName: user.email,
      name: { formatted: user.fullName },
      emails: [{ value: user.email, primary: true }],
      active: true,
    });
  } catch (error: any) {
    console.error('SCIM create user error:', error);
    res.status(400).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      detail: error.message,
      status: 400,
    });
  }
});

// SCIM: Update user
router.patch('/scim/:organizationSlug/Users/:userId', async (req, res) => {
  try {
    const { organizationSlug, userId } = req.params;
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const token = authHeader.split(' ')[1];
    const organization = await prisma.organization.findUnique({
      where: { slug: organizationSlug },
    });

    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const isValid = await ssoService.verifyScimToken(organization.id, token);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    // Handle SCIM PATCH operations
    const { Operations } = req.body;
    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Process operations (simplified)
    for (const op of Operations || []) {
      if (op.op === 'replace' && op.path === 'active' && op.value === false) {
        const config = await ssoService.getSsoConfiguration(organization.id);
        if (config) {
          await ssoService.scimDeactivateUser(config.id, user.email);
        }
      }
    }

    res.json({
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
      id: user.id,
      userName: user.email,
    });
  } catch (error: any) {
    console.error('SCIM update user error:', error);
    res.status(400).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      detail: error.message,
      status: 400,
    });
  }
});

export default router;
