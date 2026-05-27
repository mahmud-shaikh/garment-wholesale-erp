import { Router } from 'express'
import { authenticate, requireActiveSubscription } from '../middleware/auth.middleware'
import { prisma } from '../config/database'
import { sendSuccess, sendCreated } from '../utils/response'
import { z } from 'zod'
import { AppError, NotFoundError } from '../utils/AppError'
import { StockMovementType } from '@prisma/client'

const router = Router()
router.use(authenticate, requireActiveSubscription)

// Get stock overview
router.get('/stock', async (req, res) => {
  const { warehouseId, productId, lowStock } = req.query as Record<string, string>

  const stocks = await prisma.stock.findMany({
    where: {
      variant: { tenantId: req.tenantId },
      ...(warehouseId && { warehouseId }),
      ...(productId && { variant: { productId } }),
      ...(lowStock === 'true' && { quantity: { lte: 10 } }),
    },
    include: {
      warehouse: { select: { id: true, name: true } },
      variant: {
        include: {
          product: {
            select: {
              id: true, name: true, sku: true, images: true,
              lowStockAlert: true, unit: true,
            },
          },
        },
      },
    },
    orderBy: { quantity: 'asc' },
  })

  return sendSuccess(res, stocks)
})

// Set opening stock
router.post('/opening-stock', async (req, res) => {
  const schema = z.object({
    warehouseId: z.string(),
    items: z.array(z.object({
      variantId: z.string(),
      quantity: z.number().int().min(0),
    })),
  })

  const { warehouseId, items } = schema.parse(req.body)

  const warehouse = await prisma.warehouse.findFirst({
    where: { id: warehouseId, tenantId: req.tenantId },
  })
  if (!warehouse) throw new NotFoundError('Warehouse')

  const results = []

  for (const item of items) {
    const stock = await prisma.stock.upsert({
      where: { warehouseId_variantId: { warehouseId, variantId: item.variantId } },
      update: { quantity: item.quantity },
      create: {
        tenantId: req.tenantId!,
        warehouseId,
        variantId: item.variantId,
        quantity: item.quantity,
      },
    })

    await prisma.stockMovement.create({
      data: {
        tenantId: req.tenantId!,
        warehouseId,
        variantId: item.variantId,
        type: StockMovementType.OPENING_STOCK,
        quantity: item.quantity,
        balanceAfter: item.quantity,
        notes: 'Opening stock entry',
        createdBy: req.user?.id,
      },
    })

    results.push(stock)
  }

  return sendCreated(res, results, 'Opening stock set successfully')
})

// Stock adjustment
router.post('/adjust', async (req, res) => {
  const schema = z.object({
    warehouseId: z.string(),
    variantId: z.string(),
    type: z.enum(['ADD', 'SUBTRACT']),
    quantity: z.number().int().positive(),
    notes: z.string().optional(),
  })

  const body = schema.parse(req.body)

  const stock = await prisma.stock.findUnique({
    where: {
      warehouseId_variantId: {
        warehouseId: body.warehouseId,
        variantId: body.variantId,
      },
    },
  })

  const currentQty = stock?.quantity || 0
  const adjustment = body.type === 'ADD' ? body.quantity : -body.quantity
  const newQty = Math.max(0, currentQty + adjustment)

  if (body.type === 'SUBTRACT' && currentQty < body.quantity) {
    throw new AppError('Insufficient stock for adjustment', 400)
  }

  await prisma.$transaction(async (tx) => {
    await tx.stock.upsert({
      where: {
        warehouseId_variantId: {
          warehouseId: body.warehouseId,
          variantId: body.variantId,
        },
      },
      update: { quantity: newQty },
      create: {
        tenantId: req.tenantId!,
        warehouseId: body.warehouseId,
        variantId: body.variantId,
        quantity: newQty,
      },
    })

    await tx.stockMovement.create({
      data: {
        tenantId: req.tenantId!,
        warehouseId: body.warehouseId,
        variantId: body.variantId,
        type: body.type === 'ADD'
          ? StockMovementType.ADJUSTMENT_IN
          : StockMovementType.ADJUSTMENT_OUT,
        quantity: adjustment,
        balanceAfter: newQty,
        notes: body.notes,
        createdBy: req.user?.id,
      },
    })
  })

  return sendSuccess(res, { quantity: newQty }, 'Stock adjusted')
})

// Stock transfer between warehouses
router.post('/transfer', async (req, res) => {
  const schema = z.object({
    fromWarehouseId: z.string(),
    toWarehouseId: z.string(),
    variantId: z.string(),
    quantity: z.number().int().positive(),
    notes: z.string().optional(),
  })

  const body = schema.parse(req.body)

  if (body.fromWarehouseId === body.toWarehouseId) {
    throw new AppError('Source and destination warehouse cannot be same', 400)
  }

  const fromStock = await prisma.stock.findUnique({
    where: {
      warehouseId_variantId: {
        warehouseId: body.fromWarehouseId,
        variantId: body.variantId,
      },
    },
  })

  if (!fromStock || fromStock.quantity < body.quantity) {
    throw new AppError('Insufficient stock in source warehouse', 400)
  }

  await prisma.$transaction(async (tx) => {
    const newFromQty = fromStock.quantity - body.quantity

    await tx.stock.update({
      where: { id: fromStock.id },
      data: { quantity: newFromQty },
    })

    await tx.stock.upsert({
      where: {
        warehouseId_variantId: {
          warehouseId: body.toWarehouseId,
          variantId: body.variantId,
        },
      },
      update: { quantity: { increment: body.quantity } },
      create: {
        tenantId: req.tenantId!,
        warehouseId: body.toWarehouseId,
        variantId: body.variantId,
        quantity: body.quantity,
      },
    })

    const toStock = await tx.stock.findUnique({
      where: {
        warehouseId_variantId: {
          warehouseId: body.toWarehouseId,
          variantId: body.variantId,
        },
      },
    })

    await tx.stockMovement.createMany({
      data: [
        {
          tenantId: req.tenantId!,
          warehouseId: body.fromWarehouseId,
          variantId: body.variantId,
          type: StockMovementType.TRANSFER_OUT,
          quantity: -body.quantity,
          balanceAfter: newFromQty,
          notes: body.notes,
          createdBy: req.user?.id,
        },
        {
          tenantId: req.tenantId!,
          warehouseId: body.toWarehouseId,
          variantId: body.variantId,
          type: StockMovementType.TRANSFER_IN,
          quantity: body.quantity,
          balanceAfter: toStock?.quantity || body.quantity,
          notes: body.notes,
          createdBy: req.user?.id,
        },
      ],
    })
  })

  return sendSuccess(res, null, 'Stock transferred successfully')
})

// Movement history
router.get('/movements', async (req, res) => {
  const { warehouseId, variantId, type, dateFrom, dateTo } = req.query as Record<string, string>

  const movements = await prisma.stockMovement.findMany({
    where: {
      tenantId: req.tenantId,
      ...(warehouseId && { warehouseId }),
      ...(variantId && { variantId }),
      ...(type && { type: type as StockMovementType }),
      ...(dateFrom || dateTo) && {
        createdAt: {
          ...(dateFrom && { gte: new Date(dateFrom) }),
          ...(dateTo && { lte: new Date(dateTo) }),
        },
      },
    },
    include: {
      warehouse: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return sendSuccess(res, movements)
})

export default router
