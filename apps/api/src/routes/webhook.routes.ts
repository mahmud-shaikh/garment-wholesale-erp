import { Router, Request, Response } from 'express'
import crypto from 'crypto'
import { config } from '../config/env'
import { prisma } from '../config/database'
import { logger } from '../utils/logger'
import dayjs from 'dayjs'

const router = Router()

// Razorpay webhook
router.post('/razorpay', async (req: Request, res: Response) => {
  const signature = req.headers['x-razorpay-signature'] as string
  const body = req.body

  // Verify webhook signature
  const expectedSignature = crypto
    .createHmac('sha256', config.RAZORPAY_WEBHOOK_SECRET || '')
    .update(body)
    .digest('hex')

  if (signature !== expectedSignature) {
    logger.warn('Invalid Razorpay webhook signature')
    return res.status(400).json({ error: 'Invalid signature' })
  }

  const event = JSON.parse(body.toString())
  logger.info(`Razorpay webhook: ${event.event}`)

  switch (event.event) {
    case 'subscription.activated': {
      const sub = event.payload.subscription.entity
      await prisma.subscription.updateMany({
        where: { razorpaySubscriptionId: sub.id },
        data: {
          status: 'ACTIVE',
          currentPeriodStart: new Date(sub.current_start * 1000),
          currentPeriodEnd: new Date(sub.current_end * 1000),
        },
      })
      break
    }

    case 'subscription.cancelled': {
      const sub = event.payload.subscription.entity
      await prisma.subscription.updateMany({
        where: { razorpaySubscriptionId: sub.id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      })
      break
    }

    case 'payment.captured': {
      const payment = event.payload.payment.entity
      logger.info(`Payment captured: ${payment.id} - ₹${payment.amount / 100}`)
      break
    }

    case 'payment.failed': {
      const payment = event.payload.payment.entity
      logger.warn(`Payment failed: ${payment.id}`)
      break
    }
  }

  return res.json({ received: true })
})

export default router
