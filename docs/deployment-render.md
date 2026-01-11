# Deploying AuditAI to Render.com

This guide provides step-by-step instructions for deploying the AuditAI platform to Render.com.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Architecture Overview](#architecture-overview)
3. [Step 1: Create a Render Account](#step-1-create-a-render-account)
4. [Step 2: Set Up PostgreSQL Database](#step-2-set-up-postgresql-database)
5. [Step 3: Set Up Redis](#step-3-set-up-redis)
6. [Step 4: Deploy the Backend API](#step-4-deploy-the-backend-api)
7. [Step 5: Deploy the Frontend](#step-5-deploy-the-frontend)
8. [Step 6: Configure External Services](#step-6-configure-external-services)
9. [Step 7: Run Database Migrations](#step-7-run-database-migrations)
10. [Step 8: Verify Deployment](#step-8-verify-deployment)
11. [Troubleshooting](#troubleshooting)
12. [Cost Estimation](#cost-estimation)

---

## Prerequisites

Before starting, ensure you have:

- [ ] A Render.com account (free tier available)
- [ ] Git repository with your AuditAI code pushed
- [ ] Stripe account with API keys (for payments)
- [ ] Anthropic API key (for AI features)
- [ ] AWS S3 bucket or Cloudflare R2 (for file storage)
- [ ] SendGrid account (optional, for emails)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Render.com                           │
│                                                             │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐     │
│  │   Frontend  │    │   Backend   │    │    Redis    │     │
│  │   (Static)  │───▶│   (Node.js) │───▶│   (Cache)   │     │
│  └─────────────┘    └──────┬──────┘    └─────────────┘     │
│                            │                                │
│                     ┌──────▼──────┐                        │
│                     │ PostgreSQL  │                        │
│                     │  (Database) │                        │
│                     └─────────────┘                        │
└─────────────────────────────────────────────────────────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
         ┌────────┐    ┌──────────┐   ┌──────────┐
         │ Stripe │    │ Anthropic│   │  AWS S3  │
         └────────┘    └──────────┘   └──────────┘
```

### Services Required

| Service | Render Type | Purpose |
|---------|------------|---------|
| PostgreSQL | Render PostgreSQL | Primary database |
| Redis | Render Redis | Caching & job queues |
| Backend | Web Service | API server |
| Frontend | Static Site | React application |

---

## Step 1: Create a Render Account

1. Go to [https://render.com](https://render.com)
2. Click **Get Started Free**
3. Sign up with GitHub, GitLab, or email
4. Verify your email address
5. Connect your GitHub/GitLab account (recommended for auto-deploy)

---

## Step 2: Set Up PostgreSQL Database

### Create the Database

1. From the Render Dashboard, click **New +** → **PostgreSQL**

2. Configure the database:
   - **Name**: `auditai-db`
   - **Database**: `auditai`
   - **User**: `auditai_user`
   - **Region**: Select closest to your users (e.g., `Oregon (US West)`)
   - **PostgreSQL Version**: `15`
   - **Plan**:
     - **Starter** ($7/mo) - For development/testing
     - **Standard** ($20/mo) - For production (recommended)
     - **Pro** ($95/mo) - For high-traffic production

3. Click **Create Database**

4. Wait for the database to be created (2-3 minutes)

5. **Copy the connection strings** from the database info page:
   - **Internal Database URL**: Use this for backend (faster, within Render network)
   - **External Database URL**: Use for local development/migrations

### Database Connection String Format

```
postgresql://auditai_user:PASSWORD@HOST:5432/auditai
```

> **Important**: The Internal URL should be used for the backend service. It looks like:
> `postgres://auditai_user:xxx@dpg-xxx-a.oregon-postgres.render.com/auditai`

---

## Step 3: Set Up Redis

### Create Redis Instance

1. From the Render Dashboard, click **New +** → **Redis**

2. Configure Redis:
   - **Name**: `auditai-redis`
   - **Region**: Same region as PostgreSQL
   - **Maxmemory Policy**: `allkeys-lru`
   - **Plan**:
     - **Starter** ($10/mo) - For development
     - **Standard** ($30/mo) - For production (recommended)

3. Click **Create Redis**

4. **Copy the Internal Redis URL**:
   ```
   redis://red-xxx:6379
   ```

---

## Step 4: Deploy the Backend API

### 4.1 Prepare Your Repository

Ensure your repository has the following structure:

```
your-repo/
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
├── frontend/
│   └── ...
└── prisma/
    └── schema.prisma
```

### 4.2 Create a render.yaml (Blueprint)

Create a `render.yaml` file in your repository root:

```yaml
services:
  # Backend API Service
  - type: web
    name: auditai-api
    runtime: node
    region: oregon
    plan: starter
    rootDir: backend
    buildCommand: npm install && npx prisma generate && npm run build
    startCommand: npm run start
    healthCheckPath: /health
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        fromDatabase:
          name: auditai-db
          property: connectionString
      - key: REDIS_URL
        fromService:
          type: redis
          name: auditai-redis
          property: connectionString
      - key: JWT_SECRET
        generateValue: true
      - key: JWT_REFRESH_SECRET
        generateValue: true
      - key: PORT
        value: 10000
      - key: FRONTEND_URL
        sync: false
      - key: STRIPE_SECRET_KEY
        sync: false
      - key: STRIPE_WEBHOOK_SECRET
        sync: false
      - key: ANTHROPIC_API_KEY
        sync: false
      - key: AWS_ACCESS_KEY_ID
        sync: false
      - key: AWS_SECRET_ACCESS_KEY
        sync: false
      - key: AWS_S3_BUCKET
        sync: false
      - key: AWS_REGION
        sync: false

  # Frontend Static Site
  - type: web
    name: auditai-frontend
    runtime: static
    rootDir: frontend
    buildCommand: npm install && npm run build
    staticPublishPath: dist
    headers:
      - path: /*
        name: Cache-Control
        value: public, max-age=31536000
    routes:
      - type: rewrite
        source: /*
        destination: /index.html
    envVars:
      - key: VITE_API_URL
        sync: false
      - key: VITE_STRIPE_PUBLISHABLE_KEY
        sync: false

databases:
  - name: auditai-db
    plan: starter
    databaseName: auditai
    user: auditai_user
```

### 4.3 Manual Deployment (Alternative)

If you prefer manual setup:

1. From Render Dashboard, click **New +** → **Web Service**

2. Connect your repository

3. Configure the service:
   - **Name**: `auditai-api`
   - **Region**: Same as database
   - **Branch**: `main` (or your production branch)
   - **Root Directory**: `backend`
   - **Runtime**: `Node`
   - **Build Command**:
     ```bash
     npm install && npx prisma generate && npm run build
     ```
   - **Start Command**:
     ```bash
     npm run start
     ```
   - **Plan**: Starter ($7/mo) or higher

4. Add **Environment Variables** (click **Advanced**):

   | Key | Value |
   |-----|-------|
   | `NODE_ENV` | `production` |
   | `PORT` | `10000` |
   | `DATABASE_URL` | (Internal PostgreSQL URL from Step 2) |
   | `REDIS_URL` | (Internal Redis URL from Step 3) |
   | `JWT_SECRET` | (Generate: `openssl rand -hex 64`) |
   | `JWT_REFRESH_SECRET` | (Generate: `openssl rand -hex 64`) |
   | `FRONTEND_URL` | `https://auditai-frontend.onrender.com` |
   | `STRIPE_SECRET_KEY` | `sk_live_...` |
   | `STRIPE_WEBHOOK_SECRET` | `whsec_...` |
   | `ANTHROPIC_API_KEY` | `sk-ant-...` |
   | `AWS_ACCESS_KEY_ID` | Your AWS key |
   | `AWS_SECRET_ACCESS_KEY` | Your AWS secret |
   | `AWS_S3_BUCKET` | `auditai-production` |
   | `AWS_REGION` | `us-east-1` |

5. Click **Create Web Service**

### 4.4 Add Health Check Endpoint

Ensure your backend has a health check endpoint. Add to `backend/src/index.ts`:

```typescript
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});
```

---

## Step 5: Deploy the Frontend

### 5.1 Create Static Site

1. From Render Dashboard, click **New +** → **Static Site**

2. Connect your repository

3. Configure the static site:
   - **Name**: `auditai-frontend`
   - **Branch**: `main`
   - **Root Directory**: `frontend`
   - **Build Command**:
     ```bash
     npm install && npm run build
     ```
   - **Publish Directory**: `dist`

4. Add **Environment Variables**:

   | Key | Value |
   |-----|-------|
   | `VITE_API_URL` | `https://auditai-api.onrender.com` |
   | `VITE_STRIPE_PUBLISHABLE_KEY` | `pk_live_...` |
   | `VITE_APP_NAME` | `AuditAI` |

5. Click **Create Static Site**

### 5.2 Configure SPA Routing

Add a `_redirects` file in `frontend/public/`:

```
/*    /index.html   200
```

Or add rewrite rules in Render settings:
- **Source**: `/*`
- **Destination**: `/index.html`
- **Action**: Rewrite

---

## Step 6: Configure External Services

### 6.1 Stripe Webhook

1. Go to [Stripe Dashboard](https://dashboard.stripe.com/webhooks)
2. Click **Add endpoint**
3. Enter your webhook URL:
   ```
   https://auditai-api.onrender.com/api/subscriptions/webhook
   ```
4. Select events to listen for:
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
5. Copy the **Signing secret** and add it as `STRIPE_WEBHOOK_SECRET`

### 6.2 AWS S3 Bucket

1. Create an S3 bucket in AWS Console
2. Configure CORS:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "PUT", "POST", "DELETE"],
    "AllowedOrigins": ["https://auditai-frontend.onrender.com"],
    "ExposeHeaders": ["ETag"]
  }
]
```

3. Create an IAM user with S3 access and get credentials

### 6.3 Alternative: Cloudflare R2 (S3-compatible)

If you prefer Cloudflare R2 (cheaper, no egress fees):

1. Create R2 bucket in Cloudflare Dashboard
2. Get R2 API credentials
3. Set environment variables:
   ```
   AWS_ACCESS_KEY_ID=<R2 access key>
   AWS_SECRET_ACCESS_KEY=<R2 secret key>
   S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
   AWS_S3_BUCKET=auditai-production
   ```

---

## Step 7: Run Database Migrations

### Option A: Using Render Shell

1. Go to your backend service in Render
2. Click **Shell** tab
3. Run:
   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   ```

### Option B: Using Local Machine

1. Get the **External** database URL from Render
2. Run locally:
   ```bash
   DATABASE_URL="postgresql://..." npx prisma migrate deploy
   ```

### Option C: Deploy Hook (Recommended)

Add a deploy hook in your `render.yaml`:

```yaml
services:
  - type: web
    name: auditai-api
    # ... other config
    buildCommand: npm install && npx prisma generate && npx prisma migrate deploy && npm run build
```

---

## Step 8: Verify Deployment

### 8.1 Check Service Status

1. Go to Render Dashboard
2. Verify all services show **Live** status:
   - ✅ `auditai-db` - PostgreSQL
   - ✅ `auditai-redis` - Redis
   - ✅ `auditai-api` - Backend
   - ✅ `auditai-frontend` - Frontend

### 8.2 Test Endpoints

```bash
# Health check
curl https://auditai-api.onrender.com/health

# API test
curl https://auditai-api.onrender.com/api/packages
```

### 8.3 Test Frontend

1. Open `https://auditai-frontend.onrender.com`
2. Verify the login page loads
3. Test registration and login flow

### 8.4 Verify Background Jobs

Check Redis connection and BullMQ jobs:

1. Go to backend service shell
2. Run:
   ```bash
   node -e "const Redis = require('ioredis'); const r = new Redis(process.env.REDIS_URL); r.ping().then(console.log);"
   ```

---

## Troubleshooting

### Common Issues

#### 1. Build Fails - Prisma Generate

**Error**: `Prisma schema not found`

**Solution**: Ensure `prisma/schema.prisma` is accessible from `backend/` directory:

```yaml
buildCommand: cd .. && npx prisma generate && cd backend && npm run build
```

Or update `package.json`:
```json
{
  "prisma": {
    "schema": "../prisma/schema.prisma"
  }
}
```

#### 2. Database Connection Refused

**Error**: `ECONNREFUSED` or `Connection refused`

**Solution**:
- Use **Internal** database URL, not External
- Ensure database and backend are in the same region

#### 3. CORS Errors

**Error**: `Access-Control-Allow-Origin` errors

**Solution**: Update backend CORS configuration:

```typescript
app.use(cors({
  origin: process.env.FRONTEND_URL,
  credentials: true
}));
```

#### 4. Environment Variables Not Loading

**Solution**:
- Vite requires `VITE_` prefix for frontend env vars
- Rebuild the static site after changing env vars

#### 5. Cold Starts (Free Tier)

**Issue**: First request takes 30+ seconds

**Solution**:
- Upgrade to paid plan ($7/mo) to avoid spin-down
- Or use a service like UptimeRobot to ping every 14 minutes

### Viewing Logs

1. Go to your service in Render Dashboard
2. Click **Logs** tab
3. Use filters:
   - `level:error` - Show only errors
   - `prisma` - Database queries
   - `stripe` - Payment events

---

## Cost Estimation

### Development/Testing

| Service | Plan | Monthly Cost |
|---------|------|--------------|
| PostgreSQL | Starter | $7 |
| Redis | Starter | $10 |
| Backend | Starter | $7 |
| Frontend | Static (Free) | $0 |
| **Total** | | **$24/mo** |

### Production (Recommended)

| Service | Plan | Monthly Cost |
|---------|------|--------------|
| PostgreSQL | Standard | $20 |
| Redis | Standard | $30 |
| Backend | Standard | $25 |
| Frontend | Static (Free) | $0 |
| **Total** | | **$75/mo** |

### High-Traffic Production

| Service | Plan | Monthly Cost |
|---------|------|--------------|
| PostgreSQL | Pro | $95 |
| Redis | Pro | $90 |
| Backend | Pro | $85 |
| Frontend | Static (Free) | $0 |
| **Total** | | **$270/mo** |

### External Services (Additional)

| Service | Estimated Cost |
|---------|---------------|
| AWS S3 | ~$5-20/mo |
| Anthropic Claude | Pay per use |
| Stripe | 2.9% + 30¢ per transaction |
| SendGrid | Free tier / $15+/mo |

---

## Custom Domain Setup

### Backend API

1. Go to your backend service settings
2. Click **Custom Domains**
3. Add: `api.yourdomain.com`
4. Add DNS records:
   - Type: `CNAME`
   - Name: `api`
   - Value: `auditai-api.onrender.com`

### Frontend

1. Go to your static site settings
2. Click **Custom Domains**
3. Add: `app.yourdomain.com`
4. Add DNS records:
   - Type: `CNAME`
   - Name: `app`
   - Value: `auditai-frontend.onrender.com`

### Update Environment Variables

After adding custom domains:

```
# Backend
FRONTEND_URL=https://app.yourdomain.com

# Frontend
VITE_API_URL=https://api.yourdomain.com
```

---

## Auto-Deploy Configuration

Render automatically deploys on push to your connected branch. To configure:

1. Go to service **Settings**
2. Under **Build & Deploy**:
   - **Auto-Deploy**: Yes
   - **Branch**: `main`
   - **Build Filters**: (optional) Only deploy on changes to specific paths

### Deploy Hooks

Get a deploy hook URL for CI/CD integration:

1. Go to service **Settings**
2. Copy **Deploy Hook** URL
3. Use in GitHub Actions:

```yaml
- name: Trigger Render Deploy
  run: curl -X POST ${{ secrets.RENDER_DEPLOY_HOOK }}
```

---

## Next Steps

After successful deployment:

1. [ ] Set up monitoring with Render's built-in metrics
2. [ ] Configure backup schedule for PostgreSQL
3. [ ] Set up log aggregation (e.g., Papertrail, Datadog)
4. [ ] Configure alerting for errors
5. [ ] Test the complete user flow
6. [ ] Set up staging environment

---

## Support

- **Render Documentation**: https://render.com/docs
- **Render Status**: https://status.render.com
- **Community**: https://community.render.com
- **AuditAI Support**: support@auditai.com
