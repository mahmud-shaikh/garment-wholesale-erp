import { z } from 'zod'
import dotenv from 'dotenv'
import path from 'path'

// Load .env from project root (works from any sub-directory)
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') })
dotenv.config({ path: path.resolve(__dirname, '../../../.env') })
dotenv.config() // fallback: process.cwd()/.env

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.string().default('4000'),

  // Database — REQUIRED
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // JWT — REQUIRED (with dev defaults)
  JWT_SECRET: z.string().default('garment-erp-dev-jwt-secret-key-minimum-32-chars-here'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().default('garment-erp-dev-refresh-secret-key-minimum-32-chars'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // CORS
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  // AWS S3 (optional)
  AWS_ACCESS_KEY_ID: z.string().optional().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(''),
  AWS_REGION: z.string().default('ap-south-1'),
  AWS_S3_BUCKET: z.string().optional().default(''),
  AWS_S3_ENDPOINT: z.string().optional().default(''),

  // Razorpay (optional)
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  // WhatsApp (optional)
  WHATSAPP_API_URL: z.string().default('https://graph.facebook.com/v19.0'),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),

  // Email (optional)
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.string().default('587'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('noreply@garmentserp.in'),

  // App URLs
  APP_URL: z.string().default('http://localhost:3000'),
  API_URL: z.string().default('http://localhost:4000'),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.string().default('900000'),
  RATE_LIMIT_MAX: z.string().default('1000'),

  // Redis (optional)
  REDIS_URL: z.string().optional().default(''),

  // Debug
  LOG_SQL: z.string().default('false'),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Missing required environment variables:')
  const errors = parsed.error.flatten().fieldErrors
  Object.entries(errors).forEach(([key, msgs]) => {
    console.error(`  ${key}: ${msgs?.join(', ')}`)
  })
  process.exit(1)
}

export const config = parsed.data
export type Config = typeof config
