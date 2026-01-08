# AuditAI

**AI-Powered Compliance Audit Platform**

AuditAI is a self-service AI compliance audit platform that automates evidence analysis, questionnaire scoring, and attestation issuance. The platform helps organizations audit their AI systems against regulatory frameworks with AI-powered analysis, certificate issuance, and a comprehensive governance toolkit.

## Features

- **Automated AI Audits**: Complete 5-step audit wizard with AI-powered scoring
- **Multiple Frameworks**: Support for EU AI Act, ISO 42001/27001, NIST AI RMF, UAE AI Policy
- **Certificate Generation**: Digital certificates with QR code verification
- **Model Inventory**: Comprehensive AI system registry and lifecycle management
- **Policy Manager**: Document management with versioning and approval workflows
- **Risk Register**: Risk tracking with action items and mitigation planning
- **Vendor Register**: Third-party vendor management and assessments

## Tech Stack

### Frontend
- React 18 with Vite and TypeScript
- Tailwind CSS with shadcn/ui components
- React Router v6
- React Query for server state
- React Hook Form with Zod validation
- Recharts for visualizations
- TipTap for rich text editing

### Backend
- Node.js 20 LTS with Express.js and TypeScript
- PostgreSQL 15 with Prisma ORM
- Redis with BullMQ for job queues
- JWT authentication with refresh tokens
- Anthropic Claude API for AI analysis
- AWS S3 / MinIO for file storage

## Prerequisites

- Node.js 20 LTS
- Docker and docker-compose
- PostgreSQL 15 (via Docker)
- Redis 7 (via Docker)

## Quick Start

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd auditai
   ```

2. **Run the setup script**
   ```bash
   ./init.sh
   ```

3. **Start the development servers**

   Terminal 1 (Backend):
   ```bash
   cd backend && npm run dev
   ```

   Terminal 2 (Frontend):
   ```bash
   cd frontend && npm run dev
   ```

4. **Access the application**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:3001
   - Prisma Studio: `cd backend && npx prisma studio`

## Project Structure

```
auditai/
├── backend/               # Express.js API server
│   ├── src/
│   │   ├── controllers/   # Request handlers
│   │   ├── middleware/    # Auth, validation, etc.
│   │   ├── routes/        # API route definitions
│   │   ├── services/      # Business logic
│   │   ├── jobs/          # Background job processors
│   │   ├── utils/         # Utility functions
│   │   └── types/         # TypeScript types
│   └── prisma/            # Database schema and migrations
├── frontend/              # React Vite application
│   ├── src/
│   │   ├── components/    # UI components
│   │   ├── pages/         # Page components
│   │   ├── hooks/         # Custom React hooks
│   │   ├── services/      # API client
│   │   ├── context/       # React context providers
│   │   └── utils/         # Utility functions
├── shared/                # Shared types and utilities
├── docker-compose.yml     # Local development services
└── init.sh               # Setup script
```

## Environment Variables

### Backend (.env)
```
DATABASE_URL=postgresql://auditai:auditai_dev@localhost:5432/auditai
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-jwt-secret
JWT_REFRESH_SECRET=your-refresh-secret
STRIPE_SECRET_KEY=sk_test_...
ANTHROPIC_API_KEY=your-claude-api-key
AWS_S3_BUCKET=auditai-dev
```

### Frontend (.env)
```
VITE_API_URL=http://localhost:3001/api
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

## Docker Services

The docker-compose.yml includes:
- **PostgreSQL 15**: Database (localhost:5432)
- **Redis 7**: Cache and job queue (localhost:6379)
- **MinIO**: S3-compatible object storage (localhost:9000)

## User Roles

| Role | Description |
|------|-------------|
| org_admin | Full access, billing, user management |
| audit_manager | Create and manage audits, view reports |
| contributor | Answer questions, upload evidence |
| risk_vendor_manager | Manage risk and vendor registers |
| viewer | Read-only access to all data |

## Subscription Tiers

| Tier | Price | Frameworks | AI Systems | Evidence Files |
|------|-------|------------|------------|----------------|
| Essential | $99/mo | 1 | 1 | 10 |
| Standard | $249/mo | 2 | 3 | 25 |
| Comprehensive | $499/mo | All | 10 | 50 |
| Enterprise | Custom | All | Unlimited | Unlimited |

## License

Proprietary - All rights reserved

## Support

For support, please contact support@auditai.com
