import { Router } from 'express'
import { authenticate, requireActiveSubscription, requireFeature } from '../middleware/auth.middleware'
import { prisma } from '../config/database'
import { sendSuccess, sendCreated } from '../utils/response'
import { z } from 'zod'
import { NotFoundError } from '../utils/AppError'

const router = Router()
router.use(authenticate, requireActiveSubscription)

const warehouseSchema = z.object({
  name: z.string().min(2),
  code: z.string().min(2).max(10),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional(),
  isDefault: z.boolean().default(false),
})

router.get('/', async (req, res) => {
  const warehouses = await prisma.warehouse.findMany({
    where: { tenantId: req.tenantId, isActive: true },
    include: {
      _count: { select: { stock: true } },
    },
  })
  return sendSuccess(res, warehouses)
})

router.post('/', requireFeature('multi_warehouse'), async (req, res) => {
  const body = warehouseSchema.parse(req.body)

  if (body.isDefault) {
    await prisma.warehouse.updateMany({
      where: { tenantId: req.tenantId },
      data: { isDefault: false },
    })
  }

  const warehouse = await prisma.warehouse.create({
    data: { tenantId: req.tenantId!, ...body },
  })

  return sendCreated(res, warehouse)
})

router.put('/:id', requireFeature('multi_warehouse'), async (req, res) => {
  const body = warehouseSchema.partial().parse(req.body)
  const wh = await prisma.warehouse.findFirst({
    where: { id: req.params.id, tenantId: req.tenantId },
  })
  if (!wh) throw new NotFoundError('Warehouse')

  const updated = await prisma.warehouse.update({
    where: { id: req.params.id },
    data: body,
  })
  return sendSuccess(res, updated)
})

export default router
