import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../config/env'
import { prisma } from '../config/database'
import { AppError } from '../utils/AppError'
import { UserRole } from '@prisma/client'

export interface AuthUser {
  id: string
  tenantId: string
  email: string
  role: UserRole
  firstName: string
  lastName: string
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
      tenantId?: string
    }
  }
}

// ── Authenticate JWT ─────────────────────────────────────────
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization

  if (!authHeader?.startsWith('Bearer ')) {
    throw new AppError('No token provided', 401)
  }

  const token = authHeader.split(' ')[1]

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET) as AuthUser & { iat: number; exp: number }

    // Attach to request
    req.user = {
      id: decoded.id,
      tenantId: decoded.tenantId,
      email: decoded.email,
      role: decoded.role,
      firstName: decoded.firstName,
      lastName: decoded.lastName,
    }
    req.tenantId = decoded.tenantId

    next()
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError('Token expired', 401, 'TOKEN_EXPIRED')
    }
    throw new AppError('Invalid token', 401)
  }
}

// ── Authorize Roles ──────────────────────────────────────────
export const authorize = (...roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new AppError('Unauthorized', 401)
    }

    if (!roles.includes(req.user.role)) {
      throw new AppError('Access denied. Insufficient permissions.', 403)
    }

    next()
  }
}

// ── Check Feature Access ─────────────────────────────────────
export const requireFeature = (featureKey: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.tenantId) {
      throw new AppError('Unauthorized', 401)
    }

    const hasFeature = await checkTenantFeature(req.tenantId, featureKey)

    if (!hasFeature) {
      throw new AppError(
        `This feature requires a higher plan. Please upgrade.`,
        403,
        'FEATURE_RESTRICTED'
      )
    }

    next()
  }
}

// ── Tenant Subscription Check ────────────────────────────────
export const requireActiveSubscription = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.tenantId) {
    throw new AppError('Unauthorized', 401)
  }

  const subscription = await prisma.subscription.findFirst({
    where: {
      tenantId: req.tenantId,
      status: { in: ['ACTIVE', 'TRIAL'] },
    },
  })

  if (!subscription) {
    throw new AppError(
      'No active subscription found. Please subscribe to continue.',
      402,
      'SUBSCRIPTION_REQUIRED'
    )
  }

  // Check trial expiry
  if (subscription.status === 'TRIAL' && subscription.trialEnd) {
    if (new Date() > subscription.trialEnd) {
      throw new AppError(
        'Trial period expired. Please subscribe to continue.',
        402,
        'TRIAL_EXPIRED'
      )
    }
  }

  next()
}

// ── Super Admin ──────────────────────────────────────────────
export const requireSuperAdmin = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.user || req.user.role !== UserRole.SUPER_ADMIN) {
    throw new AppError('Super admin access required', 403)
  }
  next()
}

// ── Helper ───────────────────────────────────────────────────
export async function checkTenantFeature(
  tenantId: string,
  featureKey: string
): Promise<boolean> {
  // Check tenant override first
  const override = await prisma.tenantFeatureFlag.findUnique({
    where: { tenantId_flagKey: { tenantId, flagKey: featureKey } },
  })

  if (override) {
    return override.enabled
  }

  // Check subscription plan
  const subscription = await prisma.subscription.findFirst({
    where: {
      tenantId,
      status: { in: ['ACTIVE', 'TRIAL'] },
    },
    include: { plan: true },
  })

  if (!subscription) return false

  const features = subscription.plan.features as string[]
  return features.includes('*') || features.includes(featureKey)
}
