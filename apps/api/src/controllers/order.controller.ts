import { Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../config/database'
import { AppError, NotFoundError } from '../utils/AppError'
import { sendSuccess, sendCreated, sendPaginated, parsePagination, buildPaginationMeta } from '../utils/response'
import { GstType } from '@prisma/client'
import dayjs from 'dayjs'

// ── Schemas ──────────────────────────────────────────────────
const orderItemSchema = z.object({
  productId: z.string(),
  variantId: z.string().optional(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().positive(),
  discountPercent: z.number().min(0).max(100).default(0),
  notes: z.string().optional(),
})

const createOrderSchema = z.object({
  customerId: z.string(),
  warehouseId: z.string().optional(),
  items: z.array(orderItemSchema).min(1),
  discountPercent: z.number().min(0).max(100).default(0),
  discountAmount: z.number().min(0).default(0),
  gstType: z.nativeEnum(GstType).default(GstType.CGST_SGST),
  shippingCharge: z.number().min(0).default(0),
  expectedDelivery: z.string().optional(),
  notes: z.string().optional(),
  internalNotes: z.string().optional(),
  isDraft: z.boolean().default(false),
})

// ── Generate Order Number ─────────────────────────────────────
async function generateOrderNumber(tenantId: string): Promise<string> {
  const year = dayjs().format('YY')
  const month = dayjs().format('MM')
  const prefix = `ORD-${year}${month}`

  const lastOrder = await prisma.order.findFirst({
    where: {
      tenantId,
      orderNumber: { startsWith: prefix },
    },
    orderBy: { orderNumber: 'desc' },
  })

  if (lastOrder) {
    const lastNum = parseInt(lastOrder.orderNumber.split('-').pop() || '0')
    return `${prefix}-${String(lastNum + 1).padStart(4, '0')}`
  }

  return `${prefix}-0001`
}

// ── Calculate Order Totals ────────────────────────────────────
interface OrderCalculation {
  subtotal: number
  discountAmount: number
  taxableAmount: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  taxAmount: number
  totalAmount: number
  balanceAmount: number
  items: Array<{
    productId: string
    variantId?: string
    productName: string
    variantName?: string
    sku: string
    hsnCode?: string
    quantity: number
    unitPrice: number
    discountPercent: number
    discountAmount: number
    taxRate: number
    taxAmount: number
    totalAmount: number
    notes?: string
  }>
}

async function calculateOrder(
  items: z.infer<typeof orderItemSchema>[],
  discountPercent: number,
  discountAmount: number,
  gstType: GstType,
  shippingCharge: number,
  tenantId: string
): Promise<OrderCalculation> {
  let subtotal = 0
  const calculatedItems = []

  for (const item of items) {
    const product = await prisma.product.findFirst({
      where: { id: item.productId, tenantId },
      include: {
        taxRate: true,
        variants: { where: { id: item.variantId || '' } },
      },
    })

    if (!product) throw new AppError(`Product ${item.productId} not found`, 404)

    const variant = item.variantId
      ? await prisma.productVariant.findFirst({
          where: { id: item.variantId, productId: item.productId },
        })
      : null

    const itemDiscount = (item.unitPrice * item.quantity * (item.discountPercent / 100))
    const itemSubtotal = item.unitPrice * item.quantity - itemDiscount
    const taxRate = product.taxRate?.rate?.toNumber() || 0
    const taxAmount = itemSubtotal * (taxRate / 100)

    subtotal += itemSubtotal

    calculatedItems.push({
      productId: item.productId,
      variantId: item.variantId,
      productName: product.name,
      variantName: variant ? `${variant.color || ''} ${variant.size || ''}`.trim() : undefined,
      sku: variant?.sku || product.sku,
      hsnCode: product.hsnCode || undefined,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent,
      discountAmount: Math.round(itemDiscount * 100) / 100,
      taxRate,
      taxAmount: Math.round(taxAmount * 100) / 100,
      totalAmount: Math.round((itemSubtotal + taxAmount) * 100) / 100,
      notes: item.notes,
    })
  }

  // Order level discount
  const orderDiscount = discountAmount > 0
    ? discountAmount
    : (subtotal * discountPercent / 100)

  const taxableAmount = subtotal - orderDiscount + shippingCharge

  // Calculate GST
  let cgstAmount = 0
  let sgstAmount = 0
  let igstAmount = 0

  const totalTaxAmount = calculatedItems.reduce((sum, i) => sum + i.taxAmount, 0)

  if (gstType === GstType.CGST_SGST) {
    cgstAmount = totalTaxAmount / 2
    sgstAmount = totalTaxAmount / 2
  } else if (gstType === GstType.IGST) {
    igstAmount = totalTaxAmount
  }

  const totalAmount = taxableAmount + totalTaxAmount

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    discountAmount: Math.round(orderDiscount * 100) / 100,
    taxableAmount: Math.round(taxableAmount * 100) / 100,
    cgstAmount: Math.round(cgstAmount * 100) / 100,
    sgstAmount: Math.round(sgstAmount * 100) / 100,
    igstAmount: Math.round(igstAmount * 100) / 100,
    taxAmount: Math.round(totalTaxAmount * 100) / 100,
    totalAmount: Math.round(totalAmount * 100) / 100,
    balanceAmount: Math.round(totalAmount * 100) / 100,
    items: calculatedItems,
  }
}

// ── List Orders ───────────────────────────────────────────────
export const listOrders = async (req: Request, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, string>)
  const {
    status, customerId, paymentStatus,
    dateFrom, dateTo, search,
  } = req.query as Record<string, string>

  const where: Record<string, unknown> = {
    tenantId: req.tenantId,
    ...(status && { status }),
    ...(customerId && { customerId }),
    ...(paymentStatus && { paymentStatus }),
    ...(dateFrom || dateTo) && {
      orderDate: {
        ...(dateFrom && { gte: new Date(dateFrom) }),
        ...(dateTo && { lte: new Date(dateTo) }),
      },
    },
    ...(search && {
      OR: [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { customer: { name: { contains: search, mode: 'insensitive' } } },
      ],
    }),
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      skip,
      take: limit,
      orderBy: { orderDate: 'desc' },
      include: {
        customer: {
          select: { id: true, name: true, businessName: true, phone: true },
        },
        items: { select: { id: true, productName: true, quantity: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.order.count({ where }),
  ])

  return sendPaginated(res, orders, buildPaginationMeta(total, page, limit))
}

// ── Get Order ─────────────────────────────────────────────────
export const getOrder = async (req: Request, res: Response) => {
  const { id } = req.params

  const order = await prisma.order.findFirst({
    where: { id, tenantId: req.tenantId },
    include: {
      customer: true,
      items: {
        include: {
          product: { select: { name: true, images: true } },
          variant: { select: { size: true, color: true, colorCode: true } },
        },
      },
      invoice: { select: { id: true, invoiceNumber: true } },
      payments: {
        orderBy: { paymentDate: 'desc' },
      },
      createdBy: {
        select: { firstName: true, lastName: true },
      },
    },
  })

  if (!order) throw new NotFoundError('Order')

  return sendSuccess(res, order)
}

// ── Create Order ─────────────────────────────────────────────
export const createOrder = async (req: Request, res: Response) => {
  const body = createOrderSchema.parse(req.body)

  // Validate customer
  const customer = await prisma.customer.findFirst({
    where: { id: body.customerId, tenantId: req.tenantId },
  })
  if (!customer) throw new NotFoundError('Customer')

  // Get default warehouse if not specified
  let warehouseId = body.warehouseId
  if (!warehouseId) {
    const defaultWH = await prisma.warehouse.findFirst({
      where: { tenantId: req.tenantId, isDefault: true },
    })
    warehouseId = defaultWH?.id
  }

  // Calculate order
  const calc = await calculateOrder(
    body.items,
    body.discountPercent,
    body.discountAmount,
    body.gstType,
    body.shippingCharge,
    req.tenantId!
  )

  const orderNumber = await generateOrderNumber(req.tenantId!)

  const order = await prisma.$transaction(async (tx) => {
    const newOrder = await tx.order.create({
      data: {
        tenantId: req.tenantId!,
        customerId: body.customerId,
        warehouseId,
        orderNumber,
        status: body.isDraft ? 'DRAFT' : 'CONFIRMED',
        paymentStatus: 'PENDING',
        subtotal: calc.subtotal,
        discountAmount: calc.discountAmount,
        discountPercent: body.discountPercent,
        taxableAmount: calc.taxableAmount,
        cgstAmount: calc.cgstAmount,
        sgstAmount: calc.sgstAmount,
        igstAmount: calc.igstAmount,
        taxAmount: calc.taxAmount,
        totalAmount: calc.totalAmount,
        paidAmount: 0,
        balanceAmount: calc.balanceAmount,
        gstType: body.gstType,
        shippingCharge: body.shippingCharge,
        expectedDelivery: body.expectedDelivery ? new Date(body.expectedDelivery) : null,
        notes: body.notes,
        internalNotes: body.internalNotes,
        createdById: req.user?.id,
        items: {
          create: calc.items,
        },
      },
      include: {
        items: true,
        customer: { select: { id: true, name: true, phone: true } },
      },
    })

    // Reserve stock if confirmed
    if (!body.isDraft && warehouseId) {
      for (const item of calc.items) {
        if (item.variantId) {
          const stock = await tx.stock.findFirst({
            where: { warehouseId, variantId: item.variantId },
          })

          if (!stock || stock.quantity - stock.reservedQty < item.quantity) {
            throw new AppError(
              `Insufficient stock for ${item.productName} (${item.variantName || ''})`,
              400,
              'INSUFFICIENT_STOCK'
            )
          }

          await tx.stock.update({
            where: { id: stock.id },
            data: { reservedQty: { increment: item.quantity } },
          })
        }
      }
    }

    // Update customer outstanding
    if (!body.isDraft) {
      await tx.customer.update({
        where: { id: body.customerId },
        data: { outstandingBalance: { increment: calc.totalAmount } },
      })

      // Add ledger entry
      await tx.ledgerEntry.create({
        data: {
          tenantId: req.tenantId!,
          customerId: body.customerId,
          type: 'DEBIT',
          amount: calc.totalAmount,
          balance: customer.outstandingBalance.toNumber() + calc.totalAmount,
          description: `Order ${orderNumber}`,
          reference: newOrder.id,
          referenceType: 'ORDER',
        },
      })
    }

    return newOrder
  })

  return sendCreated(res, order, `Order ${orderNumber} created successfully`)
}

// ── Confirm Order ─────────────────────────────────────────────
export const confirmOrder = async (req: Request, res: Response) => {
  const { id } = req.params

  const order = await prisma.order.findFirst({
    where: { id, tenantId: req.tenantId, status: 'DRAFT' },
    include: { items: true, customer: true },
  })
  if (!order) throw new NotFoundError('Order')

  await prisma.order.update({
    where: { id },
    data: { status: 'CONFIRMED' },
  })

  // Update outstanding
  await prisma.customer.update({
    where: { id: order.customerId },
    data: { outstandingBalance: { increment: order.totalAmount } },
  })

  return sendSuccess(res, { id, status: 'CONFIRMED' }, 'Order confirmed')
}

// ── Cancel Order ──────────────────────────────────────────────
export const cancelOrder = async (req: Request, res: Response) => {
  const { id } = req.params
  const { reason } = req.body

  const order = await prisma.order.findFirst({
    where: { id, tenantId: req.tenantId },
  })
  if (!order) throw new NotFoundError('Order')

  if (['DELIVERED', 'CANCELLED'].includes(order.status)) {
    throw new AppError(`Cannot cancel a ${order.status.toLowerCase()} order`, 400)
  }

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id },
      data: { status: 'CANCELLED', internalNotes: reason },
    })

    // Reverse outstanding if was CONFIRMED
    if (order.status !== 'DRAFT') {
      await tx.customer.update({
        where: { id: order.customerId },
        data: { outstandingBalance: { decrement: order.balanceAmount } },
      })
    }
  })

  return sendSuccess(res, null, 'Order cancelled')
}

// ── Update Dispatch ───────────────────────────────────────────
export const dispatchOrder = async (req: Request, res: Response) => {
  const { id } = req.params
  const { trackingNumber } = req.body

  const order = await prisma.order.findFirst({
    where: { id, tenantId: req.tenantId, status: 'CONFIRMED' },
    include: { items: true },
  })
  if (!order) throw new NotFoundError('Order')

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id },
      data: {
        status: 'DISPATCHED',
        dispatchedAt: new Date(),
        trackingNumber,
      },
    })

    // Deduct actual stock
    if (order.warehouseId) {
      for (const item of order.items) {
        if (item.variantId) {
          const stock = await tx.stock.findFirst({
            where: { warehouseId: order.warehouseId, variantId: item.variantId },
          })

          if (stock) {
            const newQty = stock.quantity - item.quantity
            await tx.stock.update({
              where: { id: stock.id },
              data: {
                quantity: newQty,
                reservedQty: Math.max(0, stock.reservedQty - item.quantity),
              },
            })

            // Log movement
            await tx.stockMovement.create({
              data: {
                tenantId: req.tenantId!,
                warehouseId: order.warehouseId!,
                variantId: item.variantId,
                type: 'SALE',
                quantity: -item.quantity,
                balanceAfter: newQty,
                reference: order.id,
                referenceType: 'ORDER',
                createdBy: req.user?.id,
              },
            })
          }
        }
      }
    }
  })

  return sendSuccess(res, null, 'Order dispatched')
}
