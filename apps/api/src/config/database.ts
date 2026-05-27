import { PrismaClient } from '@prisma/client'
import { logger } from '../utils/logger'

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined
}

// Prevent multiple instances in development (hot reload)
const prisma = global.__prisma || new PrismaClient({
  log: process.env.LOG_SQL === 'true'
    ? ['query', 'error', 'warn']
    : ['error', 'warn'],
})

if (process.env.NODE_ENV === 'development') {
  global.__prisma = prisma
  logger.debug('Prisma client initialized (development mode)')
}

export { prisma }
