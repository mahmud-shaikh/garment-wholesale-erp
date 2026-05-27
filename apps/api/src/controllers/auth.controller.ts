import { Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { v4 as uuidv4 } from 'uuid'
import slugify from 'slugify'
import { z } from 'zod'
import { prisma } from '../config/database'
import { config } from '../config/env'
import { AppError, ConflictError, NotFoundError } from '../utils/AppError'
import { sendSuccess, sendCreated } from '../utils/response'
import { AuthUser } from '../middleware/auth.middleware'
import { SubscriptionPlan, UserRole } from '@prisma/client'
import dayjs from 'dayjs'

// ── Schemas ──────────────────────────────────────────────────
const registerSchema = z.object({
  businessName: z.string().min(2).max(100),
  firstName: z.string().min(1).max(50),
  lastName: z.string().min(1).max(50),
  email: z.string().email(),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Invalid Indian mobile number'),
  password: z.string().min(8).regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
    'Password must contain uppercase, lowercase, and number'
  ),
  gstin: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  plan: z.nativeEnum(SubscriptionPlan).optional().default(SubscriptionPlan.STARTER),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  tenantSlug: z.string().optional(),
})

const forgotPasswordSchema = z.object({
  email: z.string().email(),
})

const resetPasswordSchema = z.object({
  token: z.string(),
  password: z.string().min(8).regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
    'Password must contain uppercase, lowercase, and number'
  ),
})

// ── Token Generators ─────────────────────────────────────────
function generateAccessToken(user: AuthUser): string {
  return jwt.sign(
    {
      id: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
    },
    config.JWT_SECRET,
    { expiresIn: config.JWT_EXPIRES_IN as any }
  )
}

function generateRefreshToken(userId: string): string {
  return jwt.sign({ userId }, config.JWT_REFRESH_SECRET, {
    expiresIn: config.JWT_REFRESH_EXPIRES_IN as any,
  })
}

// ── Register ─────────────────────────────────────────────────
export const register = async (req: Request, res: Response) => {
  const body = registerSchema.parse(req.body)

  // Check email uniqueness globally
  const existingEmail = await prisma.user.findFirst({
    where: { email: body.email },
  })
  if (existingEmail) {
    throw new ConflictError('An account with this email already exists')
  }

  // Generate unique tenant slug
  let slug = slugify(body.businessName, { lower: true, strict: true })
  const slugExists = await prisma.tenant.findUnique({ where: { slug } })
  if (slugExists) {
    slug = `${slug}-${uuidv4().slice(0, 6)}`
  }

  // Get plan config
  const planConfig = await prisma.subscriptionPlanConfig.findUnique({
    where: { plan: body.plan },
  })
  if (!planConfig) throw new AppError('Invalid plan selected', 400)

  const hashedPassword = await bcrypt.hash(body.password, 12)
  const trialStart = new Date()
  const trialEnd = dayjs().add(planConfig.trialDays, 'day').toDate()

  // Create tenant + user + subscription atomically
  const result = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: body.businessName,
        slug,
        email: body.email,
        phone: body.phone,
        gstin: body.gstin,
        city: body.city,
        state: body.state,
        status: 'TRIAL',
        trialEndsAt: trialEnd,
      },
    })

    const user = await tx.user.create({
      data: {
        tenantId: tenant.id,
        email: body.email,
        phone: body.phone,
        password: hashedPassword,
        firstName: body.firstName,
        lastName: body.lastName,
        role: UserRole.OWNER,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(), // Skip verification in demo
      },
    })

    const subscription = await tx.subscription.create({
      data: {
        tenantId: tenant.id,
        planId: planConfig.id,
        status: 'TRIAL',
        currentPeriodStart: trialStart,
        currentPeriodEnd: trialEnd,
        trialStart,
        trialEnd,
      },
    })

    // Create default warehouse
    await tx.warehouse.create({
      data: {
        tenantId: tenant.id,
        name: 'Main Warehouse',
        code: 'WH-MAIN',
        city: body.city,
        state: body.state,
        isDefault: true,
      },
    })

    return { tenant, user, subscription }
  })

  const { tenant, user } = result

  const authUser: AuthUser = {
    id: user.id,
    tenantId: tenant.id,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
  }

  const accessToken = generateAccessToken(authUser)
  const refreshToken = generateRefreshToken(user.id)

  // Store refresh token
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: refreshToken,
      expiresAt: dayjs().add(7, 'day').toDate(),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    },
  })

  return sendCreated(res, {
    accessToken,
    refreshToken,
    user: authUser,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
    },
    subscription: {
      plan: body.plan,
      trialEndsAt: trialEnd,
    },
  }, 'Account created successfully! Welcome to Garment ERP.')
}

// ── Login ────────────────────────────────────────────────────
export const login = async (req: Request, res: Response) => {
  const body = loginSchema.parse(req.body)

  const user = await prisma.user.findFirst({
    where: {
      email: body.email,
      status: 'ACTIVE',
    },
    include: {
      tenant: {
        include: {
          subscriptions: {
            where: { status: { in: ['ACTIVE', 'TRIAL'] } },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { plan: true },
          },
        },
      },
    },
  })

  if (!user) {
    throw new AppError('Invalid email or password', 401)
  }

  const isPasswordValid = await bcrypt.compare(body.password, user.password)
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401)
  }

  if (user.tenant.status === 'SUSPENDED') {
    throw new AppError('Your account has been suspended. Contact support.', 403)
  }

  const authUser: AuthUser = {
    id: user.id,
    tenantId: user.tenantId,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
  }

  const accessToken = generateAccessToken(authUser)
  const refreshToken = generateRefreshToken(user.id)

  // Store refresh token & update last login
  await Promise.all([
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: refreshToken,
        expiresAt: dayjs().add(7, 'day').toDate(),
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: req.ip,
      },
    }),
  ])

  const subscription = user.tenant.subscriptions[0]

  return sendSuccess(res, {
    accessToken,
    refreshToken,
    user: authUser,
    tenant: {
      id: user.tenant.id,
      name: user.tenant.name,
      slug: user.tenant.slug,
      logo: user.tenant.logo,
    },
    subscription: subscription
      ? {
          plan: subscription.plan.plan,
          status: subscription.status,
          currentPeriodEnd: subscription.currentPeriodEnd,
          features: subscription.plan.features,
        }
      : null,
  })
}

// ── Refresh Token ────────────────────────────────────────────
export const refreshToken = async (req: Request, res: Response) => {
  const { refreshToken: token } = req.body

  if (!token) {
    throw new AppError('Refresh token required', 400)
  }

  let decoded: { userId: string }
  try {
    decoded = jwt.verify(token, config.JWT_REFRESH_SECRET) as { userId: string }
  } catch {
    throw new AppError('Invalid or expired refresh token', 401)
  }

  const storedToken = await prisma.refreshToken.findUnique({
    where: { token },
    include: {
      user: {
        include: { tenant: true },
      },
    },
  })

  if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
    throw new AppError('Invalid refresh token', 401)
  }

  const { user } = storedToken

  // Rotate refresh token
  await prisma.refreshToken.update({
    where: { id: storedToken.id },
    data: { revokedAt: new Date() },
  })

  const newRefreshToken = generateRefreshToken(user.id)
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: newRefreshToken,
      expiresAt: dayjs().add(7, 'day').toDate(),
      ipAddress: req.ip,
    },
  })

  const authUser: AuthUser = {
    id: user.id,
    tenantId: user.tenantId,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
  }

  return sendSuccess(res, {
    accessToken: generateAccessToken(authUser),
    refreshToken: newRefreshToken,
  })
}

// ── Logout ───────────────────────────────────────────────────
export const logout = async (req: Request, res: Response) => {
  const { refreshToken: token } = req.body

  if (token) {
    await prisma.refreshToken.updateMany({
      where: { token },
      data: { revokedAt: new Date() },
    })
  }

  return sendSuccess(res, null, 'Logged out successfully')
}

// ── Forgot Password ──────────────────────────────────────────
export const forgotPassword = async (req: Request, res: Response) => {
  const { email } = forgotPasswordSchema.parse(req.body)

  const user = await prisma.user.findFirst({ where: { email } })

  // Don't reveal if email exists
  if (!user) {
    return sendSuccess(res, null, 'If an account exists, a reset link has been sent.')
  }

  const resetToken = uuidv4()
  const resetExpiry = dayjs().add(1, 'hour').toDate()

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetToken: resetToken,
      passwordResetExpiry: resetExpiry,
    },
  })

  // TODO: Send email with reset link
  // await emailService.sendPasswordReset(user.email, resetToken)

  return sendSuccess(res, null, 'Password reset link sent to your email.')
}

// ── Reset Password ───────────────────────────────────────────
export const resetPassword = async (req: Request, res: Response) => {
  const { token, password } = resetPasswordSchema.parse(req.body)

  const user = await prisma.user.findFirst({
    where: {
      passwordResetToken: token,
      passwordResetExpiry: { gte: new Date() },
    },
  })

  if (!user) {
    throw new AppError('Invalid or expired reset token', 400)
  }

  const hashedPassword = await bcrypt.hash(password, 12)

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      passwordResetToken: null,
      passwordResetExpiry: null,
    },
  })

  // Revoke all refresh tokens
  await prisma.refreshToken.updateMany({
    where: { userId: user.id },
    data: { revokedAt: new Date() },
  })

  return sendSuccess(res, null, 'Password reset successfully. Please login.')
}

// ── Get Profile ──────────────────────────────────────────────
export const getProfile = async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      phone: true,
      firstName: true,
      lastName: true,
      role: true,
      avatar: true,
      lastLoginAt: true,
      createdAt: true,
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          gstin: true,
          logo: true,
          city: true,
          state: true,
          subscriptions: {
            where: { status: { in: ['ACTIVE', 'TRIAL'] } },
            take: 1,
            include: { plan: true },
          },
        },
      },
    },
  })

  if (!user) throw new NotFoundError('User')

  return sendSuccess(res, user)
}
