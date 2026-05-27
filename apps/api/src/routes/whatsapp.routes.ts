import { Router } from 'express'
import { authenticate, requireActiveSubscription, requireFeature } from '../middleware/auth.middleware'
import { prisma } from '../config/database'
import { sendSuccess } from '../utils/response'
import axios from 'axios'
import { config } from '../config/env'
import { z } from 'zod'
import { AppError } from '../utils/AppError'
import { WhatsAppMessageType } from '@prisma/client'

const router = Router()
router.use(authenticate, requireActiveSubscription, requireFeature('whatsapp_catalog'))

// Helper to send WhatsApp message via Meta API
async function sendWhatsAppMessage(to: string, message: string, mediaUrl?: string) {
  if (!config.WHATSAPP_ACCESS_TOKEN || !config.WHATSAPP_PHONE_NUMBER_ID) {
    throw new AppError('WhatsApp not configured', 503)
  }

  const url = `${config.WHATSAPP_API_URL}/${config.WHATSAPP_PHONE_NUMBER_ID}/messages`

  const payload = mediaUrl
    ? {
        messaging_product: 'whatsapp',
        to,
        type: 'document',
        document: { link: mediaUrl, caption: message, filename: 'invoice.pdf' },
      }
    : {
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: message },
      }

  const response = await axios.post(url, payload, {
    headers: {
      Authorization: `Bearer ${config.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
  })

  return response.data
}

// Share invoice via WhatsApp
router.post('/send-invoice', async (req, res) => {
  const schema = z.object({
    invoiceId: z.string(),
    phone: z.string().optional(), // Override if different from customer
  })

  const { invoiceId, phone } = schema.parse(req.body)

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, tenantId: req.tenantId },
    include: { customer: true },
  })

  if (!invoice) throw new AppError('Invoice not found', 404)

  const toNumber = phone || invoice.customer.whatsappNumber || invoice.customer.phone
  const formattedNumber = `91${toNumber.replace(/\D/g, '').slice(-10)}`

  const tenant = await prisma.tenant.findUnique({ where: { id: req.tenantId } })

  const message = `
🧾 *Invoice from ${tenant?.name}*

Invoice No: ${invoice.invoiceNumber}
Date: ${new Date(invoice.invoiceDate).toLocaleDateString('en-IN')}

Amount: ₹${invoice.totalAmount.toFixed(2)}
Paid: ₹${invoice.paidAmount.toFixed(2)}
Balance: ₹${invoice.balanceAmount.toFixed(2)}

${invoice.pdfUrl ? `View Invoice: ${invoice.pdfUrl}` : ''}

Thank you for your business! 🙏
  `.trim()

  let result: any = null
  let status = 'SENT'

  try {
    result = await sendWhatsAppMessage(formattedNumber, message, invoice.pdfUrl || undefined)
  } catch (err) {
    status = 'FAILED'
  }

  await prisma.whatsAppLog.create({
    data: {
      tenantId: req.tenantId!,
      customerId: invoice.customerId,
      toNumber: formattedNumber,
      messageType: WhatsAppMessageType.INVOICE,
      status: status as any,
      content: { message, invoiceId },
      mediaUrl: invoice.pdfUrl,
      externalId: result?.messages?.[0]?.id,
    },
  })

  return sendSuccess(res, { status, to: formattedNumber }, 'Invoice sent via WhatsApp')
})

// Send payment reminder
router.post('/payment-reminder', async (req, res) => {
  const schema = z.object({
    customerId: z.string(),
    invoiceIds: z.array(z.string()).optional(),
  })

  const { customerId, invoiceIds } = schema.parse(req.body)

  const customer = await prisma.customer.findFirst({
    where: { id: customerId, tenantId: req.tenantId },
    include: {
      invoices: {
        where: {
          ...(invoiceIds ? { id: { in: invoiceIds } } : {}),
          paymentStatus: { in: ['PENDING', 'PARTIAL'] },
          cancelledAt: null,
        },
      },
    },
  })

  if (!customer) throw new AppError('Customer not found', 404)

  const toNumber = `91${(customer.whatsappNumber || customer.phone).replace(/\D/g, '').slice(-10)}`
  const tenant = await prisma.tenant.findUnique({ where: { id: req.tenantId } })

  const invoiceList = customer.invoices
    .map(i => `• ${i.invoiceNumber}: ₹${i.balanceAmount.toFixed(2)}`)
    .join('\n')

  const totalOutstanding = customer.invoices
    .reduce((sum, i) => sum + i.balanceAmount.toNumber(), 0)

  const message = `
💰 *Payment Reminder from ${tenant?.name}*

Dear ${customer.name},

This is a reminder for your outstanding balance.

${invoiceList}

*Total Outstanding: ₹${totalOutstanding.toFixed(2)}*

Please arrange payment at your earliest convenience.

For queries: ${tenant?.phone || ''}

Thank you! 🙏
  `.trim()

  let status = 'SENT'
  try {
    await sendWhatsAppMessage(toNumber, message)
  } catch {
    status = 'FAILED'
  }

  await prisma.whatsAppLog.create({
    data: {
      tenantId: req.tenantId!,
      customerId,
      toNumber,
      messageType: WhatsAppMessageType.PAYMENT_REMINDER,
      status: status as any,
      content: { message, totalOutstanding },
    },
  })

  return sendSuccess(res, { status }, 'Reminder sent via WhatsApp')
})

// Share catalog
router.post('/share-catalog', async (req, res) => {
  const schema = z.object({
    customerId: z.string(),
    categoryId: z.string().optional(),
    message: z.string().optional(),
  })

  const { customerId, categoryId, message: customMessage } = schema.parse(req.body)

  const customer = await prisma.customer.findFirst({
    where: { id: customerId, tenantId: req.tenantId },
  })
  if (!customer) throw new AppError('Customer not found', 404)

  const products = await prisma.product.findMany({
    where: {
      tenantId: req.tenantId,
      status: 'ACTIVE',
      ...(categoryId && { categoryId }),
    },
    take: 20,
    include: { category: true },
  })

  const tenant = await prisma.tenant.findUnique({ where: { id: req.tenantId } })

  const productList = products
    .map(p => `• ${p.name} - ₹${p.wholesalePrice}/pc`)
    .join('\n')

  const message = customMessage || `
🛍️ *${tenant?.name} - Product Catalog*

Dear ${customer.name},

Here are our latest products:

${productList}

To place an order, please contact us.
📞 ${tenant?.phone}

*Wholesale prices. Minimum order applies.*
  `.trim()

  const toNumber = `91${(customer.whatsappNumber || customer.phone).replace(/\D/g, '').slice(-10)}`

  await sendWhatsAppMessage(toNumber, message)

  return sendSuccess(res, { sent: true }, 'Catalog shared')
})

// Message history
router.get('/logs', async (req, res) => {
  const { customerId } = req.query as Record<string, string>

  const logs = await prisma.whatsAppLog.findMany({
    where: {
      tenantId: req.tenantId,
      ...(customerId && { customerId }),
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  return sendSuccess(res, logs)
})

export default router
