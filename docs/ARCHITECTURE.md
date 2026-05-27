# 🏗️ Garment Wholesale ERP — System Architecture

## Overview

Multi-tenant SaaS ERP built for Indian garment wholesalers.  
**Stack:** Next.js + Express.js + PostgreSQL + Prisma + Redis + Docker

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        INTERNET                                  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                    ┌────────▼────────┐
                    │   Cloudflare    │  DDoS protection, CDN, SSL
                    │   (DNS + WAF)   │
                    └────────┬────────┘
                             │
                    ┌────────▼────────┐
                    │   Nginx Proxy   │  Rate limiting, SSL termination
                    │   (Port 80/443) │  Load balancing, caching
                    └────┬───────┬────┘
                         │       │
               ┌─────────▼──┐ ┌──▼──────────┐
               │ Next.js    │ │ Express.js  │
               │ Frontend   │ │ REST API    │
               │ Port 3000  │ │ Port 4000   │
               └────────────┘ └──────┬──────┘
                                     │
              ┌──────────────────────┼──────────────────┐
              │                      │                   │
    ┌─────────▼──────┐  ┌───────────▼───────┐  ┌───────▼──────┐
    │  PostgreSQL 16  │  │    Redis Cache    │  │   AWS S3     │
    │  Primary DB    │  │  Sessions/Cache   │  │  File Store  │
    │  Port 5432     │  │  Port 6379        │  │              │
    └────────────────┘  └───────────────────┘  └──────────────┘
```

---

## Multi-Tenant Architecture

```
Each tenant (business) is FULLY ISOLATED:

Tenant: "Sharma Textiles" (tenant_id: abc123)
  └── Users (scoped to tenant)
  └── Products (scoped to tenant)
  └── Customers (scoped to tenant)
  └── Orders (scoped to tenant)
  └── Inventory (scoped to tenant)
  └── Feature Flags (per plan)

Tenant: "Patel Garments" (tenant_id: xyz789)
  └── Users (completely separate)
  └── Products (completely separate)
  ...

NO cross-tenant data access possible.
Every DB query includes tenantId filter.
JWT token encodes tenantId.
```

---

## Authentication Flow

```
1. User registers/logs in
   ↓
2. Server validates credentials
   ↓
3. JWT Access Token (15min) + Refresh Token (7 days) issued
   ↓
4. Access Token stored in memory (app state)
5. Refresh Token stored in httpOnly cookie
   ↓
6. Every API request includes: Authorization: Bearer <access_token>
   ↓
7. Middleware decodes JWT, attaches user + tenantId to request
   ↓
8. When access token expires:
   - Client sends refresh token
   - Server issues new pair (rotation)
   ↓
9. Logout: refresh token revoked in DB
```

---

## Subscription & Feature Access Flow

```
User makes API request
    ↓
authenticate() — validate JWT
    ↓
requireActiveSubscription() — check subscription valid
    ↓
requireFeature('whatsapp_catalog') — check plan includes feature
    ↓
Controller executes
    ↓
Return data OR 402/403 with upgrade prompt
```

---

## Database Design Principles

1. **Tenant Isolation** — Every table has `tenant_id` FK
2. **Soft Deletes** — No hard deletes (status = INACTIVE)
3. **Audit Trail** — created_at, updated_at on all tables
4. **Ledger Pattern** — Double-entry bookkeeping for payments
5. **Snapshot Pattern** — Invoice items store product data at time of creation
6. **Optimistic Concurrency** — Stock reservation → actual deduction
7. **Indexing Strategy** — Composite indexes on (tenant_id, foreign_key)

---

## Key Business Logic

### Inventory Flow
```
1. Opening Stock entry
2. Purchase → Stock IN
3. Order confirmed → Reserve stock (reservedQty++)
4. Order dispatched → Deduct stock (quantity--, reservedQty--)
5. Return → Stock IN (RETURN_IN movement)
```

### Payment/Ledger Flow
```
Invoice created → Customer DEBIT (outstanding++)
Payment received → Customer CREDIT (outstanding--)
Return → Credit Note → Customer CREDIT
```

### GST Calculation
```
Intra-state sale: CGST (50%) + SGST (50%)
Inter-state sale: IGST (100%)
Determined by seller state vs buyer state
```

---

## API Structure

```
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh-token
POST   /api/v1/auth/logout

GET    /api/v1/dashboard
GET    /api/v1/dashboard/outstanding

GET    /api/v1/products              ?search&categoryId&status&page&limit
POST   /api/v1/products
GET    /api/v1/products/:id
PUT    /api/v1/products/:id
DELETE /api/v1/products/:id
POST   /api/v1/products/:id/variants
GET    /api/v1/products/search       ?q=
GET    /api/v1/products/categories
GET    /api/v1/products/brands

GET    /api/v1/inventory/stock
POST   /api/v1/inventory/opening-stock
POST   /api/v1/inventory/adjust
POST   /api/v1/inventory/transfer
GET    /api/v1/inventory/movements

GET    /api/v1/customers             ?search&page&limit
POST   /api/v1/customers
GET    /api/v1/customers/:id
PUT    /api/v1/customers/:id
DELETE /api/v1/customers/:id
GET    /api/v1/customers/:id/ledger

GET    /api/v1/orders                ?status&customerId&dateFrom&dateTo
POST   /api/v1/orders
GET    /api/v1/orders/:id
PATCH  /api/v1/orders/:id/confirm
PATCH  /api/v1/orders/:id/cancel
PATCH  /api/v1/orders/:id/dispatch

GET    /api/v1/invoices
POST   /api/v1/invoices/from-order
GET    /api/v1/invoices/:id
GET    /api/v1/invoices/:id/pdf
POST   /api/v1/invoices/:id/payment

GET    /api/v1/payments

POST   /api/v1/whatsapp/send-invoice
POST   /api/v1/whatsapp/payment-reminder
POST   /api/v1/whatsapp/share-catalog

GET    /api/v1/reports/sales
GET    /api/v1/reports/outstanding
GET    /api/v1/reports/inventory
GET    /api/v1/reports/gst

GET    /api/v1/subscriptions/plans
GET    /api/v1/subscriptions/current
POST   /api/v1/subscriptions/create-order
POST   /api/v1/subscriptions/verify-payment

GET    /api/v1/warehouses
POST   /api/v1/warehouses

GET    /api/v1/admin/tenants         [SUPER_ADMIN only]
GET    /api/v1/admin/analytics
PATCH  /api/v1/admin/tenants/:id/suspend
PATCH  /api/v1/admin/tenants/:id/activate

POST   /api/v1/upload/product-image

POST   /api/webhooks/razorpay
```

---

## Security Checklist

- [x] JWT with short expiry + refresh rotation
- [x] bcrypt password hashing (cost 12)
- [x] Rate limiting per IP (100 req/15min)
- [x] Auth endpoint rate limiting (10 req/15min)
- [x] Helmet.js security headers
- [x] CORS whitelist
- [x] Input validation (Zod schemas)
- [x] Tenant isolation (every query filtered)
- [x] SQL injection prevention (Prisma parameterized)
- [x] Razorpay webhook signature verification
- [x] Non-root Docker containers
- [x] Environment variable validation
- [x] No sensitive data in logs
- [x] HTTPS enforced (Nginx)
- [x] HSTS enabled

---

## Scaling Strategy

### Current (Single Server)
- All services on one VM (4-8 CPU, 8-16GB RAM)
- Sufficient for: 500 concurrent tenants, 5000 req/min

### Scale-Out (When Needed)
1. **Database** → Read replicas for reports
2. **API** → Horizontal scaling (2-4 instances behind load balancer)
3. **Cache** → Redis cluster
4. **Storage** → S3 with CloudFront CDN
5. **Queues** → Bull + Redis for async tasks (PDF gen, WhatsApp, emails)

### Database Partitioning (Future)
- Partition large tables (orders, invoices, ledger) by tenant_id
- Archive old data to cold storage after 2 years
