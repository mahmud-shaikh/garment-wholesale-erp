# 🧥 Garment Wholesale ERP

**India's production-ready SaaS ERP for garment wholesalers, Surat textile traders, and readymade garment distributors.**

[![Next.js](https://img.shields.io/badge/Next.js-14-black)](https://nextjs.org)
[![Node.js](https://img.shields.io/badge/Node.js-20-green)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue)](https://postgresql.org)
[![Prisma](https://img.shields.io/badge/Prisma-5-lightblue)](https://prisma.io)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue)](https://docker.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://typescriptlang.org)

---

## 🎯 What Is This?

A **complete multi-tenant SaaS ERP** purpose-built for Indian garment wholesale businesses:

- Garment wholesalers (Surat, Mumbai, Jaipur, Delhi)
- Saree & dress material traders
- Kids wear distributors  
- Readymade garment exporters
- Textile market traders

**Solves real problems:** Manual stock tracking, Excel chaos, Tally limitations, WhatsApp order confusion, outstanding management.

---

## 📦 Subscription Plans

| Feature | Starter ₹999/mo | Growth ₹2499/mo | Pro ₹4999/mo | Enterprise |
|---------|:-:|:-:|:-:|:-:|
| GST Billing | ✅ | ✅ | ✅ | ✅ |
| Inventory | Basic | Advanced | Multi-WH | Custom |
| Users | 1 | 5 | 20 | Unlimited |
| Party Ledger | ❌ | ✅ | ✅ | ✅ |
| WhatsApp | ❌ | ✅ | ✅ | ✅ |
| Analytics | Basic | Sales | Advanced | Custom |
| API Access | ❌ | ❌ | ✅ | ✅ |

---

## 🏗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | Next.js 14, React 18, Tailwind CSS, TypeScript |
| **Backend** | Node.js 20, Express.js, TypeScript |
| **Database** | PostgreSQL 16, Prisma ORM |
| **Cache** | Redis 7 |
| **Auth** | JWT (Access + Refresh tokens) |
| **Payments** | Razorpay |
| **Storage** | AWS S3 / DigitalOcean Spaces |
| **WhatsApp** | Meta Business API |
| **Deployment** | Docker, Nginx |

---

## 🚀 Quick Start

```bash
# Install
npm install

# Setup database
cp .env.example .env
# Edit .env with your values

npm run db:generate
npm run db:migrate
npm run db:seed

# Start development
npm run dev
```

**Access:**
- 🌐 **Web App:** http://localhost:3000
- 🔌 **API:** http://localhost:4000
- 📧 **Demo Login:** admin@demo.com / Admin@123

---

## 📂 Project Structure

```
garment-wholesale-erp/
├── apps/
│   ├── web/                    # Next.js 14 Frontend
│   │   └── src/
│   │       ├── app/            # App Router pages
│   │       │   ├── (auth)/     # Login, Register
│   │       │   ├── dashboard/  # Main dashboard
│   │       │   ├── orders/     # Order management
│   │       │   ├── products/   # Product catalog
│   │       │   ├── inventory/  # Stock management
│   │       │   ├── customers/  # Party management
│   │       │   ├── billing/    # GST invoices
│   │       │   ├── reports/    # Analytics
│   │       │   └── admin/      # Super admin
│   │       ├── components/     # Shared React components
│   │       ├── lib/            # API client, utilities
│   │       ├── store/          # Zustand state
│   │       └── hooks/          # Custom hooks
│   │
│   └── api/                    # Express.js REST API
│       └── src/
│           ├── index.ts        # Entry point
│           ├── config/         # DB, env config
│           ├── routes/         # Route definitions
│           ├── controllers/    # Business logic
│           ├── middleware/     # Auth, rate limit
│           ├── services/       # External services
│           └── utils/          # Helpers
│
├── packages/
│   └── database/
│       └── prisma/
│           ├── schema.prisma   # Complete DB schema
│           └── seed.ts         # Demo data seeder
│
├── docker/
│   ├── Dockerfile.api
│   ├── Dockerfile.web
│   └── nginx.conf
│
├── docs/
│   ├── ARCHITECTURE.md
│   └── DEPLOYMENT.md
│
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 🧩 Core Modules

### 1. Authentication
- JWT + Refresh Token rotation
- Role-based access (Owner, Manager, Salesman, Staff)
- Multi-tenant isolation
- Subscription validation middleware

### 2. Dashboard
- Today's sales, month revenue, growth %
- Outstanding & overdue amounts
- Low stock alerts
- Recent orders feed
- Top products chart
- Monthly revenue chart (last 6 months)

### 3. Product Management (Garment-specific)
- Product categories & brands
- **Size × Color variant matrix** (core garment feature)
- Auto SKU generation (SKU + variant)
- HSN codes & GST rates
- Product images (S3)
- Wholesale price + party-wise rate cards
- Barcode support

### 4. Inventory
- Warehouse-wise stock tracking
- Opening stock entry
- Stock adjustments (add/subtract)
- Stock transfer between warehouses
- Complete movement history log
- Low stock alerts per product

### 5. Customer/Party Management
- GSTIN, address, credit terms
- **Outstanding balance tracking**
- Party-wise rate cards
- **Ledger with running balance**
- WhatsApp number for messaging
- Sales history

### 6. Fast Order Booking
- **Quick product search** (name, SKU, barcode)
- Variant selection with stock display
- Inline qty/discount editing
- GST calculation (CGST+SGST or IGST)
- Draft → Confirm → Dispatch workflow
- **Stock reservation on confirmation**
- Stock deduction on dispatch

### 7. GST Billing (Indian Compliant)
- Tax Invoice with HSN codes
- CGST + SGST (intra-state)
- IGST (inter-state)
- **PDF invoice generation** (PDFKit)
- Amount in words
- Round off
- Payment recording
- Financial year invoice numbering (INV-2425-00001)

### 8. WhatsApp Integration
- Share invoice via WhatsApp (Meta Business API)
- Payment reminders with aging
- Product catalog sharing
- Message delivery tracking

### 9. Reports
- Sales report (daily/monthly/weekly)
- GST report (GSTR-1 compatible)
- Outstanding aging report
- Inventory valuation report
- Customer-wise analysis

### 10. Subscription & Billing
- 14-day free trial on all plans
- Razorpay payment integration
- Plan upgrade/downgrade
- Feature flags per plan
- Webhook payment verification

### 11. Super Admin Panel
- All tenant management
- Subscription revenue analytics
- Suspend/activate tenants
- MRR metrics

---

## 🗄️ Database Schema Highlights

- **20+ tables** with proper relationships
- Tenant isolation on every table
- Indexed for performance (tenant_id + FK composite indexes)
- Audit timestamps (createdAt, updatedAt)
- Soft deletes (status = INACTIVE)
- JSON columns for flexible metadata
- Decimal(12,2) for accurate financial calculations

---

## 🔐 Security Features

- JWT RS256 with 15min expiry
- Refresh token rotation
- bcrypt(12) password hashing
- Rate limiting (100 req/15min, 10 auth/15min)
- Helmet.js security headers
- CORS whitelist
- Zod input validation
- Prisma parameterized queries
- Razorpay webhook HMAC verification
- Non-root Docker containers

---

## 🌐 Production Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for full guide.

**One-command Docker deploy:**
```bash
docker compose up -d
```

---

## 📱 Upcoming Features (Roadmap)

- [ ] Mobile app (React Native)
- [ ] Voice order booking
- [ ] WhatsApp Bot (automatic order taking)
- [ ] OCR invoice scanning
- [ ] Purchase order management
- [ ] Supplier portal
- [ ] AI sales forecasting
- [ ] E-commerce integration (Meesho, Flipkart)
- [ ] Tally integration
- [ ] Advanced GSTR filing

---

## 🤝 Business Context

Built specifically for:
- **Surat** — Saree, dress material, synthetic fabric traders
- **Mumbai** — Readymade garment, fashion wholesale
- **Jaipur** — Ethnic wear, block print, handicraft
- **Delhi** — Mixed garments, kids wear, school uniform
- **Tiruppur** — Knitwear, t-shirts, export garments

---

## 📞 Support

- 📧 Email: support@garmentserp.in
- 📱 WhatsApp: +91 9876543210
- 📖 Docs: https://docs.garmentserp.in
