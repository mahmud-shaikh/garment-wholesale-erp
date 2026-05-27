-- ============================================================
-- Garment ERP - PostgreSQL Initialization Script
-- Runs when Docker container starts for the first time
-- ============================================================

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- For fast text search
CREATE EXTENSION IF NOT EXISTS "unaccent"; -- For accent-insensitive search

-- Set default timezone for Indian businesses
ALTER DATABASE garment_erp SET timezone TO 'Asia/Kolkata';

-- Create additional indexes for performance
-- (Prisma creates the basic ones, these are extras)

-- Full-text search on products
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_name_trgm
  ON products USING gin(name gin_trgm_ops);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_customers_name_trgm
  ON customers USING gin(name gin_trgm_ops);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_customers_business_name_trgm
  ON customers USING gin(business_name gin_trgm_ops);

-- Financial data indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_invoices_tenant_date
  ON invoices(tenant_id, invoice_date DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_tenant_date
  ON orders(tenant_id, order_date DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ledger_tenant_customer_date
  ON ledger_entries(tenant_id, customer_id, date DESC);

-- Stock lookup
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_stocks_variant_warehouse
  ON stocks(variant_id, warehouse_id);

COMMENT ON DATABASE garment_erp IS 'Garment Wholesale ERP - Multi-tenant SaaS Database';
