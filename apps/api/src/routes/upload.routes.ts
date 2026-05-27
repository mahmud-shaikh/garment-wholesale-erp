import { Router } from 'express'
import multer from 'multer'
import AWS from 'aws-sdk'
import { authenticate } from '../middleware/auth.middleware'
import { sendSuccess } from '../utils/response'
import { config } from '../config/env'
import { AppError } from '../utils/AppError'
import { v4 as uuidv4 } from 'uuid'
import path from 'path'

const router = Router()
router.use(authenticate)

// Configure S3
const s3 = new AWS.S3({
  accessKeyId: config.AWS_ACCESS_KEY_ID,
  secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
  region: config.AWS_REGION,
  ...(config.AWS_S3_ENDPOINT && { endpoint: config.AWS_S3_ENDPOINT }),
})

// Multer in-memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    if (!allowed.includes(file.mimetype)) {
      return cb(new AppError('Only JPG, PNG, and WebP images are allowed', 400) as any)
    }
    cb(null, true)
  },
})

// Upload product image
router.post('/product-image', upload.single('image'), async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400)
  if (!config.AWS_S3_BUCKET) throw new AppError('Storage not configured', 503)

  // Upload original file (sharp/resize is optional — install `sharp` to enable optimization)
  const ext = path.extname(req.file.originalname).toLowerCase() || '.jpg'
  const key = `tenants/${req.tenantId}/products/${uuidv4()}${ext}`

  await s3.putObject({
    Bucket: config.AWS_S3_BUCKET,
    Key: key,
    Body: req.file.buffer,
    ContentType: req.file.mimetype,
    ACL: 'public-read',
  }).promise()

  const url = config.AWS_S3_ENDPOINT
    ? `${config.AWS_S3_ENDPOINT}/${config.AWS_S3_BUCKET}/${key}`
    : `https://${config.AWS_S3_BUCKET}.s3.${config.AWS_REGION}.amazonaws.com/${key}`

  return sendSuccess(res, { url }, 'Image uploaded successfully')
})

export default router
