import { Router } from 'express'
import {
  register, login, logout, refreshToken,
  forgotPassword, resetPassword, getProfile,
} from '../controllers/auth.controller'
import { authenticate } from '../middleware/auth.middleware'
import { authRateLimiter } from '../middleware/rateLimiter'

const router = Router()

// Public
router.post('/register', authRateLimiter, register)
router.post('/login', authRateLimiter, login)
router.post('/forgot-password', authRateLimiter, forgotPassword)
router.post('/reset-password', resetPassword)
router.post('/refresh-token', refreshToken)

// Protected
router.post('/logout', authenticate, logout)
router.get('/profile', authenticate, getProfile)

export default router
