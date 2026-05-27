import { Router } from 'express'
import { authenticate, requireActiveSubscription } from '../middleware/auth.middleware'
import { prisma } from '../config/database'
import { sendSuccess, sendCreated, sendPaginated, parsePagination, buildPaginationMeta } from '../utils/response'
import { z } from 'zod'
import { NotFoundError } from '../utils/AppError'

const router = Router()
router.use(authenticate, requireActiveSubscription)

const customerSchema = z.object({
  name: z.string().min(2),
  businessName: z.string().optional(),
  phone: z.string().regex(/^[6-9]\d{9}$/),
  whatsappNumber: z.string().optional(),
  email: z.string().email().optional(),
  gstin: z.string().optional(),
  pan: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional(),
  creditLimit: z.number().default(0),
  creditDays: z.number().default(0),
  customerGroup: z.string().optional(),
  rateCardId: z.string().optional(),
  notes: z.string().optional(),
  tags: z.array(z.string()).default([]),
})

// List
router.get('/', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, string>)
  const { search, city, state, group } = req.query as Record<string, string>

  const where: Record<string, unknown> = {
    tenantId: req.tenantId,
    isActive: true,
    ...(city && { city: { contains: city, mode: 'insensitive' } }),
    ...(state && { state }),
    ...(group && { customerGroup: group }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { businessName: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
        { gstin: { contains: search, mode: 'insensitive' } },
      ],
    }),
  }

  const [customers, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
      include: {
        rateCard: { select: { id: true, name: true } },
        _count: { select: { orders: true, invoices: true } },
      },
    }),
    prisma.customer.count({ where }),
  ])

  return sendPaginated(res, customers, buildPaginationMeta(total, page, limit))
})

// Get single
router.get('/:id', async (req, res) => {
  const customer = await prisma.customer.findFirst({
    where: { id: req.params.id, tenantId: req.tenantId },
    include: {
      rateCard: true,
      invoices: {
        where: { cancelledAt: null },
        orderBy: { invoiceDate: 'desc' },
        take: 10,
        select: {
          id: true, invoiceNumber: true, invoiceDate: true,
          totalAmount: true, balanceAmount: true, paymentStatus: true,
        },
      },
      payments: {
        orderBy: { paymentDate: 'desc' },
        take: 10,
      },
    },
  })
  if (!customer) throw new NotFoundError('Customer')
  return sendSuccess(res, customer)
})

// Get ledger
router.get('/:id/ledger', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, string>)

  const customer = await prisma.customer.findFirst({
    where: { id: req.params.id, tenantId: req.tenantId },
  })
  if (!customer) throw new NotFoundError('Customer')

  const [entries, total] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: { tenantId: req.tenantId, customerId: req.params.id },
      skip,
      take: limit,
      orderBy: { date: 'desc' },
    }),
    prisma.ledgerEntry.count({
      where: { tenantId: req.tenantId, customerId: req.params.id },
    }),
  ])

  return sendPaginated(res, entries, buildPaginationMeta(total, page, limit))
})

// Create
router.post('/', async (req, res) => {
  const body = customerSchema.parse(req.body)

  const customer = await prisma.customer.create({
    data: { tenantId: req.tenantId!, ...body },
  })

  return sendCreated(res, customer)
})

// Update
router.put('/:id', async (req, res) => {
  const body = customerSchema.partial().parse(req.body)

  const customer = await prisma.customer.findFirst({
    where: { id: req.params.id, tenantId: req.tenantId },
  })
  if (!customer) throw new NotFoundError('Customer')

  const updated = await prisma.customer.update({
    where: { id: req.params.id },
    data: body,
  })

  return sendSuccess(res, updated)
})

// Delete (soft)
router.delete('/:id', async (req, res) => {
  const customer = await prisma.customer.findFirst({
    where: { id: req.params.id, tenantId: req.tenantId },
  })
  if (!customer) throw new NotFoundError('Customer')

  await prisma.customer.update({
    where: { id: req.params.id },
    data: { isActive: false },
  })

  return res.status(204).send()
})

export default router
