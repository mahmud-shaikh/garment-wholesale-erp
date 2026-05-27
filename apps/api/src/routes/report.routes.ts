import { Router } from 'express'
import { authenticate, requireActiveSubscription } from '../middleware/auth.middleware'
import { prisma } from '../config/database'
import { sendSuccess } from '../utils/response'
import dayjs from 'dayjs'

const router = Router()
router.use(authenticate, requireActiveSubscription)

// Sales report
router.get('/sales', async (req, res) => {
  const { from, to, groupBy = 'day' } = req.query as Record<string, string>
  const tenantId = req.tenantId!

  const dateFrom = from ? new Date(from) : dayjs().startOf('month').toDate()
  const dateTo = to ? new Date(to) : dayjs().endOf('month').toDate()

  const format = groupBy === 'month' ? 'YYYY-MM' : groupBy === 'week' ? 'IYYY-IW' : 'YYYY-MM-DD'
  const pgFormat = groupBy === 'month' ? 'YYYY-MM' : groupBy === 'week' ? 'IYYY-IW' : 'YYYY-MM-DD'

  const sales = await prisma.$queryRaw<Array<{
    period: string
    revenue: number
    orders: number
    avg_order: number
  }>>`
    SELECT
      TO_CHAR(invoice_date, ${pgFormat}) as period,
      SUM(total_amount) as revenue,
      COUNT(*) as orders,
      AVG(total_amount) as avg_order
    FROM invoices
    WHERE tenant_id = ${tenantId}
      AND invoice_date BETWEEN ${dateFrom} AND ${dateTo}
      AND cancelled_at IS NULL
    GROUP BY TO_CHAR(invoice_date, ${pgFormat})
    ORDER BY period ASC
  `

  const summary = await prisma.invoice.aggregate({
    where: {
      tenantId,
      invoiceDate: { gte: dateFrom, lte: dateTo },
      cancelledAt: null,
    },
    _sum: { totalAmount: true, taxAmount: true, discountAmount: true },
    _count: true,
    _avg: { totalAmount: true },
  })

  return sendSuccess(res, {
    summary: {
      totalRevenue: summary._sum.totalAmount?.toNumber() || 0,
      totalTax: summary._sum.taxAmount?.toNumber() || 0,
      totalDiscount: summary._sum.discountAmount?.toNumber() || 0,
      totalOrders: summary._count,
      avgOrderValue: summary._avg.totalAmount?.toNumber() || 0,
    },
    chart: sales,
  })
})

// Customer outstanding report
router.get('/outstanding', async (req, res) => {
  const tenantId = req.tenantId!

  const customers = await prisma.customer.findMany({
    where: { tenantId, outstandingBalance: { gt: 0 }, isActive: true },
    select: {
      id: true, name: true, businessName: true, phone: true, city: true,
      outstandingBalance: true, creditLimit: true, creditDays: true,
      invoices: {
        where: {
          paymentStatus: { in: ['PENDING', 'PARTIAL'] },
          cancelledAt: null,
        },
        select: {
          invoiceNumber: true, invoiceDate: true,
          dueDate: true, balanceAmount: true,
        },
      },
    },
    orderBy: { outstandingBalance: 'desc' },
  })

  const now = new Date()
  const result = customers.map(c => {
    const overdue = c.invoices
      .filter(i => i.dueDate && i.dueDate < now)
      .reduce((sum, i) => sum + i.balanceAmount.toNumber(), 0)

    const aging = {
      '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0,
    }

    c.invoices.forEach(i => {
      if (!i.dueDate) return
      const days = dayjs().diff(dayjs(i.dueDate), 'day')
      if (days <= 30) aging['0-30'] += i.balanceAmount.toNumber()
      else if (days <= 60) aging['31-60'] += i.balanceAmount.toNumber()
      else if (days <= 90) aging['61-90'] += i.balanceAmount.toNumber()
      else aging['90+'] += i.balanceAmount.toNumber()
    })

    return { ...c, overdueAmount: overdue, aging }
  })

  const totals = {
    totalOutstanding: result.reduce((s, c) => s + c.outstandingBalance.toNumber(), 0),
    totalOverdue: result.reduce((s, c) => s + c.overdueAmount, 0),
    customerCount: result.length,
  }

  return sendSuccess(res, { customers: result, totals })
})

// Inventory report
router.get('/inventory', async (req, res) => {
  const tenantId = req.tenantId!

  const stockSummary = await prisma.$queryRaw<Array<{
    category: string
    product_count: number
    total_qty: number
    total_value: number
    low_stock_count: number
  }>>`
    SELECT
      COALESCE(c.name, 'Uncategorized') as category,
      COUNT(DISTINCT p.id) as product_count,
      COALESCE(SUM(s.quantity), 0) as total_qty,
      COALESCE(SUM(s.quantity * COALESCE(pv.wholesale_price, p.wholesale_price)), 0) as total_value,
      COUNT(CASE WHEN COALESCE(s.quantity, 0) <= p.low_stock_alert THEN 1 END) as low_stock_count
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN product_variants pv ON pv.product_id = p.id
    LEFT JOIN stocks s ON s.variant_id = pv.id
    WHERE p.tenant_id = ${tenantId}
      AND p.status = 'ACTIVE'
    GROUP BY COALESCE(c.name, 'Uncategorized')
    ORDER BY total_value DESC
  `

  return sendSuccess(res, stockSummary)
})

// GST report
router.get('/gst', async (req, res) => {
  const { from, to } = req.query as Record<string, string>
  const tenantId = req.tenantId!

  const dateFrom = from ? new Date(from) : dayjs().startOf('month').toDate()
  const dateTo = to ? new Date(to) : dayjs().endOf('month').toDate()

  const gstSummary = await prisma.$queryRaw<Array<{
    hsn_code: string
    tax_rate: string
    taxable_amount: number
    cgst: number
    sgst: number
    igst: number
    total_tax: number
  }>>`
    SELECT
      ii.hsn_code,
      ii.tax_rate,
      SUM(ii.total_amount - ii.tax_amount) as taxable_amount,
      SUM(ii.tax_amount / 2) as cgst,
      SUM(ii.tax_amount / 2) as sgst,
      0 as igst,
      SUM(ii.tax_amount) as total_tax
    FROM invoice_items ii
    JOIN invoices i ON i.id = ii.invoice_id
    WHERE i.tenant_id = ${tenantId}
      AND i.invoice_date BETWEEN ${dateFrom} AND ${dateTo}
      AND i.cancelled_at IS NULL
      AND i.gst_type = 'CGST_SGST'
    GROUP BY ii.hsn_code, ii.tax_rate
    ORDER BY taxable_amount DESC
  `

  const totals = await prisma.invoice.aggregate({
    where: {
      tenantId,
      invoiceDate: { gte: dateFrom, lte: dateTo },
      cancelledAt: null,
    },
    _sum: {
      taxableAmount: true, cgstAmount: true,
      sgstAmount: true, igstAmount: true, taxAmount: true,
    },
  })

  return sendSuccess(res, {
    breakdown: gstSummary,
    totals: {
      taxable: totals._sum.taxableAmount?.toNumber() || 0,
      cgst: totals._sum.cgstAmount?.toNumber() || 0,
      sgst: totals._sum.sgstAmount?.toNumber() || 0,
      igst: totals._sum.igstAmount?.toNumber() || 0,
      totalTax: totals._sum.taxAmount?.toNumber() || 0,
    },
  })
})

export default router
