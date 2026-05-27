import { Router } from 'express'
import { getDashboard, getOutstandingReport } from '../controllers/dashboard.controller'
import { authenticate, requireActiveSubscription } from '../middleware/auth.middleware'

const router = Router()
router.use(authenticate, requireActiveSubscription)

router.get('/', getDashboard)
router.get('/outstanding', getOutstandingReport)

export default router
