import { Router } from 'express'
import {
  listInvoices, getInvoice, createInvoiceFromOrder,
  generateInvoicePDF, recordPayment,
} from '../controllers/invoice.controller'
import { authenticate, requireActiveSubscription } from '../middleware/auth.middleware'

const router = Router()
router.use(authenticate, requireActiveSubscription)

router.get('/', listInvoices)
router.get('/:id', getInvoice)
router.get('/:id/pdf', generateInvoicePDF)
router.post('/from-order', createInvoiceFromOrder)
router.post('/:id/payment', recordPayment)

export default router
