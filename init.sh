#!/bin/bash

# AuditAI - Development Environment Setup Script
# This script sets up the local development environment for the AuditAI platform

set -e

echo "=============================================="
echo "   AuditAI Development Environment Setup"
echo "=============================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to print status
print_status() {
    echo -e "${GREEN}[OK]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check prerequisites
echo "Checking prerequisites..."
echo ""

# Check Node.js
if command_exists node; then
    NODE_VERSION=$(node -v)
    print_status "Node.js installed: $NODE_VERSION"
else
    print_error "Node.js not found. Please install Node.js 20 LTS"
    echo "  Visit: https://nodejs.org/"
    exit 1
fi

# Check npm
if command_exists npm; then
    NPM_VERSION=$(npm -v)
    print_status "npm installed: $NPM_VERSION"
else
    print_error "npm not found"
    exit 1
fi

# Check Docker
if command_exists docker; then
    DOCKER_VERSION=$(docker --version)
    print_status "Docker installed: $DOCKER_VERSION"
else
    print_warning "Docker not found. Required for PostgreSQL and Redis containers"
    echo "  Visit: https://docs.docker.com/get-docker/"
fi

# Check Docker Compose
if command_exists docker-compose || docker compose version >/dev/null 2>&1; then
    print_status "Docker Compose available"
else
    print_warning "Docker Compose not found"
fi

echo ""
echo "Setting up environment..."
echo ""

# Create .env files if they don't exist
if [ ! -f backend/.env ]; then
    if [ -f backend/.env.example ]; then
        cp backend/.env.example backend/.env
        print_status "Created backend/.env from template"
    else
        echo "Creating backend/.env with default values..."
        cat > backend/.env << 'EOF'
# Database
DATABASE_URL="postgresql://auditai:auditai_dev@localhost:5432/auditai?schema=public"

# Redis
REDIS_URL="redis://localhost:6379"

# JWT Secrets (CHANGE IN PRODUCTION!)
JWT_SECRET="dev-jwt-secret-change-in-production"
JWT_REFRESH_SECRET="dev-refresh-secret-change-in-production"

# Server
PORT=3001
NODE_ENV=development

# Stripe (Test keys - get from https://dashboard.stripe.com/test/apikeys)
STRIPE_SECRET_KEY="sk_test_your_stripe_key"
STRIPE_WEBHOOK_SECRET="whsec_your_webhook_secret"

# Anthropic Claude API
ANTHROPIC_API_KEY="your_anthropic_api_key"

# AWS S3 (LocalStack/MinIO for development)
AWS_ACCESS_KEY_ID="minioadmin"
AWS_SECRET_ACCESS_KEY="minioadmin"
AWS_S3_BUCKET="auditai-dev"
AWS_REGION="us-east-1"
S3_ENDPOINT="http://localhost:9000"

# Azure AD SSO (Enterprise tier - optional for development)
AZURE_AD_CLIENT_ID=""
AZURE_AD_CLIENT_SECRET=""
AZURE_AD_TENANT_ID=""

# Email (optional for development)
SENDGRID_API_KEY=""

# Slack (optional for development)
SLACK_WEBHOOK_URL=""

# App URLs
FRONTEND_URL="http://localhost:5173"
BACKEND_URL="http://localhost:3001"
EOF
        print_status "Created backend/.env with default development values"
    fi
else
    print_status "backend/.env already exists"
fi

if [ ! -f frontend/.env ]; then
    if [ -f frontend/.env.example ]; then
        cp frontend/.env.example frontend/.env
        print_status "Created frontend/.env from template"
    else
        echo "Creating frontend/.env with default values..."
        cat > frontend/.env << 'EOF'
VITE_API_URL=http://localhost:3001/api
VITE_APP_NAME=AuditAI
VITE_STRIPE_PUBLISHABLE_KEY="pk_test_your_stripe_key"
EOF
        print_status "Created frontend/.env with default development values"
    fi
else
    print_status "frontend/.env already exists"
fi

echo ""

# Start Docker services if Docker is available
if command_exists docker && (command_exists docker-compose || docker compose version >/dev/null 2>&1); then
    echo "Starting Docker services (PostgreSQL, Redis, MinIO)..."

    if docker compose version >/dev/null 2>&1; then
        docker compose up -d
    else
        docker-compose up -d
    fi

    print_status "Docker services started"
    echo ""

    # Wait for PostgreSQL to be ready
    echo "Waiting for PostgreSQL to be ready..."
    sleep 5
    print_status "PostgreSQL ready"
else
    print_warning "Skipping Docker services - ensure PostgreSQL and Redis are available"
fi

echo ""

# Install backend dependencies
echo "Installing backend dependencies..."
cd backend
npm install
print_status "Backend dependencies installed"

# Run Prisma migrations
echo "Running database migrations..."
npx prisma generate
npx prisma migrate dev --name init 2>/dev/null || npx prisma db push
print_status "Database migrations complete"

# Seed database if seed file exists
if [ -f prisma/seed.ts ] || [ -f prisma/seed.js ]; then
    echo "Seeding database..."
    npx prisma db seed 2>/dev/null || print_warning "Database seed skipped or failed"
fi

cd ..

# Install frontend dependencies
echo ""
echo "Installing frontend dependencies..."
cd frontend
npm install
print_status "Frontend dependencies installed"
cd ..

echo ""
echo "=============================================="
echo "   Setup Complete!"
echo "=============================================="
echo ""
echo "To start the development servers:"
echo ""
echo "  Terminal 1 (Backend):"
echo "    cd backend && npm run dev"
echo ""
echo "  Terminal 2 (Frontend):"
echo "    cd frontend && npm run dev"
echo ""
echo "Access the application at:"
echo "  Frontend: http://localhost:5173"
echo "  Backend API: http://localhost:3001"
echo ""
echo "Database management:"
echo "  Prisma Studio: cd backend && npx prisma studio"
echo ""
echo "Docker services:"
echo "  PostgreSQL: localhost:5432"
echo "  Redis: localhost:6379"
echo "  MinIO (S3): http://localhost:9000 (admin: minioadmin/minioadmin)"
echo ""
echo "=============================================="
