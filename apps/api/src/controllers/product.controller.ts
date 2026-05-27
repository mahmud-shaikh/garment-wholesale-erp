import { Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../config/database'
import { AppError, NotFoundError } from '../utils/AppError'
import { sendSuccess, sendCreated, sendNoContent, sendPaginated, parsePagination, buildPaginationMeta } from '../utils/response'
import slugify from 'slugify'
import { v4 as uuidv4 } from 'uuid'

// ── Schemas ──────────────────────────────────────────────────
const variantSchema = z.object({
  sku: z.string().optional(),
  size: z.string().optional(),
  color: z.string().optional(),
  colorCode: z.string().optional(),
  wholesalePrice: z.number().optional(),
  mrp: z.number().optional(),
  purchasePrice: z.number().optional(),
  image: z.string().optional(),
  sortOrder: z.number().default(0),
})

const createProductSchema = z.object({
  name: z.string().min(2).max(200),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  taxRateId: z.string().optional(),
  sku: z.string().optional(),
  hsnCode: z.string().optional(),
  description: z.string().optional(),
  mrp: z.number().optional(),
  wholesalePrice: z.number().positive(),
  purchasePrice: z.number().optional(),
  fabricType: z.string().optional(),
  pattern: z.string().optional(),
  gender: z.string().optional(),
  hasSizeVariants: z.boolean().default(true),
  hasColorVariants: z.boolean().default(true),
  lowStockAlert: z.number().default(10),
  unit: z.string().default('PCS'),
  tags: z.array(z.string()).default([]),
  variants: z.array(variantSchema).optional().default([]),
})

const updateProductSchema = createProductSchema.partial()

// ── Generate SKU ─────────────────────────────────────────────
function generateSKU(name: string, tenantPrefix = 'GE'): string {
  const words = name.split(' ').slice(0, 2).map(w => w.slice(0, 3).toUpperCase())
  const code = words.join('-')
  const random = Math.random().toString(36).substr(2, 4).toUpperCase()
  return `${tenantPrefix}-${code}-${random}`
}

// ── Generate Variant SKU ──────────────────────────────────────
function generateVariantSKU(masterSKU: string, size?: string, color?: string): string {
  const parts = [masterSKU]
  if (color) parts.push(color.slice(0, 3).toUpperCase())
  if (size) parts.push(size.toUpperCase())
  return parts.join('-')
}

// ── List Products ─────────────────────────────────────────────
export const listProducts = async (req: Request, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, string>)
  const {
    search, categoryId, brandId, status = 'ACTIVE',
    gender, sortBy = 'createdAt', sortOrder = 'desc',
  } = req.query as Record<string, string>

  const where: Record<string, unknown> = {
    tenantId: req.tenantId,
    ...(status && { status }),
    ...(categoryId && { categoryId }),
    ...(brandId && { brandId }),
    ...(gender && { gender }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { hsnCode: { contains: search, mode: 'insensitive' } },
      ],
    }),
  }

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
        taxRate: { select: { id: true, name: true, rate: true } },
        variants: {
          where: { isActive: true },
          orderBy: [{ color: 'asc' }, { size: 'asc' }],
        },
        _count: { select: { variants: true } },
      },
    }),
    prisma.product.count({ where }),
  ])

  // Attach stock totals
  const productIds = products.map(p => p.id)
  const stockData = await prisma.stock.groupBy({
    by: ['variantId'],
    where: {
      variant: { productId: { in: productIds } },
    },
    _sum: { quantity: true },
  })

  const variantStockMap = Object.fromEntries(
    stockData.map(s => [s.variantId, s._sum.quantity || 0])
  )

  const enriched = products.map(p => ({
    ...p,
    totalStock: p.variants.reduce(
      (sum, v) => sum + (variantStockMap[v.id] || 0),
      0
    ),
  }))

  return sendPaginated(res, enriched, buildPaginationMeta(total, page, limit))
}

// ── Get Product ──────────────────────────────────────────────
export const getProduct = async (req: Request, res: Response) => {
  const { id } = req.params

  const product = await prisma.product.findFirst({
    where: { id, tenantId: req.tenantId },
    include: {
      category: true,
      brand: true,
      taxRate: true,
      variants: {
        where: { isActive: true },
        include: {
          stockItems: {
            include: { warehouse: { select: { id: true, name: true } } },
          },
        },
        orderBy: [{ color: 'asc' }, { size: 'asc' }],
      },
    },
  })

  if (!product) throw new NotFoundError('Product')

  return sendSuccess(res, product)
}

// ── Create Product ───────────────────────────────────────────
export const createProduct = async (req: Request, res: Response) => {
  const body = createProductSchema.parse(req.body)

  const sku = body.sku || generateSKU(body.name)

  // Check SKU uniqueness
  const existing = await prisma.product.findUnique({
    where: { tenantId_sku: { tenantId: req.tenantId!, sku } },
  })
  if (existing) throw new AppError(`SKU ${sku} already exists`, 409)

  const slug = `${slugify(body.name, { lower: true, strict: true })}-${uuidv4().slice(0, 6)}`

  const product = await prisma.$transaction(async (tx) => {
    const newProduct = await tx.product.create({
      data: {
        tenantId: req.tenantId!,
        name: body.name,
        slug,
        sku,
        categoryId: body.categoryId,
        brandId: body.brandId,
        taxRateId: body.taxRateId,
        description: body.description,
        hsnCode: body.hsnCode,
        mrp: body.mrp,
        wholesalePrice: body.wholesalePrice,
        purchasePrice: body.purchasePrice,
        fabricType: body.fabricType,
        pattern: body.pattern,
        gender: body.gender,
        hasSizeVariants: body.hasSizeVariants,
        hasColorVariants: body.hasColorVariants,
        lowStockAlert: body.lowStockAlert,
        unit: body.unit,
        tags: body.tags,
      },
    })

    // Create variants if provided
    if (body.variants && body.variants.length > 0) {
      const variantsData = body.variants.map((v, idx) => ({
        tenantId: req.tenantId!,
        productId: newProduct.id,
        sku: v.sku || generateVariantSKU(sku, v.size, v.color),
        size: v.size,
        color: v.color,
        colorCode: v.colorCode,
        wholesalePrice: v.wholesalePrice,
        mrp: v.mrp,
        purchasePrice: v.purchasePrice,
        image: v.image,
        sortOrder: v.sortOrder ?? idx,
      }))

      await tx.productVariant.createMany({ data: variantsData })
    } else if (!body.hasSizeVariants && !body.hasColorVariants) {
      // Single variant product
      await tx.productVariant.create({
        data: {
          tenantId: req.tenantId!,
          productId: newProduct.id,
          sku: `${sku}-DEFAULT`,
          wholesalePrice: body.wholesalePrice,
          mrp: body.mrp,
        },
      })
    }

    return tx.product.findUnique({
      where: { id: newProduct.id },
      include: { variants: true, category: true, brand: true, taxRate: true },
    })
  })

  return sendCreated(res, product, 'Product created successfully')
}

// ── Update Product ───────────────────────────────────────────
export const updateProduct = async (req: Request, res: Response) => {
  const { id } = req.params
  const body = updateProductSchema.parse(req.body)

  const product = await prisma.product.findFirst({
    where: { id, tenantId: req.tenantId },
  })
  if (!product) throw new NotFoundError('Product')

  const updated = await prisma.product.update({
    where: { id },
    data: {
      ...body,
      variants: undefined, // Handle separately
    },
    include: { variants: true, category: true, brand: true },
  })

  return sendSuccess(res, updated, 'Product updated successfully')
}

// ── Delete Product ───────────────────────────────────────────
export const deleteProduct = async (req: Request, res: Response) => {
  const { id } = req.params

  const product = await prisma.product.findFirst({
    where: { id, tenantId: req.tenantId },
  })
  if (!product) throw new NotFoundError('Product')

  // Soft delete
  await prisma.product.update({
    where: { id },
    data: { status: 'INACTIVE' },
  })

  return sendNoContent(res)
}

// ── Bulk Create Variants ──────────────────────────────────────
export const addVariants = async (req: Request, res: Response) => {
  const { id: productId } = req.params

  const schema = z.object({
    sizes: z.array(z.string()).optional().default([]),
    colors: z.array(z.object({
      name: z.string(),
      code: z.string().optional(),
    })).optional().default([]),
  })

  const { sizes, colors } = schema.parse(req.body)

  const product = await prisma.product.findFirst({
    where: { id: productId, tenantId: req.tenantId },
  })
  if (!product) throw new NotFoundError('Product')

  const variantsToCreate = []

  if (sizes.length > 0 && colors.length > 0) {
    // Matrix: every size × color combination
    for (const color of colors) {
      for (const size of sizes) {
        const variantSKU = generateVariantSKU(product.sku, size, color.name)
        variantsToCreate.push({
          tenantId: req.tenantId!,
          productId,
          sku: variantSKU,
          size,
          color: color.name,
          colorCode: color.code,
          wholesalePrice: product.wholesalePrice,
          mrp: product.mrp,
        })
      }
    }
  } else if (sizes.length > 0) {
    for (const size of sizes) {
      variantsToCreate.push({
        tenantId: req.tenantId!,
        productId,
        sku: generateVariantSKU(product.sku, size),
        size,
        wholesalePrice: product.wholesalePrice,
        mrp: product.mrp,
      })
    }
  } else if (colors.length > 0) {
    for (const color of colors) {
      variantsToCreate.push({
        tenantId: req.tenantId!,
        productId,
        sku: generateVariantSKU(product.sku, undefined, color.name),
        color: color.name,
        colorCode: color.code,
        wholesalePrice: product.wholesalePrice,
        mrp: product.mrp,
      })
    }
  }

  // Skip duplicates
  const existingVariants = await prisma.productVariant.findMany({
    where: { productId, tenantId: req.tenantId },
    select: { sku: true },
  })
  const existingSKUs = new Set(existingVariants.map(v => v.sku))
  const newVariants = variantsToCreate.filter(v => !existingSKUs.has(v.sku))

  if (newVariants.length > 0) {
    await prisma.productVariant.createMany({ data: newVariants })
  }

  const variants = await prisma.productVariant.findMany({
    where: { productId, tenantId: req.tenantId },
    orderBy: [{ color: 'asc' }, { size: 'asc' }],
  })

  return sendSuccess(res, {
    created: newVariants.length,
    variants,
  }, `${newVariants.length} variants created`)
}

// ── Get Categories ────────────────────────────────────────────
export const getCategories = async (req: Request, res: Response) => {
  const categories = await prisma.category.findMany({
    where: { tenantId: req.tenantId, isActive: true },
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { products: true } },
    },
  })
  return sendSuccess(res, categories)
}

// ── Get Brands ────────────────────────────────────────────────
export const getBrands = async (req: Request, res: Response) => {
  const brands = await prisma.brand.findMany({
    where: { tenantId: req.tenantId, isActive: true },
    orderBy: { name: 'asc' },
  })
  return sendSuccess(res, brands)
}

// ── Search Products (for order entry) ────────────────────────
export const searchProducts = async (req: Request, res: Response) => {
  const { q } = req.query as { q: string }

  if (!q || q.length < 2) {
    return sendSuccess(res, [])
  }

  const products = await prisma.product.findMany({
    where: {
      tenantId: req.tenantId,
      status: 'ACTIVE',
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        { barcode: { equals: q } },
        { variants: { some: { barcode: { equals: q } } } },
        { variants: { some: { sku: { contains: q, mode: 'insensitive' } } } },
      ],
    },
    take: 10,
    include: {
      variants: {
        where: { isActive: true },
        include: {
          stockItems: {
            select: { quantity: true, reservedQty: true, warehouseId: true },
          },
        },
      },
      taxRate: { select: { rate: true } },
    },
  })

  return sendSuccess(res, products)
}
