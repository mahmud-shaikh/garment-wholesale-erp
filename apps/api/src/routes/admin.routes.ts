import { Router } from 'express'
import { authenticate, requireSuperAdmin } from '../middleware/auth.middleware'
import { prisma } from '../config/database'
import { sendSuccess, sendPaginated, parsePagination, buildPaginationMeta } from '../utils/response'
import { z } from 'zod'

const router = Router()
router.use(authenticate, requireSuperAdmin)

// Tenant list
router.get('/tenants', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, string>)
  const { search, status } = req.query as Record<string, string>

  const where: Record<string, unknown> = {
    ...(status && { status }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ],
    }),
  }

  const [tenants, total] = await Promise.all([
    prisma.tenant.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        subscriptions: {
          where: { status: { in: ['ACTIVE', 'TRIAL'] } },
          take: 1,
          include: { plan: true },
        },
        _count: { select: { users: true, orders: true, products: true } },
      },
    }),
    prisma.tenant.count({ where }),
  ])

  return sendPaginated(res, tenants, buildPaginationMeta(total, page, limit))
})

// Revenue analytics
router.get('/analytics', async (req, res) => {
  const [totalTenants, activeTenants, trialTenants, revenue] = await Promise.all([
    prisma.tenant.count(),
    prisma.tenant.count({ where: { status: 'ACTIVE' } }),
    prisma.tenant.count({ where: { status: 'TRIAL' } }),
    prisma.subscriptionInvoice.aggregate({
      where: { status: 'paid' },
      _sum: { amount: true },
    }),
  ])

  const mrr = await prisma.$queryRaw<[{ mrr: number }]>`
    SELECT SUM(spc.price_monthly) as mrr
    FROM subscriptions s
    JOIN subscription_plan_configs spc ON spc.id = s.plan_id
    WHERE s.status = 'ACTIVE'
  `

  return sendSuccess(res, {
    tenants: { total: totalTenants, active: activeTenants, trial: trialTenants },
    revenue: {
      total: revenue._sum.amount?.toNumber() || 0,
      mrr: mrr[0]?.mrr || 0,
    },
  })
})

// Suspend tenant
router.patch('/tenants/:id/suspend', async (req, res) => {
  await prisma.tenant.update({
    where: { id: req.params.id },
    data: { status: 'SUSPENDED' },
  })
  return sendSuccess(res, null, 'Tenant suspended')
})

// Activate tenant
router.patch('/tenants/:id/activate', async (req, res) => {
  await prisma.tenant.update({
    where: { id: req.params.id },
    data: { status: 'ACTIVE' },
  })
  return sendSuccess(res, null, 'Tenant activated')
})

export default router
