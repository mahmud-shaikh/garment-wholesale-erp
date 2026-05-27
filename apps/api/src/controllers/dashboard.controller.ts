import { Request, Response } from 'express'
import { prisma } from '../config/database'
import { sendSuccess } from '../utils/response'
import dayjs from 'dayjs'

export const getDashboard = async (req: Request, res: Response) => {
  const tenantId = req.tenantId!
  const today = dayjs().startOf('day').toDate()
  const tomorrow = dayjs().endOf('day').toDate()
  const monthStart = dayjs().startOf('month').toDate()
  const monthEnd = dayjs().endOf('month').toDate()
  const lastMonthStart = dayjs().subtract(1, 'month').startOf('month').toDate()
  const lastMonthEnd = dayjs().subtract(1, 'month').endOf('month').toDate()

  const [
    todaySales,
    monthSales,
    lastMonthSales,
    pendingOrders,
    totalOutstanding,
    overdueInvoices,
    lowStockVariants,
    recentOrders,
    topProducts,
    monthlySalesChart,
  ] = await Promise.all([
    // Today's sales
    prisma.invoice.aggregate({
      where: {
        tenantId,
        invoiceDate: { gte: today, lte: tomorrow },
        cancelledAt: null,
      },
      _sum: { totalAmount: true },
      _count: true,
    }),

    // This month's sales
    prisma.invoice.aggregate({
      where: {
        tenantId,
        invoiceDate: { gte: monthStart, lte: monthEnd },
        cancelledAt: null,
      },
      _sum: { totalAmount: true },
      _count: true,
    }),

    // Last month's sales
    prisma.invoice.aggregate({
      where: {
        tenantId,
        invoiceDate: { gte: lastMonthStart, lte: lastMonthEnd },
        cancelledAt: null,
      },
      _sum: { totalAmount: true },
    }),

    // Pending orders count
    prisma.order.count({
      where: {
        tenantId,
        status: { in: ['CONFIRMED', 'PROCESSING'] },
      },
    }),

    // Total outstanding
    prisma.customer.aggregate({
      where: { tenantId, isActive: true },
      _sum: { outstandingBalance: true },
    }),

    // Overdue invoices
    prisma.invoice.aggregate({
      where: {
        tenantId,
        paymentStatus: { in: ['PENDING', 'PARTIAL'] },
        dueDate: { lt: new Date() },
        cancelledAt: null,
      },
      _sum: { balanceAmount: true },
      _count: true,
    }),

    // Low stock variants
    prisma.$queryRaw<Array<{
      variant_id: string
      product_name: string
      sku: string
      size: string | null
      color: string | null
      total_qty: number
    }>>`
      SELECT
        pv.id as variant_id,
        p.name as product_name,
        pv.sku,
        pv.size,
        pv.color,
        COALESCE(SUM(s.quantity), 0) as total_qty
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      LEFT JOIN stocks s ON s.variant_id = pv.id
      WHERE p.tenant_id = ${tenantId}
        AND p.status = 'ACTIVE'
        AND pv.is_active = true
      GROUP BY pv.id, p.name, pv.sku, pv.size, pv.color, p.low_stock_alert
      HAVING COALESCE(SUM(s.quantity), 0) <= p.low_stock_alert
        AND COALESCE(SUM(s.quantity), 0) > 0
      ORDER BY total_qty ASC
      LIMIT 10
    `,

    // Recent orders
    prisma.order.findMany({
      where: { tenantId },
      orderBy: { orderDate: 'desc' },
      take: 8,
      include: {
        customer: { select: { name: true, businessName: true } },
      },
    }),

    // Top products (by quantity sold this month)
    prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        order: {
          tenantId,
          orderDate: { gte: monthStart },
          status: { notIn: ['DRAFT', 'CANCELLED'] },
        },
      },
      _sum: { quantity: true, totalAmount: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 5,
    }),

    // Monthly sales chart (last 6 months)
    prisma.$queryRaw<Array<{ month: string; revenue: number; orders: number }>>`
      SELECT
        TO_CHAR(invoice_date, 'YYYY-MM') as month,
        SUM(total_amount) as revenue,
        COUNT(*) as orders
      FROM invoices
      WHERE tenant_id = ${tenantId}
        AND invoice_date >= ${dayjs().subtract(6, 'month').startOf('month').toDate()}
        AND cancelled_at IS NULL
      GROUP BY TO_CHAR(invoice_date, 'YYYY-MM')
      ORDER BY month ASC
    `,
  ])

  // Get product names for top products
  const topProductIds = topProducts.map(p => p.productId)
  const productDetails = await prisma.product.findMany({
    where: { id: { in: topProductIds } },
    select: { id: true, name: true, sku: true, images: true },
  })
  const productMap = Object.fromEntries(productDetails.map(p => [p.id, p]))

  const topProductsEnriched = topProducts.map(p => ({
    ...p,
    product: productMap[p.productId],
  }))

  // Calculate growth
  const thisMonthRevenue = monthSales._sum.totalAmount?.toNumber() || 0
  const lastMonthRevenue = lastMonthSales._sum.totalAmount?.toNumber() || 0
  const revenueGrowth = lastMonthRevenue > 0
    ? ((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100
    : 0

  return sendSuccess(res, {
    summary: {
      todaySales: {
        amount: todaySales._sum.totalAmount?.toNumber() || 0,
        count: todaySales._count,
      },
      monthSales: {
        amount: thisMonthRevenue,
        count: monthSales._count,
        growth: Math.round(revenueGrowth * 10) / 10,
      },
      pendingOrders,
      outstanding: {
        total: totalOutstanding._sum.outstandingBalance?.toNumber() || 0,
        overdue: overdueInvoices._sum.balanceAmount?.toNumber() || 0,
        overdueCount: overdueInvoices._count,
      },
    },
    lowStockAlerts: lowStockVariants,
    recentOrders,
    topProducts: topProductsEnriched,
    salesChart: monthlySalesChart,
  })
}

export const getOutstandingReport = async (req: Request, res: Response) => {
  const tenantId = req.tenantId!

  const customers = await prisma.customer.findMany({
    where: {
      tenantId,
      outstandingBalance: { gt: 0 },
    },
    include: {
      invoices: {
        where: {
          paymentStatus: { in: ['PENDING', 'PARTIAL'] },
          cancelledAt: null,
        },
        select: {
          invoiceNumber: true,
          invoiceDate: true,
          dueDate: true,
          totalAmount: true,
          balanceAmount: true,
          paymentStatus: true,
        },
        orderBy: { dueDate: 'asc' },
      },
    },
    orderBy: { outstandingBalance: 'desc' },
  })

  const now = new Date()
  const enriched = customers.map(c => ({
    ...c,
    overdueAmount: c.invoices
      .filter(i => i.dueDate && i.dueDate < now)
      .reduce((sum, i) => sum + i.balanceAmount.toNumber(), 0),
    invoiceCount: c.invoices.length,
  }))

  return sendSuccess(res, enriched)
}
