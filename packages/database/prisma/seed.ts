import { PrismaClient, SubscriptionPlan, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding database...')

  // ── Subscription Plans ──────────────────────────────────────
  const plans = [
    {
      plan: SubscriptionPlan.STARTER,
      name: 'Starter',
      description: 'Perfect for small garment businesses just getting started',
      priceMonthly: 999,
      priceYearly: 9990,
      trialDays: 14,
      maxUsers: 1,
      maxWarehouses: 1,
      maxProducts: 200,
      maxMonthlyOrders: 100,
      sortOrder: 1,
      features: [
        'gst_billing',
        'basic_inventory',
        'product_management',
        'customer_management',
        'basic_reports',
        'pdf_invoices',
      ],
    },
    {
      plan: SubscriptionPlan.GROWTH,
      name: 'Growth',
      description: 'For growing wholesale businesses with team operations',
      priceMonthly: 2499,
      priceYearly: 24990,
      trialDays: 14,
      maxUsers: 5,
      maxWarehouses: 2,
      maxProducts: 1000,
      maxMonthlyOrders: 500,
      sortOrder: 2,
      features: [
        'gst_billing',
        'basic_inventory',
        'product_management',
        'customer_management',
        'basic_reports',
        'pdf_invoices',
        'party_ledger',
        'outstanding_tracking',
        'whatsapp_catalog',
        'barcode_support',
        'multiple_users',
        'wholesale_orders',
        'sales_reports',
        'rate_cards',
        'payment_tracking',
      ],
    },
    {
      plan: SubscriptionPlan.PRO,
      name: 'Pro',
      description: 'Full-featured for established wholesale operations',
      priceMonthly: 4999,
      priceYearly: 49990,
      trialDays: 14,
      maxUsers: 20,
      maxWarehouses: 10,
      maxProducts: 10000,
      maxMonthlyOrders: 5000,
      sortOrder: 3,
      features: [
        'gst_billing',
        'basic_inventory',
        'product_management',
        'customer_management',
        'basic_reports',
        'pdf_invoices',
        'party_ledger',
        'outstanding_tracking',
        'whatsapp_catalog',
        'barcode_support',
        'multiple_users',
        'wholesale_orders',
        'sales_reports',
        'rate_cards',
        'payment_tracking',
        'multi_warehouse',
        'advanced_analytics',
        'api_access',
        'multi_branch',
        'staff_management',
        'advanced_reports',
        'role_permissions',
        'purchase_management',
        'stock_transfer',
      ],
    },
    {
      plan: SubscriptionPlan.ENTERPRISE,
      name: 'Enterprise',
      description: 'Custom solution for large-scale wholesale operations',
      priceMonthly: 0,
      priceYearly: 0,
      trialDays: 30,
      maxUsers: 999,
      maxWarehouses: 999,
      maxProducts: 999999,
      maxMonthlyOrders: 999999,
      sortOrder: 4,
      features: ['*'],
    },
  ]

  for (const plan of plans) {
    await prisma.subscriptionPlanConfig.upsert({
      where: { plan: plan.plan },
      update: plan,
      create: plan,
    })
  }
  console.log('✅ Subscription plans seeded')

  // ── Feature Flags ──────────────────────────────────────────
  const features = [
    { key: 'gst_billing', name: 'GST Billing', plans: ['STARTER', 'GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'basic_inventory', name: 'Basic Inventory', plans: ['STARTER', 'GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'product_management', name: 'Product Management', plans: ['STARTER', 'GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'customer_management', name: 'Customer Management', plans: ['STARTER', 'GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'basic_reports', name: 'Basic Reports', plans: ['STARTER', 'GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'pdf_invoices', name: 'PDF Invoice Generation', plans: ['STARTER', 'GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'party_ledger', name: 'Party Ledger', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'outstanding_tracking', name: 'Outstanding Tracking', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'whatsapp_catalog', name: 'WhatsApp Catalog Sharing', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'barcode_support', name: 'Barcode Support', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'multiple_users', name: 'Multiple Users', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'wholesale_orders', name: 'Wholesale Order Management', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'sales_reports', name: 'Sales Reports', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'rate_cards', name: 'Party-wise Rate Cards', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'payment_tracking', name: 'Payment Tracking', plans: ['GROWTH', 'PRO', 'ENTERPRISE'] },
    { key: 'multi_warehouse', name: 'Multi Warehouse', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'advanced_analytics', name: 'Advanced Analytics', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'api_access', name: 'API Access', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'multi_branch', name: 'Multi Branch Support', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'staff_management', name: 'Staff Management', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'advanced_reports', name: 'Advanced Reports', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'role_permissions', name: 'Role Permissions', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'purchase_management', name: 'Purchase Management', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'stock_transfer', name: 'Stock Transfer', plans: ['PRO', 'ENTERPRISE'] },
    { key: 'custom_integrations', name: 'Custom Integrations', plans: ['ENTERPRISE'] },
    { key: 'white_labeling', name: 'White Labeling', plans: ['ENTERPRISE'] },
    { key: 'dedicated_support', name: 'Dedicated Support', plans: ['ENTERPRISE'] },
  ]

  for (const feature of features) {
    await prisma.featureFlag.upsert({
      where: { key: feature.key },
      update: feature,
      create: feature,
    })
  }
  console.log('✅ Feature flags seeded')

  // ── Demo Tenant ──────────────────────────────────────────────
  const demoTenant = await prisma.tenant.upsert({
    where: { slug: 'demo-garments' },
    update: {},
    create: {
      name: 'Demo Garments Pvt Ltd',
      slug: 'demo-garments',
      email: 'demo@garmentserp.in',
      phone: '9876543210',
      gstin: '27AABCU9603R1ZX',
      pan: 'AABCU9603R',
      address: 'Shop No. 42, Textile Market',
      city: 'Surat',
      state: 'Gujarat',
      pincode: '395003',
      status: 'ACTIVE',
    },
  })

  // Demo subscription
  const demoPlan = await prisma.subscriptionPlanConfig.findUnique({
    where: { plan: SubscriptionPlan.PRO },
  })

  if (demoPlan) {
    await prisma.subscription.upsert({
      where: {
        id: 'demo-sub-1',
      },
      update: {},
      create: {
        id: 'demo-sub-1',
        tenantId: demoTenant.id,
        planId: demoPlan.id,
        status: 'ACTIVE',
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    })
  }

  // Demo admin user
  const hashedPassword = await bcrypt.hash('Admin@123', 12)
  await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: demoTenant.id,
        email: 'admin@demo.com',
      },
    },
    update: {},
    create: {
      tenantId: demoTenant.id,
      email: 'admin@demo.com',
      password: hashedPassword,
      firstName: 'Demo',
      lastName: 'Admin',
      role: UserRole.OWNER,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
  })

  // Default warehouse
  await prisma.warehouse.upsert({
    where: {
      tenantId_code: {
        tenantId: demoTenant.id,
        code: 'WH-MAIN',
      },
    },
    update: {},
    create: {
      tenantId: demoTenant.id,
      name: 'Main Warehouse',
      code: 'WH-MAIN',
      address: 'Shop No. 42, Textile Market',
      city: 'Surat',
      state: 'Gujarat',
      pincode: '395003',
      isDefault: true,
    },
  })

  // Demo categories
  const categories = ['Sarees', 'Dress Material', 'Kids Wear', 'Readymade', 'Kurti', 'Lehenga']
  for (const cat of categories) {
    await prisma.category.upsert({
      where: {
        tenantId_slug: {
          tenantId: demoTenant.id,
          slug: cat.toLowerCase().replace(' ', '-'),
        },
      },
      update: {},
      create: {
        tenantId: demoTenant.id,
        name: cat,
        slug: cat.toLowerCase().replace(' ', '-'),
      },
    })
  }

  console.log('✅ Demo data seeded')
  console.log('\n🎉 Seeding complete!')
  console.log('📧 Demo login: admin@demo.com')
  console.log('🔑 Demo password: Admin@123')
}

main()
  .catch(e => {
    console.error('❌ Seeding failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
