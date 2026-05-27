import { Request, Response } from 'express'
import { z } from 'zod'
import PDFDocument from 'pdfkit'
import { prisma } from '../config/database'
import { NotFoundError } from '../utils/AppError'
import { sendSuccess, sendCreated, sendPaginated, parsePagination, buildPaginationMeta } from '../utils/response'
import dayjs from 'dayjs'

// ── Generate Invoice Number ───────────────────────────────────
async function generateInvoiceNumber(tenantId: string): Promise<string> {
  const financial_year_start = 4 // April
  const now = dayjs()
  const fyStart = now.month() >= financial_year_start - 1
    ? now.year()
    : now.year() - 1
  const fyEnd = fyStart + 1
  const prefix = `INV-${String(fyStart).slice(2)}${String(fyEnd).slice(2)}`

  const last = await prisma.invoice.findFirst({
    where: { tenantId, invoiceNumber: { startsWith: prefix } },
    orderBy: { invoiceNumber: 'desc' },
  })

  const num = last ? parseInt(last.invoiceNumber.split('-').pop() || '0') + 1 : 1
  return `${prefix}-${String(num).padStart(5, '0')}`
}

// ── Convert number to words (INR) ─────────────────────────────
function numberToWords(amount: number): string {
  // Simplified version - use 'number-to-words' package in production
  return `${amount} Only`
}

// ── List Invoices ─────────────────────────────────────────────
export const listInvoices = async (req: Request, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, string>)
  const { customerId, paymentStatus, dateFrom, dateTo, search } = req.query as Record<string, string>

  const where: Record<string, unknown> = {
    tenantId: req.tenantId,
    cancelledAt: null,
    ...(customerId && { customerId }),
    ...(paymentStatus && { paymentStatus }),
    ...(dateFrom || dateTo) && {
      invoiceDate: {
        ...(dateFrom && { gte: new Date(dateFrom) }),
        ...(dateTo && { lte: new Date(dateTo) }),
      },
    },
    ...(search && {
      OR: [
        { invoiceNumber: { contains: search, mode: 'insensitive' } },
        { buyerName: { contains: search, mode: 'insensitive' } },
      ],
    }),
  }

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: limit,
      orderBy: { invoiceDate: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.invoice.count({ where }),
  ])

  return sendPaginated(res, invoices, buildPaginationMeta(total, page, limit))
}

// ── Get Invoice ───────────────────────────────────────────────
export const getInvoice = async (req: Request, res: Response) => {
  const { id } = req.params

  const invoice = await prisma.invoice.findFirst({
    where: { id, tenantId: req.tenantId },
    include: {
      customer: true,
      items: true,
      order: { select: { id: true, orderNumber: true } },
      payments: { orderBy: { paymentDate: 'desc' } },
      createdBy: { select: { firstName: true, lastName: true } },
    },
  })

  if (!invoice) throw new NotFoundError('Invoice')

  return sendSuccess(res, invoice)
}

// ── Create Invoice from Order ─────────────────────────────────
export const createInvoiceFromOrder = async (req: Request, res: Response) => {
  const { orderId } = req.body

  const order = await prisma.order.findFirst({
    where: { id: orderId, tenantId: req.tenantId },
    include: {
      customer: true,
      items: true,
    },
  })

  if (!order) throw new NotFoundError('Order')

  // Check if invoice already exists
  const existingInvoice = await prisma.invoice.findUnique({
    where: { orderId },
  })
  if (existingInvoice) {
    return sendSuccess(res, existingInvoice, 'Invoice already exists')
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: req.tenantId },
  })

  const invoiceNumber = await generateInvoiceNumber(req.tenantId!)

  const invoice = await prisma.$transaction(async (tx) => {
    const newInvoice = await tx.invoice.create({
      data: {
        tenantId: req.tenantId!,
        customerId: order.customerId,
        orderId: order.id,
        createdById: req.user?.id,
        invoiceNumber,
        invoiceDate: new Date(),
        dueDate: order.customer.creditDays > 0
          ? dayjs().add(order.customer.creditDays, 'day').toDate()
          : null,

        // Seller snapshot
        sellerName: tenant?.name || '',
        sellerGstin: tenant?.gstin,
        sellerAddress: {
          address: tenant?.address,
          city: tenant?.city,
          state: tenant?.state,
          pincode: tenant?.pincode,
        },

        // Buyer snapshot
        buyerName: order.customer.businessName || order.customer.name,
        buyerGstin: order.customer.gstin,
        buyerAddress: {
          address: order.customer.address,
          city: order.customer.city,
          state: order.customer.state,
          pincode: order.customer.pincode,
        },

        subtotal: order.subtotal,
        discountAmount: order.discountAmount,
        taxableAmount: order.taxableAmount,
        cgstAmount: order.cgstAmount,
        sgstAmount: order.sgstAmount,
        igstAmount: order.igstAmount,
        taxAmount: order.taxAmount,
        totalAmount: order.totalAmount,
        paidAmount: order.paidAmount,
        balanceAmount: order.balanceAmount,
        gstType: order.gstType,
        paymentStatus: 'PENDING',

        items: {
          create: order.items.map(item => ({
            productName: item.productName,
            variantName: item.variantName,
            sku: item.sku,
            hsnCode: item.hsnCode,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discountPercent: item.discountPercent,
            discountAmount: item.discountAmount,
            taxRate: item.taxRate,
            cgstRate: order.gstType === 'CGST_SGST' ? Number(item.taxRate) / 2 : 0,
            sgstRate: order.gstType === 'CGST_SGST' ? Number(item.taxRate) / 2 : 0,
            igstRate: order.gstType === 'IGST' ? Number(item.taxRate) : 0,
            taxAmount: item.taxAmount,
            totalAmount: item.totalAmount,
          })),
        },
      },
      include: {
        items: true,
        customer: true,
      },
    })

    // Update order to link invoice
    await tx.order.update({
      where: { id: orderId },
      data: { status: 'CONFIRMED' },
    })

    return newInvoice
  })

  return sendCreated(res, invoice, `Invoice ${invoiceNumber} created`)
}

// ── Generate PDF ──────────────────────────────────────────────
export const generateInvoicePDF = async (req: Request, res: Response) => {
  const { id } = req.params

  const invoice = await prisma.invoice.findFirst({
    where: { id, tenantId: req.tenantId },
    include: {
      items: true,
      customer: true,
    },
  })

  if (!invoice) throw new NotFoundError('Invoice')

  const tenant = await prisma.tenant.findUnique({ where: { id: req.tenantId } })

  // Create PDF
  const doc = new PDFDocument({ margin: 40, size: 'A4' })

  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${invoice.invoiceNumber}.pdf"`
  )

  doc.pipe(res)

  // ── Header ────────────────────────────────────────────────
  doc.fontSize(20).font('Helvetica-Bold')
    .text('TAX INVOICE', { align: 'center' })
    .moveDown(0.5)

  // Business info
  doc.fontSize(14).font('Helvetica-Bold')
    .text(tenant?.name || 'Your Business', { align: 'left' })

  doc.fontSize(9).font('Helvetica')
    .text(tenant?.address || '')
    .text(`${tenant?.city || ''}, ${tenant?.state || ''} - ${tenant?.pincode || ''}`)
    .text(`GSTIN: ${tenant?.gstin || 'N/A'}`)
    .text(`Phone: ${tenant?.phone || ''}`)

  // Invoice meta (right side)
  doc.moveUp(5)
  doc.fontSize(9).font('Helvetica')
    .text(`Invoice No: ${invoice.invoiceNumber}`, { align: 'right' })
    .text(`Date: ${dayjs(invoice.invoiceDate).format('DD/MM/YYYY')}`, { align: 'right' })
    .text(`Due Date: ${invoice.dueDate ? dayjs(invoice.dueDate).format('DD/MM/YYYY') : 'N/A'}`, { align: 'right' })

  doc.moveDown(1)
  doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke()
  doc.moveDown(0.5)

  // ── Bill To ────────────────────────────────────────────────
  doc.fontSize(9).font('Helvetica-Bold').text('Bill To:')
  doc.font('Helvetica')
    .text(invoice.buyerName)
    .text(invoice.customer?.address || '')
    .text(`GSTIN: ${invoice.buyerGstin || 'N/A'}`)

  doc.moveDown(1)
  doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke()
  doc.moveDown(0.5)

  // ── Items Table ────────────────────────────────────────────
  const tableTop = doc.y
  const cols = [
    { label: '#', x: 40, width: 25 },
    { label: 'Item', x: 65, width: 175 },
    { label: 'HSN', x: 240, width: 60 },
    { label: 'Qty', x: 300, width: 40 },
    { label: 'Rate', x: 340, width: 60 },
    { label: 'Disc', x: 400, width: 40 },
    { label: 'Tax%', x: 440, width: 35 },
    { label: 'Amount', x: 475, width: 80 },
  ]

  // Table header
  doc.fontSize(8).font('Helvetica-Bold')
  cols.forEach(col => {
    doc.text(col.label, col.x, tableTop, { width: col.width, align: 'right' })
  })

  doc.moveDown(0.3)
  doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke()

  // Table rows
  doc.font('Helvetica').fontSize(8)
  invoice.items.forEach((item, idx) => {
    const y = doc.y + 4
    doc.text(String(idx + 1), cols[0].x, y, { width: cols[0].width, align: 'right' })
    doc.text(
      item.variantName ? `${item.productName}\n${item.variantName}` : item.productName,
      cols[1].x, y, { width: cols[1].width }
    )
    doc.text(item.hsnCode || '-', cols[2].x, y, { width: cols[2].width, align: 'right' })
    doc.text(String(item.quantity), cols[3].x, y, { width: cols[3].width, align: 'right' })
    doc.text(`₹${item.unitPrice.toFixed(2)}`, cols[4].x, y, { width: cols[4].width, align: 'right' })
    doc.text(`${item.discountPercent}%`, cols[5].x, y, { width: cols[5].width, align: 'right' })
    doc.text(`${item.taxRate}%`, cols[6].x, y, { width: cols[6].width, align: 'right' })
    doc.text(`₹${item.totalAmount.toFixed(2)}`, cols[7].x, y, { width: cols[7].width, align: 'right' })
    doc.moveDown(1.2)
  })

  doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke()
  doc.moveDown(0.5)

  // ── Totals ────────────────────────────────────────────────
  const totalsX = 380

  const addTotalRow = (label: string, value: string, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9)
    doc.text(label, totalsX, doc.y, { width: 100 })
    doc.text(value, 480, doc.y - 11, { width: 75, align: 'right' })
    doc.moveDown(0.4)
  }

  addTotalRow('Subtotal:', `₹${invoice.subtotal.toFixed(2)}`)
  if (invoice.discountAmount.toNumber() > 0) {
    addTotalRow('Discount:', `-₹${invoice.discountAmount.toFixed(2)}`)
  }
  if (invoice.cgstAmount.toNumber() > 0) {
    addTotalRow('CGST:', `₹${invoice.cgstAmount.toFixed(2)}`)
    addTotalRow('SGST:', `₹${invoice.sgstAmount.toFixed(2)}`)
  }
  if (invoice.igstAmount.toNumber() > 0) {
    addTotalRow('IGST:', `₹${invoice.igstAmount.toFixed(2)}`)
  }

  doc.moveTo(totalsX, doc.y).lineTo(555, doc.y).stroke()
  doc.moveDown(0.3)
  addTotalRow('TOTAL AMOUNT:', `₹${invoice.totalAmount.toFixed(2)}`, true)

  // Amount in words
  doc.moveDown(0.5)
  doc.fontSize(8).font('Helvetica-Bold')
    .text('Amount in Words: ', 40)
  doc.font('Helvetica')
    .text(`Rupees ${numberToWords(invoice.totalAmount.toNumber())}`, 40)

  // ── Footer ────────────────────────────────────────────────
  doc.moveDown(2)
  doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke()
  doc.moveDown(0.5)

  doc.fontSize(8).font('Helvetica')
    .text('Thank you for your business!', { align: 'center' })
    .text('This is a computer-generated invoice. No signature required.', { align: 'center' })

  doc.end()
}

// ── Record Payment ────────────────────────────────────────────
export const recordPayment = async (req: Request, res: Response) => {
  const { id } = req.params
  const schema = z.object({
    amount: z.number().positive(),
    mode: z.string(),
    paymentDate: z.string().optional(),
    notes: z.string().optional(),
    reference: z.string().optional(),
    upiId: z.string().optional(),
    chequeNumber: z.string().optional(),
  })

  const body = schema.parse(req.body)

  const invoice = await prisma.invoice.findFirst({
    where: { id, tenantId: req.tenantId },
    include: { customer: true },
  })
  if (!invoice) throw new NotFoundError('Invoice')

  const newPaid = invoice.paidAmount.toNumber() + body.amount
  const newBalance = invoice.totalAmount.toNumber() - newPaid
  const paymentStatus = newBalance <= 0 ? 'PAID' : 'PARTIAL'

  const year = dayjs().format('YYMMDD')
  const paymentNumber = `PAY-${year}-${Math.random().toString(36).substr(2, 5).toUpperCase()}`

  await prisma.$transaction(async (tx) => {
    // Create payment record
    await tx.payment.create({
      data: {
        tenantId: req.tenantId!,
        customerId: invoice.customerId,
        invoiceId: invoice.id,
        paymentNumber,
        amount: body.amount,
        mode: body.mode as any,
        paymentDate: body.paymentDate ? new Date(body.paymentDate) : new Date(),
        notes: body.notes,
        reference: body.reference,
        upiId: body.upiId,
        chequeNumber: body.chequeNumber,
      },
    })

    // Update invoice
    await tx.invoice.update({
      where: { id },
      data: {
        paidAmount: newPaid,
        balanceAmount: Math.max(0, newBalance),
        paymentStatus,
      },
    })

    // Update customer outstanding
    await tx.customer.update({
      where: { id: invoice.customerId },
      data: { outstandingBalance: { decrement: body.amount } },
    })

    // Ledger credit entry
    await tx.ledgerEntry.create({
      data: {
        tenantId: req.tenantId!,
        customerId: invoice.customerId,
        type: 'CREDIT',
        amount: body.amount,
        balance: invoice.customer.outstandingBalance.toNumber() - body.amount,
        description: `Payment received - ${paymentNumber}`,
        reference: id,
        referenceType: 'PAYMENT',
      },
    })
  })

  return sendSuccess(res, { paymentStatus, balanceAmount: Math.max(0, newBalance) }, 'Payment recorded')
}
