import { Router } from 'express'
import { authenticate, requireActiveSubscription } from '../middleware/auth.middleware'
import { prisma } from '../config/database'
import { sendSuccess, sendPaginated, parsePagination, buildPaginationMeta } from '../utils/response'

const router = Router()
router.use(authenticate, requireActiveSubscription)

router.get('/', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, string>)
  const { customerId } = req.query as Record<string, string>

  const where: Record<string, unknown> = {
    tenantId: req.tenantId,
    ...(customerId && { customerId }),
  }

  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where, skip, take: limit,
      orderBy: { paymentDate: 'desc' },
      include: {
        customer: { select: { name: true, businessName: true } },
        invoice: { select: { invoiceNumber: true } },
      },
    }),
    prisma.payment.count({ where }),
  ])

  return sendPaginated(res, payments, buildPaginationMeta(total, page, limit))
})

export default router
