# Deploying AuditAI to Microsoft Azure (Middle East Region)

This guide provides step-by-step instructions for deploying the AuditAI platform to Microsoft Azure with a focus on the UAE North (Dubai) and Qatar Central regions for Middle East compliance and data residency requirements.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Architecture Overview](#architecture-overview)
3. [Azure Regions in Middle East](#azure-regions-in-middle-east)
4. [Step 1: Azure Account Setup](#step-1-azure-account-setup)
5. [Step 2: Create Resource Group](#step-2-create-resource-group)
6. [Step 3: Set Up Azure Database for PostgreSQL](#step-3-set-up-azure-database-for-postgresql)
7. [Step 4: Set Up Azure Cache for Redis](#step-4-set-up-azure-cache-for-redis)
8. [Step 5: Set Up Azure Blob Storage](#step-5-set-up-azure-blob-storage)
9. [Step 6: Deploy Backend to Azure App Service](#step-6-deploy-backend-to-azure-app-service)
10. [Step 7: Deploy Frontend to Azure Static Web Apps](#step-7-deploy-frontend-to-azure-static-web-apps)
11. [Step 8: Configure Azure Key Vault](#step-8-configure-azure-key-vault)
12. [Step 9: Set Up Azure Front Door (CDN)](#step-9-set-up-azure-front-door-cdn)
13. [Step 10: Run Database Migrations](#step-10-run-database-migrations)
14. [Step 11: Configure Monitoring](#step-11-configure-monitoring)
15. [Alternative: Azure Kubernetes Service (AKS)](#alternative-azure-kubernetes-service-aks)
16. [Compliance Considerations](#compliance-considerations)
17. [Troubleshooting](#troubleshooting)
18. [Cost Estimation](#cost-estimation)

---

## Prerequisites

Before starting, ensure you have:

- [ ] Azure account with active subscription
- [ ] Azure CLI installed locally (`az --version`)
- [ ] Git repository with AuditAI code
- [ ] Stripe account with API keys
- [ ] Anthropic API key
- [ ] Domain name (for production)
- [ ] Understanding of Azure services

### Install Azure CLI

```bash
# macOS
brew install azure-cli

# Windows
winget install Microsoft.AzureCLI

# Linux (Ubuntu/Debian)
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash
```

### Login to Azure

```bash
az login
az account set --subscription "Your Subscription Name"
```

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     Azure (UAE North / Qatar Central)                   │
│                                                                         │
│  ┌─────────────────┐                                                   │
│  │  Azure Front    │                                                   │
│  │  Door (CDN)     │                                                   │
│  └────────┬────────┘                                                   │
│           │                                                            │
│  ┌────────┴────────────────────────────────────────┐                   │
│  │                                                  │                   │
│  ▼                                                  ▼                   │
│  ┌─────────────────┐                    ┌─────────────────┐            │
│  │  Static Web App │                    │   App Service   │            │
│  │   (Frontend)    │───────────────────▶│   (Backend API) │            │
│  └─────────────────┘                    └────────┬────────┘            │
│                                                  │                      │
│                         ┌────────────────────────┼────────────────┐    │
│                         │                        │                │    │
│                         ▼                        ▼                ▼    │
│              ┌─────────────────┐    ┌─────────────────┐  ┌──────────┐ │
│              │ Azure Database  │    │  Azure Cache    │  │  Blob    │ │
│              │ for PostgreSQL  │    │  for Redis      │  │ Storage  │ │
│              └─────────────────┘    └─────────────────┘  └──────────┘ │
│                                                                         │
│  ┌─────────────────┐                    ┌─────────────────┐            │
│  │   Key Vault     │                    │ Application     │            │
│  │   (Secrets)     │                    │ Insights        │            │
│  └─────────────────┘                    └─────────────────┘            │
└─────────────────────────────────────────────────────────────────────────┘
```

### Azure Services Used

| Service | Purpose | Middle East Availability |
|---------|---------|-------------------------|
| Azure Database for PostgreSQL | Primary database | UAE North ✅, Qatar Central ✅ |
| Azure Cache for Redis | Caching & job queues | UAE North ✅, Qatar Central ✅ |
| Azure Blob Storage | File storage | UAE North ✅, Qatar Central ✅ |
| Azure App Service | Backend API hosting | UAE North ✅, Qatar Central ✅ |
| Azure Static Web Apps | Frontend hosting | Global edge locations |
| Azure Key Vault | Secrets management | UAE North ✅, Qatar Central ✅ |
| Azure Front Door | CDN & WAF | Global with ME edge |
| Application Insights | Monitoring | UAE North ✅, Qatar Central ✅ |

---

## Azure Regions in Middle East

### Available Regions

| Region | Location | Code | Notes |
|--------|----------|------|-------|
| **UAE North** | Dubai | `uaenorth` | Primary ME hub, full services |
| **UAE Central** | Abu Dhabi | `uaecentral` | Limited services |
| **Qatar Central** | Doha | `qatarcentral` | Full services, newer |

### Recommended Region: UAE North (Dubai)

For most Middle East deployments, **UAE North** is recommended because:
- Full service availability
- Mature infrastructure
- Strategic location for GCC countries
- Compliance with UAE data residency laws

### Data Residency Compliance

Azure Middle East regions support:
- UAE NESA (National Electronic Security Authority)
- Qatar National Cyber Security Agency
- GDPR (for EU data subjects)
- Saudi Arabia PDPL (when paired with connectivity)

---

## Step 1: Azure Account Setup

### 1.1 Create Azure Account

1. Go to [https://azure.microsoft.com](https://azure.microsoft.com)
2. Click **Start free** or **Sign in**
3. Complete registration with payment method
4. New accounts receive $200 credit for 30 days

### 1.2 Set Up Subscription

```bash
# List subscriptions
az account list --output table

# Set active subscription
az account set --subscription "Your-Subscription-ID"

# Verify
az account show
```

---

## Step 2: Create Resource Group

A resource group contains all related Azure resources.

```bash
# Set variables
RESOURCE_GROUP="auditai-production"
LOCATION="uaenorth"  # Or "qatarcentral"

# Create resource group
az group create \
  --name $RESOURCE_GROUP \
  --location $LOCATION \
  --tags Environment=Production Project=AuditAI
```

### Verify Creation

```bash
az group show --name $RESOURCE_GROUP
```

---

## Step 3: Set Up Azure Database for PostgreSQL

### 3.1 Create PostgreSQL Flexible Server

```bash
# Set variables
DB_SERVER_NAME="auditai-db-uae"
DB_ADMIN_USER="auditai_admin"
DB_ADMIN_PASSWORD="$(openssl rand -base64 24)"  # Save this securely!
DB_NAME="auditai"

# Create PostgreSQL Flexible Server
az postgres flexible-server create \
  --resource-group $RESOURCE_GROUP \
  --name $DB_SERVER_NAME \
  --location $LOCATION \
  --admin-user $DB_ADMIN_USER \
  --admin-password "$DB_ADMIN_PASSWORD" \
  --sku-name Standard_B2s \
  --tier Burstable \
  --storage-size 32 \
  --version 15 \
  --public-access None \
  --high-availability Disabled \
  --tags Environment=Production

# Create database
az postgres flexible-server db create \
  --resource-group $RESOURCE_GROUP \
  --server-name $DB_SERVER_NAME \
  --database-name $DB_NAME

# Display connection string
echo "Connection String:"
echo "postgresql://$DB_ADMIN_USER:$DB_ADMIN_PASSWORD@$DB_SERVER_NAME.postgres.database.azure.com:5432/$DB_NAME?sslmode=require"
```

### 3.2 Configure Firewall Rules

For App Service access:

```bash
# Allow Azure services
az postgres flexible-server firewall-rule create \
  --resource-group $RESOURCE_GROUP \
  --name $DB_SERVER_NAME \
  --rule-name AllowAzureServices \
  --start-ip-address 0.0.0.0 \
  --end-ip-address 0.0.0.0
```

For local development (optional):

```bash
# Get your IP
MY_IP=$(curl -s ifconfig.me)

# Add firewall rule
az postgres flexible-server firewall-rule create \
  --resource-group $RESOURCE_GROUP \
  --name $DB_SERVER_NAME \
  --rule-name AllowMyIP \
  --start-ip-address $MY_IP \
  --end-ip-address $MY_IP
```

### 3.3 PostgreSQL SKU Options

| SKU | vCores | RAM | Storage | Monthly Cost (UAE) |
|-----|--------|-----|---------|-------------------|
| Standard_B1ms | 1 | 2 GB | 32 GB | ~$15 |
| Standard_B2s | 2 | 4 GB | 32 GB | ~$30 |
| Standard_D2s_v3 | 2 | 8 GB | 64 GB | ~$120 |
| Standard_D4s_v3 | 4 | 16 GB | 128 GB | ~$240 |

---

## Step 4: Set Up Azure Cache for Redis

### 4.1 Create Redis Cache

```bash
REDIS_NAME="auditai-redis-uae"

# Create Redis Cache
az redis create \
  --resource-group $RESOURCE_GROUP \
  --name $REDIS_NAME \
  --location $LOCATION \
  --sku Basic \
  --vm-size C0 \
  --enable-non-ssl-port false \
  --minimum-tls-version 1.2 \
  --tags Environment=Production
```

> **Note**: Redis creation takes 15-20 minutes.

### 4.2 Get Redis Connection String

```bash
# Get hostname
REDIS_HOST=$(az redis show \
  --resource-group $RESOURCE_GROUP \
  --name $REDIS_NAME \
  --query hostName -o tsv)

# Get primary key
REDIS_KEY=$(az redis list-keys \
  --resource-group $RESOURCE_GROUP \
  --name $REDIS_NAME \
  --query primaryKey -o tsv)

# Connection string format
echo "REDIS_URL=rediss://:$REDIS_KEY@$REDIS_HOST:6380"
```

### 4.3 Redis SKU Options

| SKU | Memory | Monthly Cost (UAE) | Notes |
|-----|--------|-------------------|-------|
| Basic C0 | 250 MB | ~$18 | Development |
| Basic C1 | 1 GB | ~$45 | Small production |
| Standard C1 | 1 GB | ~$90 | With replication |
| Premium P1 | 6 GB | ~$270 | Clustering, persistence |

---

## Step 5: Set Up Azure Blob Storage

### 5.1 Create Storage Account

```bash
STORAGE_ACCOUNT="auditaistorageuae"  # Must be globally unique, lowercase

# Create storage account
az storage account create \
  --resource-group $RESOURCE_GROUP \
  --name $STORAGE_ACCOUNT \
  --location $LOCATION \
  --sku Standard_LRS \
  --kind StorageV2 \
  --access-tier Hot \
  --https-only true \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false
```

### 5.2 Create Blob Container

```bash
CONTAINER_NAME="evidence-files"

# Get storage key
STORAGE_KEY=$(az storage account keys list \
  --resource-group $RESOURCE_GROUP \
  --account-name $STORAGE_ACCOUNT \
  --query '[0].value' -o tsv)

# Create container
az storage container create \
  --name $CONTAINER_NAME \
  --account-name $STORAGE_ACCOUNT \
  --account-key $STORAGE_KEY \
  --public-access off
```

### 5.3 Configure CORS for Frontend Access

```bash
az storage cors add \
  --account-name $STORAGE_ACCOUNT \
  --account-key $STORAGE_KEY \
  --services b \
  --methods GET PUT POST DELETE OPTIONS \
  --origins "https://auditai.yourdomain.com" \
  --allowed-headers "*" \
  --exposed-headers "ETag" \
  --max-age 3600
```

### 5.4 Get Storage Connection Details

```bash
echo "Storage Account: $STORAGE_ACCOUNT"
echo "Container: $CONTAINER_NAME"
echo "Access Key: $STORAGE_KEY"
echo ""
echo "For S3-compatible access:"
echo "S3_ENDPOINT=https://$STORAGE_ACCOUNT.blob.core.windows.net"
```

---

## Step 6: Deploy Backend to Azure App Service

### 6.1 Create App Service Plan

```bash
APP_SERVICE_PLAN="auditai-plan-uae"

# Create App Service Plan
az appservice plan create \
  --resource-group $RESOURCE_GROUP \
  --name $APP_SERVICE_PLAN \
  --location $LOCATION \
  --sku B2 \
  --is-linux
```

### App Service SKU Options

| SKU | vCPU | RAM | Monthly Cost (UAE) | Notes |
|-----|------|-----|-------------------|-------|
| B1 | 1 | 1.75 GB | ~$15 | Basic, development |
| B2 | 2 | 3.5 GB | ~$30 | Basic, small production |
| S1 | 1 | 1.75 GB | ~$75 | Standard, auto-scale |
| S2 | 2 | 3.5 GB | ~$150 | Standard, staging slots |
| P1v3 | 2 | 8 GB | ~$120 | Premium, better performance |
| P2v3 | 4 | 16 GB | ~$240 | Premium, high traffic |

### 6.2 Create Web App

```bash
WEB_APP_NAME="auditai-api-uae"  # Must be globally unique

# Create Web App with Node.js 20
az webapp create \
  --resource-group $RESOURCE_GROUP \
  --plan $APP_SERVICE_PLAN \
  --name $WEB_APP_NAME \
  --runtime "NODE:20-lts" \
  --startup-file "npm run start"
```

### 6.3 Configure Application Settings

```bash
# Set all environment variables
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings \
    NODE_ENV="production" \
    PORT="8080" \
    DATABASE_URL="postgresql://$DB_ADMIN_USER:$DB_ADMIN_PASSWORD@$DB_SERVER_NAME.postgres.database.azure.com:5432/$DB_NAME?sslmode=require" \
    REDIS_URL="rediss://:$REDIS_KEY@$REDIS_HOST:6380" \
    JWT_SECRET="$(openssl rand -hex 64)" \
    JWT_REFRESH_SECRET="$(openssl rand -hex 64)" \
    FRONTEND_URL="https://auditai.yourdomain.com" \
    STRIPE_SECRET_KEY="sk_live_your_key" \
    STRIPE_WEBHOOK_SECRET="whsec_your_secret" \
    ANTHROPIC_API_KEY="sk-ant-your_key" \
    AZURE_STORAGE_ACCOUNT="$STORAGE_ACCOUNT" \
    AZURE_STORAGE_KEY="$STORAGE_KEY" \
    AZURE_STORAGE_CONTAINER="$CONTAINER_NAME"
```

### 6.4 Configure Build Settings

```bash
# Set build command
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings \
    SCM_DO_BUILD_DURING_DEPLOYMENT="true" \
    WEBSITE_RUN_FROM_PACKAGE="0"
```

### 6.5 Deploy from Git Repository

#### Option A: GitHub Actions (Recommended)

1. Get publish profile:

```bash
az webapp deployment list-publishing-profiles \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --xml
```

2. Add to GitHub Secrets as `AZURE_WEBAPP_PUBLISH_PROFILE`

3. Create `.github/workflows/azure-backend.yml`:

```yaml
name: Deploy Backend to Azure

on:
  push:
    branches: [main]
    paths:
      - 'backend/**'
      - 'prisma/**'

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: backend/package-lock.json

      - name: Install dependencies
        working-directory: ./backend
        run: npm ci

      - name: Generate Prisma Client
        run: npx prisma generate

      - name: Build
        working-directory: ./backend
        run: npm run build

      - name: Deploy to Azure Web App
        uses: azure/webapps-deploy@v2
        with:
          app-name: 'auditai-api-uae'
          publish-profile: ${{ secrets.AZURE_WEBAPP_PUBLISH_PROFILE }}
          package: ./backend
```

#### Option B: Azure CLI Deployment

```bash
# Build locally
cd backend
npm install
npm run build

# Create deployment package
zip -r deploy.zip . -x "node_modules/*" -x ".git/*"

# Deploy
az webapp deployment source config-zip \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --src deploy.zip
```

### 6.6 Enable Health Check

```bash
az webapp config set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --generic-configurations '{"healthCheckPath": "/health"}'
```

---

## Step 7: Deploy Frontend to Azure Static Web Apps

### 7.1 Create Static Web App

```bash
STATIC_WEB_APP_NAME="auditai-frontend-uae"

# Create via Azure Portal or CLI
az staticwebapp create \
  --resource-group $RESOURCE_GROUP \
  --name $STATIC_WEB_APP_NAME \
  --location "eastasia"  # Closest edge location with good ME connectivity
```

> **Note**: Static Web Apps use global edge locations. Content is served from the closest edge to users.

### 7.2 Configure via Azure Portal (Recommended)

1. Go to Azure Portal → Static Web Apps → Create
2. Connect to your GitHub repository
3. Configure build settings:
   - **App location**: `/frontend`
   - **API location**: (leave empty)
   - **Output location**: `dist`
4. Set environment variables in Configuration:
   - `VITE_API_URL`: `https://auditai-api-uae.azurewebsites.net`
   - `VITE_STRIPE_PUBLISHABLE_KEY`: `pk_live_...`

### 7.3 Create GitHub Actions Workflow

Azure auto-generates this, but you can customize:

```yaml
name: Deploy Frontend to Azure Static Web Apps

on:
  push:
    branches: [main]
    paths:
      - 'frontend/**'

jobs:
  build_and_deploy:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Build And Deploy
        uses: Azure/static-web-apps-deploy@v1
        with:
          azure_static_web_apps_api_token: ${{ secrets.AZURE_STATIC_WEB_APPS_API_TOKEN }}
          repo_token: ${{ secrets.GITHUB_TOKEN }}
          action: "upload"
          app_location: "/frontend"
          output_location: "dist"
        env:
          VITE_API_URL: https://auditai-api-uae.azurewebsites.net
          VITE_STRIPE_PUBLISHABLE_KEY: ${{ secrets.STRIPE_PUBLISHABLE_KEY }}
```

### 7.4 Configure SPA Routing

Create `frontend/staticwebapp.config.json`:

```json
{
  "navigationFallback": {
    "rewrite": "/index.html",
    "exclude": ["/assets/*", "/*.js", "/*.css", "/*.ico", "/*.png", "/*.svg"]
  },
  "globalHeaders": {
    "Cache-Control": "public, max-age=31536000, immutable"
  },
  "mimeTypes": {
    ".json": "application/json"
  }
}
```

---

## Step 8: Configure Azure Key Vault

For secure secrets management:

### 8.1 Create Key Vault

```bash
KEY_VAULT_NAME="auditai-kv-uae"  # Must be globally unique

# Create Key Vault
az keyvault create \
  --resource-group $RESOURCE_GROUP \
  --name $KEY_VAULT_NAME \
  --location $LOCATION \
  --enable-rbac-authorization true
```

### 8.2 Store Secrets

```bash
# Store secrets
az keyvault secret set --vault-name $KEY_VAULT_NAME --name "jwt-secret" --value "$(openssl rand -hex 64)"
az keyvault secret set --vault-name $KEY_VAULT_NAME --name "jwt-refresh-secret" --value "$(openssl rand -hex 64)"
az keyvault secret set --vault-name $KEY_VAULT_NAME --name "stripe-secret-key" --value "sk_live_..."
az keyvault secret set --vault-name $KEY_VAULT_NAME --name "anthropic-api-key" --value "sk-ant-..."
az keyvault secret set --vault-name $KEY_VAULT_NAME --name "database-password" --value "$DB_ADMIN_PASSWORD"
```

### 8.3 Grant App Service Access

```bash
# Enable managed identity for App Service
az webapp identity assign \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME

# Get the identity principal ID
PRINCIPAL_ID=$(az webapp identity show \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --query principalId -o tsv)

# Grant Key Vault access
az role assignment create \
  --role "Key Vault Secrets User" \
  --assignee $PRINCIPAL_ID \
  --scope "/subscriptions/$(az account show --query id -o tsv)/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.KeyVault/vaults/$KEY_VAULT_NAME"
```

### 8.4 Reference Secrets in App Settings

```bash
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings \
    JWT_SECRET="@Microsoft.KeyVault(VaultName=$KEY_VAULT_NAME;SecretName=jwt-secret)" \
    STRIPE_SECRET_KEY="@Microsoft.KeyVault(VaultName=$KEY_VAULT_NAME;SecretName=stripe-secret-key)"
```

---

## Step 9: Set Up Azure Front Door (CDN)

For global CDN and WAF protection:

### 9.1 Create Front Door Profile

```bash
FRONT_DOOR_NAME="auditai-fd-uae"

# Create Front Door
az afd profile create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONT_DOOR_NAME \
  --sku Standard_AzureFrontDoor
```

### 9.2 Configure Endpoints

```bash
# Create endpoint
az afd endpoint create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONT_DOOR_NAME \
  --endpoint-name "auditai" \
  --enabled-state Enabled

# Add origin group for API
az afd origin-group create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONT_DOOR_NAME \
  --origin-group-name "api-origin-group" \
  --probe-request-type GET \
  --probe-path "/health" \
  --probe-interval-in-seconds 30

# Add API origin
az afd origin create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONT_DOOR_NAME \
  --origin-group-name "api-origin-group" \
  --origin-name "api-origin" \
  --host-name "$WEB_APP_NAME.azurewebsites.net" \
  --origin-host-header "$WEB_APP_NAME.azurewebsites.net" \
  --http-port 80 \
  --https-port 443 \
  --priority 1
```

### 9.3 Configure Custom Domain

```bash
# Add custom domain
az afd custom-domain create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONT_DOOR_NAME \
  --custom-domain-name "api-domain" \
  --host-name "api.auditai.com" \
  --certificate-type ManagedCertificate
```

---

## Step 10: Run Database Migrations

### Option A: Using Azure CLI (Kudu Console)

```bash
# SSH into App Service
az webapp ssh --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME

# Inside SSH session
cd /home/site/wwwroot
npx prisma migrate deploy
npx prisma db seed
```

### Option B: Run Locally with Azure Database

```bash
# Set connection string
export DATABASE_URL="postgresql://$DB_ADMIN_USER:$DB_ADMIN_PASSWORD@$DB_SERVER_NAME.postgres.database.azure.com:5432/$DB_NAME?sslmode=require"

# Run migrations
npx prisma migrate deploy

# Seed database
npx prisma db seed
```

### Option C: Post-Deployment Script

Create a `deploy.sh` script in your repository:

```bash
#!/bin/bash
echo "Running post-deployment tasks..."
cd /home/site/wwwroot
npm install
npx prisma generate
npx prisma migrate deploy
echo "Deployment complete!"
```

---

## Step 11: Configure Monitoring

### 11.1 Enable Application Insights

```bash
APP_INSIGHTS_NAME="auditai-insights-uae"

# Create Application Insights
az monitor app-insights component create \
  --resource-group $RESOURCE_GROUP \
  --app $APP_INSIGHTS_NAME \
  --location $LOCATION \
  --kind web \
  --application-type Node.JS

# Get instrumentation key
INSTRUMENTATION_KEY=$(az monitor app-insights component show \
  --resource-group $RESOURCE_GROUP \
  --app $APP_INSIGHTS_NAME \
  --query instrumentationKey -o tsv)

# Add to App Service
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings \
    APPLICATIONINSIGHTS_CONNECTION_STRING="InstrumentationKey=$INSTRUMENTATION_KEY" \
    ApplicationInsightsAgent_EXTENSION_VERSION="~3"
```

### 11.2 Create Alerts

```bash
# Create CPU alert
az monitor metrics alert create \
  --resource-group $RESOURCE_GROUP \
  --name "High CPU Alert" \
  --scopes "/subscriptions/$(az account show --query id -o tsv)/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.Web/sites/$WEB_APP_NAME" \
  --condition "avg CpuPercentage > 80" \
  --window-size 5m \
  --evaluation-frequency 1m
```

### 11.3 Set Up Log Analytics

```bash
LOG_WORKSPACE="auditai-logs-uae"

# Create Log Analytics Workspace
az monitor log-analytics workspace create \
  --resource-group $RESOURCE_GROUP \
  --workspace-name $LOG_WORKSPACE \
  --location $LOCATION

# Enable diagnostic settings
az monitor diagnostic-settings create \
  --resource "/subscriptions/$(az account show --query id -o tsv)/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.Web/sites/$WEB_APP_NAME" \
  --name "auditai-diagnostics" \
  --workspace $LOG_WORKSPACE \
  --logs '[{"category": "AppServiceHTTPLogs", "enabled": true}, {"category": "AppServiceConsoleLogs", "enabled": true}]'
```

---

## Alternative: Azure Kubernetes Service (AKS)

For larger deployments or more control, use AKS:

### Create AKS Cluster

```bash
AKS_CLUSTER="auditai-aks-uae"

# Create AKS cluster
az aks create \
  --resource-group $RESOURCE_GROUP \
  --name $AKS_CLUSTER \
  --location $LOCATION \
  --node-count 3 \
  --node-vm-size Standard_B2s \
  --enable-managed-identity \
  --generate-ssh-keys

# Get credentials
az aks get-credentials \
  --resource-group $RESOURCE_GROUP \
  --name $AKS_CLUSTER
```

### Create Kubernetes Manifests

Create `k8s/deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: auditai-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: auditai-api
  template:
    metadata:
      labels:
        app: auditai-api
    spec:
      containers:
        - name: api
          image: auditairegistry.azurecr.io/auditai-api:latest
          ports:
            - containerPort: 8080
          envFrom:
            - secretRef:
                name: auditai-secrets
          resources:
            requests:
              memory: "512Mi"
              cpu: "250m"
            limits:
              memory: "1Gi"
              cpu: "500m"
          livenessProbe:
            httpGet:
              path: /health
              port: 8080
            initialDelaySeconds: 30
            periodSeconds: 10
---
apiVersion: v1
kind: Service
metadata:
  name: auditai-api
spec:
  selector:
    app: auditai-api
  ports:
    - port: 80
      targetPort: 8080
  type: LoadBalancer
```

---

## Compliance Considerations

### UAE Data Residency

When deploying to UAE North:

1. **Data Sovereignty**: All data remains in UAE data centers
2. **NESA Compliance**: Azure UAE is NESA certified
3. **Cross-border Transfers**: Configure policies to prevent data leaving UAE

### Compliance Configurations

```bash
# Enable Azure Policy for data residency
az policy assignment create \
  --name "Allowed-Locations" \
  --policy "/providers/Microsoft.Authorization/policyDefinitions/e56962a6-4747-49cd-b67b-bf8b01975c4c" \
  --params '{"listOfAllowedLocations": {"value": ["uaenorth", "uaecentral"]}}'
```

### Encryption Settings

```bash
# Enable encryption at rest for storage
az storage account update \
  --resource-group $RESOURCE_GROUP \
  --name $STORAGE_ACCOUNT \
  --encryption-services blob \
  --encryption-key-source Microsoft.Storage

# Enable TDE for PostgreSQL (enabled by default)
az postgres flexible-server parameter set \
  --resource-group $RESOURCE_GROUP \
  --server-name $DB_SERVER_NAME \
  --name ssl_enforcement \
  --value ON
```

---

## Troubleshooting

### Common Issues

#### 1. Database Connection Failed

**Error**: `ETIMEDOUT` or `Connection refused`

**Solution**:
```bash
# Check firewall rules
az postgres flexible-server firewall-rule list \
  --resource-group $RESOURCE_GROUP \
  --name $DB_SERVER_NAME

# Add Azure services rule
az postgres flexible-server firewall-rule create \
  --resource-group $RESOURCE_GROUP \
  --name $DB_SERVER_NAME \
  --rule-name AllowAzure \
  --start-ip-address 0.0.0.0 \
  --end-ip-address 0.0.0.0
```

#### 2. Redis Connection Failed

**Error**: `Redis connection to ... failed`

**Solution**:
- Ensure using `rediss://` (with SSL) not `redis://`
- Verify port is 6380 (SSL port)
- Check Redis is fully provisioned

#### 3. Build Fails - Prisma

**Error**: `Prisma Client not generated`

**Solution**:
Add to build command:
```bash
npm install && npx prisma generate && npm run build
```

#### 4. Static Web App 404 Errors

**Error**: Routes return 404 after navigation

**Solution**:
Add `staticwebapp.config.json` with navigation fallback (see Step 7.4)

### View Logs

```bash
# Stream App Service logs
az webapp log tail \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME

# View recent logs
az webapp log download \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --log-file logs.zip
```

---

## Cost Estimation

### Development/Testing (UAE North)

| Service | SKU | Monthly Cost |
|---------|-----|--------------|
| PostgreSQL Flexible | Standard_B1ms | ~$15 |
| Redis Cache | Basic C0 | ~$18 |
| App Service | B1 | ~$15 |
| Storage | Standard LRS (10GB) | ~$2 |
| Static Web App | Free | $0 |
| **Total** | | **~$50/mo** |

### Production (UAE North)

| Service | SKU | Monthly Cost |
|---------|-----|--------------|
| PostgreSQL Flexible | Standard_D2s_v3 | ~$120 |
| Redis Cache | Standard C1 | ~$90 |
| App Service | P1v3 | ~$120 |
| Storage | Standard LRS (100GB) | ~$5 |
| Static Web App | Standard | ~$9 |
| Key Vault | Standard | ~$5 |
| Application Insights | (5GB/mo) | ~$10 |
| Front Door | Standard | ~$35 |
| **Total** | | **~$394/mo** |

### Enterprise (UAE North)

| Service | SKU | Monthly Cost |
|---------|-----|--------------|
| PostgreSQL Flexible | Standard_D4s_v3 + HA | ~$600 |
| Redis Cache | Premium P1 | ~$270 |
| App Service | P2v3 x2 | ~$480 |
| Storage | Standard GRS (500GB) | ~$50 |
| Static Web App | Standard | ~$9 |
| Key Vault | Premium | ~$10 |
| Application Insights | (50GB/mo) | ~$100 |
| Front Door | Premium + WAF | ~$200 |
| AKS (optional) | 3x Standard_D2s_v3 | ~$300 |
| **Total** | | **~$2,019/mo** |

---

## Quick Reference: Azure CLI Commands

```bash
# List all resources
az resource list --resource-group $RESOURCE_GROUP --output table

# Restart App Service
az webapp restart --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME

# Scale App Service
az appservice plan update --resource-group $RESOURCE_GROUP --name $APP_SERVICE_PLAN --sku P1v3

# View App Service settings
az webapp config appsettings list --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME

# Check database status
az postgres flexible-server show --resource-group $RESOURCE_GROUP --name $DB_SERVER_NAME

# View Redis info
az redis show --resource-group $RESOURCE_GROUP --name $REDIS_NAME
```

---

## Next Steps

After successful deployment:

1. [ ] Configure custom domain with SSL
2. [ ] Set up staging slot for zero-downtime deployments
3. [ ] Enable geo-replication for PostgreSQL (disaster recovery)
4. [ ] Configure automated backups
5. [ ] Set up Azure DevOps or GitHub Actions CI/CD
6. [ ] Enable DDoS protection
7. [ ] Configure Azure Policy for governance
8. [ ] Set up cost alerts and budgets
9. [ ] Implement Azure AD authentication for admin access

---

## Support

- **Azure Documentation**: https://docs.microsoft.com/azure
- **Azure Status**: https://status.azure.com
- **Azure Support**: https://azure.microsoft.com/support
- **AuditAI Support**: support@auditai.com
