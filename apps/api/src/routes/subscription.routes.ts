import { Router } from 'express'
import { authenticate } from '../middleware/auth.middleware'
import { prisma } from '../config/database'
import { sendSuccess, sendCreated } from '../utils/response'
import Razorpay from 'razorpay'
import { config } from '../config/env'
import { z } from 'zod'
import crypto from 'crypto'
import { AppError } from '../utils/AppError'
import dayjs from 'dayjs'

const router = Router()

// Lazy Razorpay instance — only created when keys are present
function getRazorpay(): Razorpay {
  if (!config.RAZORPAY_KEY_ID || !config.RAZORPAY_KEY_SECRET) {
    throw new AppError('Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to your .env file.', 503)
  }
  return new Razorpay({
    key_id: config.RAZORPAY_KEY_ID,
    key_secret: config.RAZORPAY_KEY_SECRET,
  })
}

// Get all plans
router.get('/plans', async (req, res) => {
  const plans = await prisma.subscriptionPlanConfig.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  })
  return sendSuccess(res, plans)
})

// Get current subscription
router.get('/current', authenticate, async (req, res) => {
  const subscription = await prisma.subscription.findFirst({
    where: {
      tenantId: req.tenantId,
      status: { in: ['ACTIVE', 'TRIAL'] },
    },
    include: { plan: true },
  })
  return sendSuccess(res, subscription)
})

// Create Razorpay order for subscription
router.post('/create-order', authenticate, async (req, res) => {
  const schema = z.object({
    planId: z.string(),
    billingCycle: z.enum(['monthly', 'yearly']).default('monthly'),
  })

  const { planId, billingCycle } = schema.parse(req.body)

  const plan = await prisma.subscriptionPlanConfig.findUnique({
    where: { id: planId },
  })
  if (!plan) throw new AppError('Plan not found', 404)

  const amount = billingCycle === 'yearly'
    ? plan.priceYearly.toNumber()
    : plan.priceMonthly.toNumber()

  const tenant = await prisma.tenant.findUnique({ where: { id: req.tenantId } })

  const order = await getRazorpay().orders.create({
    amount: amount * 100, // in paise
    currency: 'INR',
    receipt: `sub_${req.tenantId}_${Date.now()}`,
    notes: {
      tenantId: req.tenantId || '',
      planId,
      billingCycle,
      tenantEmail: tenant?.email || '',
    },
  })

  return sendCreated(res, {
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: config.RAZORPAY_KEY_ID,
  })
})

// Verify payment & activate subscription
router.post('/verify-payment', authenticate, async (req, res) => {
  const schema = z.object({
    razorpay_order_id: z.string(),
    razorpay_payment_id: z.string(),
    razorpay_signature: z.string(),
    planId: z.string(),
    billingCycle: z.enum(['monthly', 'yearly']),
  })

  const body = schema.parse(req.body)

  // Verify signature
  const hmac = crypto.createHmac('sha256', config.RAZORPAY_KEY_SECRET || '')
  hmac.update(`${body.razorpay_order_id}|${body.razorpay_payment_id}`)
  const generatedSignature = hmac.digest('hex')

  if (generatedSignature !== body.razorpay_signature) {
    throw new AppError('Payment verification failed', 400, 'INVALID_SIGNATURE')
  }

  const plan = await prisma.subscriptionPlanConfig.findUnique({
    where: { id: body.planId },
  })
  if (!plan) throw new AppError('Plan not found', 404)

  const periodStart = new Date()
  const periodEnd = body.billingCycle === 'yearly'
    ? dayjs().add(1, 'year').toDate()
    : dayjs().add(1, 'month').toDate()

  const amount = body.billingCycle === 'yearly'
    ? plan.priceYearly.toNumber()
    : plan.priceMonthly.toNumber()

  await prisma.$transaction(async (tx) => {
    // Cancel old subscription
    await tx.subscription.updateMany({
      where: { tenantId: req.tenantId, status: { in: ['ACTIVE', 'TRIAL'] } },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    })

    // Create new subscription
    const sub = await tx.subscription.create({
      data: {
        tenantId: req.tenantId!,
        planId: body.planId,
        status: 'ACTIVE',
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        razorpayPaymentId: body.razorpay_payment_id,
      } as any,
    })

    // Record invoice
    await tx.subscriptionInvoice.create({
      data: {
        subscriptionId: sub.id,
        amount,
        currency: 'INR',
        status: 'paid',
        razorpayPaymentId: body.razorpay_payment_id,
        razorpayOrderId: body.razorpay_order_id,
        paidAt: new Date(),
      },
    })

    // Update tenant status
    await tx.tenant.update({
      where: { id: req.tenantId },
      data: { status: 'ACTIVE' },
    })
  })

  return sendSuccess(res, {
    plan: plan.plan,
    status: 'ACTIVE',
    expiresAt: periodEnd,
  }, 'Subscription activated successfully!')
})

export default router
