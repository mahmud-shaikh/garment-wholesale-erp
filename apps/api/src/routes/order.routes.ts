import { Router } from 'express'
import {
  listOrders, getOrder, createOrder, confirmOrder,
  cancelOrder, dispatchOrder,
} from '../controllers/order.controller'
import { authenticate, requireActiveSubscription } from '../middleware/auth.middleware'

const router = Router()
router.use(authenticate, requireActiveSubscription)

router.get('/', listOrders)
router.get('/:id', getOrder)
router.post('/', createOrder)
router.patch('/:id/confirm', confirmOrder)
router.patch('/:id/cancel', cancelOrder)
router.patch('/:id/dispatch', dispatchOrder)

export default router
