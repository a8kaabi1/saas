import { PrismaClient, SsoProvider, UserRole, ScimProvisioningAction } from '@prisma/client';
import crypto from 'crypto';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

// Provider configurations
const PROVIDER_CONFIGS = {
  azure_ad: {
    authorizationUrl: 'https://login.microsoftonline.com/{tenantId}/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/{tenantId}/oauth2/v2.0/token',
    userInfoUrl: 'https://graph.microsoft.com/v1.0/me',
    scopes: ['openid', 'profile', 'email', 'User.Read'],
  },
  google_workspace: {
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    scopes: ['openid', 'profile', 'email'],
  },
  okta: {
    authorizationUrl: 'https://{domain}/oauth2/default/v1/authorize',
    tokenUrl: 'https://{domain}/oauth2/default/v1/token',
    userInfoUrl: 'https://{domain}/oauth2/default/v1/userinfo',
    scopes: ['openid', 'profile', 'email'],
  },
  saml_generic: {
    // SAML doesn't use OAuth URLs
    scopes: [],
  },
};

interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  id_token?: string;
}

interface OAuthUserInfo {
  id: string;
  email: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  picture?: string;
}

interface JitProvisionResult {
  user: any;
  created: boolean;
}

class SsoService {
  // Get SSO configuration for an organization
  async getSsoConfiguration(organizationId: string) {
    return prisma.ssoConfiguration.findUnique({
      where: { organizationId },
      include: {
        scimLogs: {
          take: 10,
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  // Create or update SSO configuration
  async upsertSsoConfiguration(
    organizationId: string,
    data: {
      provider: SsoProvider;
      clientId: string;
      tenantId?: string;
      clientSecret?: string;
      isActive?: boolean;
      // SAML fields
      samlEntityId?: string;
      samlAcsUrl?: string;
      samlSloUrl?: string;
      samlCertificate?: string;
      samlMetadataUrl?: string;
      // JIT provisioning
      jitProvisioningEnabled?: boolean;
      jitDefaultRole?: string;
      jitAttributeMappings?: Record<string, string>;
      // SCIM
      scimEnabled?: boolean;
      scimEndpoint?: string;
      scimBearerToken?: string;
      scimSyncGroups?: boolean;
      scimAutoProvision?: boolean;
      scimAutoDeprovision?: boolean;
      // Domain restrictions
      allowedDomains?: string[];
      enforceOnlySSO?: boolean;
    }
  ) {
    const existing = await prisma.ssoConfiguration.findUnique({
      where: { organizationId },
    });

    // Get provider config for URLs
    const providerConfig = PROVIDER_CONFIGS[data.provider];

    // Build authorization URLs based on provider
    let authorizationUrl = providerConfig.authorizationUrl;
    let tokenUrl = providerConfig.tokenUrl;
    let userInfoUrl = providerConfig.userInfoUrl;

    if (data.provider === 'azure_ad' && data.tenantId) {
      authorizationUrl = authorizationUrl?.replace('{tenantId}', data.tenantId);
      tokenUrl = tokenUrl?.replace('{tenantId}', data.tenantId);
    } else if (data.provider === 'okta' && data.tenantId) {
      authorizationUrl = authorizationUrl?.replace('{domain}', data.tenantId);
      tokenUrl = tokenUrl?.replace('{domain}', data.tenantId);
      userInfoUrl = userInfoUrl?.replace('{domain}', data.tenantId);
    }

    const configData = {
      provider: data.provider,
      clientId: data.clientId,
      tenantId: data.tenantId || '',
      clientSecret: data.clientSecret,
      isActive: data.isActive ?? false,
      authorizationUrl,
      tokenUrl,
      userInfoUrl,
      scopes: providerConfig.scopes,
      // SAML
      samlEntityId: data.samlEntityId,
      samlAcsUrl: data.samlAcsUrl,
      samlSloUrl: data.samlSloUrl,
      samlCertificate: data.samlCertificate,
      samlMetadataUrl: data.samlMetadataUrl,
      // JIT
      jitProvisioningEnabled: data.jitProvisioningEnabled ?? false,
      jitDefaultRole: data.jitDefaultRole,
      jitAttributeMappings: data.jitAttributeMappings || {},
      // SCIM
      scimEnabled: data.scimEnabled ?? false,
      scimEndpoint: data.scimEndpoint,
      scimBearerToken: data.scimBearerToken,
      scimSyncGroups: data.scimSyncGroups ?? false,
      scimAutoProvision: data.scimAutoProvision ?? false,
      scimAutoDeprovision: data.scimAutoDeprovision ?? false,
      // Domain
      allowedDomains: data.allowedDomains || [],
      enforceOnlySSO: data.enforceOnlySSO ?? false,
    };

    if (existing) {
      return prisma.ssoConfiguration.update({
        where: { organizationId },
        data: configData,
      });
    }

    return prisma.ssoConfiguration.create({
      data: {
        organizationId,
        ...configData,
      },
    });
  }

  // Generate OAuth authorization URL
  async getAuthorizationUrl(organizationId: string, redirectUri: string): Promise<string> {
    const config = await this.getSsoConfiguration(organizationId);
    if (!config || !config.isActive) {
      throw new Error('SSO not configured or not active');
    }

    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(32).toString('hex');

    // Store state for verification (in production, use Redis or similar)
    // For now, encode org ID in state
    const encodedState = Buffer.from(JSON.stringify({
      organizationId,
      random: state,
      timestamp: Date.now(),
    })).toString('base64url');

    const params = new URLSearchParams({
      client_id: config.clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: config.scopes.join(' '),
      state: encodedState,
      nonce,
    });

    // Provider-specific params
    if (config.provider === 'google_workspace') {
      params.append('access_type', 'offline');
      params.append('prompt', 'consent');
      if (config.allowedDomains.length > 0) {
        params.append('hd', config.allowedDomains[0]); // Google hd parameter for domain restriction
      }
    }

    return `${config.authorizationUrl}?${params.toString()}`;
  }

  // Exchange authorization code for tokens
  async exchangeCodeForToken(
    organizationId: string,
    code: string,
    redirectUri: string
  ): Promise<OAuthTokenResponse> {
    const config = await this.getSsoConfiguration(organizationId);
    if (!config || !config.isActive || !config.tokenUrl) {
      throw new Error('SSO not configured or not active');
    }

    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: config.clientId,
      client_secret: config.clientSecret || '',
    });

    const response = await fetch(config.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token exchange failed: ${error}`);
    }

    return response.json();
  }

  // Get user info from provider
  async getUserInfo(organizationId: string, accessToken: string): Promise<OAuthUserInfo> {
    const config = await this.getSsoConfiguration(organizationId);
    if (!config || !config.userInfoUrl) {
      throw new Error('SSO not configured');
    }

    const response = await fetch(config.userInfoUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error('Failed to get user info');
    }

    const data = await response.json();

    // Normalize user info across providers
    let userInfo: OAuthUserInfo;

    switch (config.provider) {
      case 'azure_ad':
        userInfo = {
          id: data.id,
          email: data.mail || data.userPrincipalName,
          name: data.displayName,
          firstName: data.givenName,
          lastName: data.surname,
        };
        break;
      case 'google_workspace':
        userInfo = {
          id: data.sub,
          email: data.email,
          name: data.name,
          firstName: data.given_name,
          lastName: data.family_name,
          picture: data.picture,
        };
        break;
      case 'okta':
        userInfo = {
          id: data.sub,
          email: data.email,
          name: data.name,
          firstName: data.given_name,
          lastName: data.family_name,
        };
        break;
      default:
        userInfo = {
          id: data.sub || data.id,
          email: data.email,
          name: data.name || `${data.firstName || ''} ${data.lastName || ''}`.trim(),
          firstName: data.firstName || data.given_name,
          lastName: data.lastName || data.family_name,
        };
    }

    return userInfo;
  }

  // JIT (Just-in-Time) provisioning
  async jitProvision(
    organizationId: string,
    userInfo: OAuthUserInfo
  ): Promise<JitProvisionResult> {
    const config = await this.getSsoConfiguration(organizationId);
    if (!config || !config.jitProvisioningEnabled) {
      throw new Error('JIT provisioning not enabled');
    }

    // Check domain restrictions
    if (config.allowedDomains.length > 0) {
      const emailDomain = userInfo.email.split('@')[1];
      if (!config.allowedDomains.includes(emailDomain)) {
        throw new Error(`Email domain ${emailDomain} not allowed`);
      }
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: userInfo.email },
    });

    if (existingUser) {
      // Update existing user if in same org
      if (existingUser.organizationId === organizationId) {
        const updated = await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            lastLoginAt: new Date(),
            fullName: userInfo.name || existingUser.fullName,
          },
        });
        return { user: updated, created: false };
      }
      throw new Error('User exists in a different organization');
    }

    // Create new user via JIT provisioning
    const defaultRole = (config.jitDefaultRole as UserRole) || 'viewer';
    const temporaryPassword = crypto.randomBytes(32).toString('hex');
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);

    const newUser = await prisma.user.create({
      data: {
        organizationId,
        email: userInfo.email,
        passwordHash,
        fullName: userInfo.name || `${userInfo.firstName || ''} ${userInfo.lastName || ''}`.trim() || userInfo.email,
        role: defaultRole,
        emailVerified: true, // SSO users are verified by provider
        avatarUrl: userInfo.picture,
        lastLoginAt: new Date(),
      },
    });

    // Log JIT provisioning if SCIM is enabled
    if (config.scimEnabled) {
      await this.logScimAction(config.id, {
        action: 'create_user',
        externalUserId: userInfo.id,
        internalUserId: newUser.id,
        userEmail: userInfo.email,
        success: true,
      });
    }

    return { user: newUser, created: true };
  }

  // SCIM provisioning
  async scimProvisionUser(
    ssoConfigId: string,
    scimUser: {
      schemas: string[];
      userName: string;
      name?: { givenName?: string; familyName?: string; formatted?: string };
      emails?: { value: string; primary?: boolean; type?: string }[];
      active?: boolean;
      externalId?: string;
    }
  ) {
    const config = await prisma.ssoConfiguration.findUnique({
      where: { id: ssoConfigId },
    });

    if (!config || !config.scimEnabled) {
      throw new Error('SCIM not enabled');
    }

    const email = scimUser.emails?.find(e => e.primary)?.value || scimUser.userName;
    const fullName = scimUser.name?.formatted ||
      `${scimUser.name?.givenName || ''} ${scimUser.name?.familyName || ''}`.trim() ||
      email;

    // Check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      // Update user
      const updated = await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          fullName,
          // Handle deactivation if active is false
        },
      });

      await this.logScimAction(ssoConfigId, {
        action: 'update_user',
        externalUserId: scimUser.externalId,
        internalUserId: updated.id,
        userEmail: email,
        success: true,
        requestPayload: scimUser,
      });

      return updated;
    }

    // Create new user if auto-provision is enabled
    if (!config.scimAutoProvision) {
      throw new Error('Auto-provisioning disabled');
    }

    const temporaryPassword = crypto.randomBytes(32).toString('hex');
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);
    const defaultRole = (config.jitDefaultRole as UserRole) || 'viewer';

    const newUser = await prisma.user.create({
      data: {
        organizationId: config.organizationId,
        email,
        passwordHash,
        fullName,
        role: defaultRole,
        emailVerified: true,
      },
    });

    await this.logScimAction(ssoConfigId, {
      action: 'create_user',
      externalUserId: scimUser.externalId,
      internalUserId: newUser.id,
      userEmail: email,
      success: true,
      requestPayload: scimUser,
    });

    return newUser;
  }

  // SCIM deactivate user
  async scimDeactivateUser(ssoConfigId: string, email: string) {
    const config = await prisma.ssoConfiguration.findUnique({
      where: { id: ssoConfigId },
    });

    if (!config || !config.scimEnabled || !config.scimAutoDeprovision) {
      throw new Error('SCIM deprovisioning not enabled');
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // Instead of deleting, we could add a "deactivated" field
    // For now, log the action
    await this.logScimAction(ssoConfigId, {
      action: 'deactivate_user',
      internalUserId: user.id,
      userEmail: email,
      success: true,
    });

    return user;
  }

  // Log SCIM action
  private async logScimAction(
    ssoConfigId: string,
    data: {
      action: ScimProvisioningAction;
      externalUserId?: string;
      internalUserId?: string;
      userEmail?: string;
      success: boolean;
      errorMessage?: string;
      requestPayload?: any;
      responsePayload?: any;
    }
  ) {
    return prisma.scimProvisioningLog.create({
      data: {
        ssoConfigId,
        action: data.action,
        externalUserId: data.externalUserId,
        internalUserId: data.internalUserId,
        userEmail: data.userEmail,
        success: data.success,
        errorMessage: data.errorMessage,
        requestPayload: data.requestPayload,
        responsePayload: data.responsePayload,
      },
    });
  }

  // Get SCIM provisioning logs
  async getScimLogs(organizationId: string, limit = 50) {
    const config = await this.getSsoConfiguration(organizationId);
    if (!config) {
      return [];
    }

    return prisma.scimProvisioningLog.findMany({
      where: { ssoConfigId: config.id },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  // Generate SCIM bearer token
  async generateScimToken(organizationId: string): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    const hashedToken = await bcrypt.hash(token, 10);

    await prisma.ssoConfiguration.update({
      where: { organizationId },
      data: { scimBearerToken: hashedToken },
    });

    return token;
  }

  // Verify SCIM bearer token
  async verifyScimToken(organizationId: string, token: string): Promise<boolean> {
    const config = await this.getSsoConfiguration(organizationId);
    if (!config || !config.scimBearerToken) {
      return false;
    }

    return bcrypt.compare(token, config.scimBearerToken);
  }

  // Generate SAML metadata (simplified)
  generateSamlMetadata(organizationId: string, config: any): string {
    const entityId = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/sso/${organizationId}`;
    const acsUrl = `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/sso/saml/callback/${organizationId}`;

    return `<?xml version="1.0" encoding="UTF-8"?>
<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">
  <SPSSODescriptor AuthnRequestsSigned="false" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</NameIDFormat>
    <AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${acsUrl}" index="0" isDefault="true"/>
  </SPSSODescriptor>
</EntityDescriptor>`;
  }

  // Get available SSO providers with their configurations
  getAvailableProviders() {
    return [
      {
        id: 'azure_ad',
        name: 'Microsoft Azure AD',
        type: 'oauth',
        configFields: ['clientId', 'tenantId', 'clientSecret'],
        features: ['sso', 'jit', 'scim'],
      },
      {
        id: 'google_workspace',
        name: 'Google Workspace',
        type: 'oauth',
        configFields: ['clientId', 'clientSecret'],
        features: ['sso', 'jit'],
      },
      {
        id: 'okta',
        name: 'Okta',
        type: 'oauth',
        configFields: ['clientId', 'clientSecret', 'tenantId'],
        features: ['sso', 'jit', 'scim'],
      },
      {
        id: 'saml_generic',
        name: 'SAML 2.0 (Generic)',
        type: 'saml',
        configFields: ['samlEntityId', 'samlAcsUrl', 'samlCertificate', 'samlMetadataUrl'],
        features: ['sso', 'jit'],
      },
    ];
  }
}

export const ssoService = new SsoService();
export default ssoService;
