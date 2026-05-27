import 'express-async-errors'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import morgan from 'morgan'

import { config } from './config/env'
import { logger } from './utils/logger'
import { errorHandler } from './middleware/errorHandler'
import { notFound } from './middleware/notFound'
import { rateLimiter } from './middleware/rateLimiter'
import { prisma } from './config/database'

// Routes
import authRoutes from './routes/auth.routes'
import dashboardRoutes from './routes/dashboard.routes'
import productRoutes from './routes/product.routes'
import inventoryRoutes from './routes/inventory.routes'
import customerRoutes from './routes/customer.routes'
import orderRoutes from './routes/order.routes'
import invoiceRoutes from './routes/invoice.routes'
import paymentRoutes from './routes/payment.routes'
import subscriptionRoutes from './routes/subscription.routes'
import whatsappRoutes from './routes/whatsapp.routes'
import adminRoutes from './routes/admin.routes'
import reportRoutes from './routes/report.routes'
import warehouseRoutes from './routes/warehouse.routes'
import uploadRoutes from './routes/upload.routes'
import webhookRoutes from './routes/webhook.routes'

const app = express()

// ── Security ────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
    },
  },
}))

// ── CORS ────────────────────────────────────────────────────
app.use(cors({
  origin: config.CORS_ORIGINS.split(','),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-ID'],
}))

// ── Compression & Parsing ────────────────────────────────────
app.use(compression())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

// ── Logging ─────────────────────────────────────────────────
app.use(morgan('combined', {
  stream: { write: (msg) => logger.http(msg.trim()) },
  skip: (req) => req.url === '/health',
}))

// ── Rate Limiting ────────────────────────────────────────────
app.use('/api/', rateLimiter)

// ── Health Check ─────────────────────────────────────────────
app.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: config.NODE_ENV,
    })
  } catch {
    res.status(503).json({ status: 'unhealthy', database: 'disconnected' })
  }
})

// ── Webhook (raw body needed for signature verification) ──────
app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRoutes)

// ── API Routes ───────────────────────────────────────────────
const API_PREFIX = '/api/v1'

app.use(`${API_PREFIX}/auth`, authRoutes)
app.use(`${API_PREFIX}/dashboard`, dashboardRoutes)
app.use(`${API_PREFIX}/products`, productRoutes)
app.use(`${API_PREFIX}/inventory`, inventoryRoutes)
app.use(`${API_PREFIX}/customers`, customerRoutes)
app.use(`${API_PREFIX}/orders`, orderRoutes)
app.use(`${API_PREFIX}/invoices`, invoiceRoutes)
app.use(`${API_PREFIX}/payments`, paymentRoutes)
app.use(`${API_PREFIX}/subscriptions`, subscriptionRoutes)
app.use(`${API_PREFIX}/whatsapp`, whatsappRoutes)
app.use(`${API_PREFIX}/admin`, adminRoutes)
app.use(`${API_PREFIX}/reports`, reportRoutes)
app.use(`${API_PREFIX}/warehouses`, warehouseRoutes)
app.use(`${API_PREFIX}/upload`, uploadRoutes)

// ── Error Handling ───────────────────────────────────────────
app.use(notFound)
app.use(errorHandler)

// ── Start Server ─────────────────────────────────────────────
const PORT = config.PORT || 4000

const server = app.listen(PORT, () => {
  logger.info(`🚀 Garment ERP API running on port ${PORT}`)
  logger.info(`📦 Environment: ${config.NODE_ENV}`)
  logger.info(`🔗 Health: http://localhost:${PORT}/health`)
})

// ── Graceful Shutdown ────────────────────────────────────────
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received — shutting down gracefully')
  server.close(async () => {
    await prisma.$disconnect()
    logger.info('Server closed')
    process.exit(0)
  })
})

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason)
})

export default app
