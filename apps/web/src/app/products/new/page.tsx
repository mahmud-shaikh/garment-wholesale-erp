'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowLeft, Plus, X, Tag, Palette, Ruler,
  ChevronDown, Loader2, Check,
} from 'lucide-react'
import Link from 'next/link'
import { AppLayout } from '@/components/layout/AppLayout'
import { productsApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

// ── Form Schema ───────────────────────────────────────────────
const formSchema = z.object({
  name: z.string().min(2, 'Product name must be at least 2 characters'),
  sku: z.string().optional(),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  description: z.string().optional(),
  hsnCode: z.string().optional(),
  wholesalePrice: z.coerce.number().positive('Wholesale price is required'),
  mrp: z.coerce.number().optional(),
  purchasePrice: z.coerce.number().optional(),
  fabricType: z.string().optional(),
  pattern: z.string().optional(),
  gender: z.string().optional(),
  unit: z.string().default('PCS'),
  lowStockAlert: z.coerce.number().default(10),
  hasSizeVariants: z.boolean().default(true),
  hasColorVariants: z.boolean().default(true),
})

type FormValues = z.infer<typeof formSchema>

// ── Constants ─────────────────────────────────────────────────
const COMMON_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '28', '30', '32', '34', '36', '38', '40', '42', '44']
const COMMON_COLORS = [
  { name: 'Black', code: '#000000' },
  { name: 'White', code: '#FFFFFF' },
  { name: 'Navy', code: '#001F5B' },
  { name: 'Red', code: '#DC2626' },
  { name: 'Green', code: '#16A34A' },
  { name: 'Blue', code: '#2563EB' },
  { name: 'Yellow', code: '#EAB308' },
  { name: 'Pink', code: '#EC4899' },
  { name: 'Orange', code: '#EA580C' },
  { name: 'Purple', code: '#7C3AED' },
  { name: 'Brown', code: '#92400E' },
  { name: 'Grey', code: '#6B7280' },
]
const FABRIC_TYPES = ['Cotton', 'Polyester', 'Silk', 'Linen', 'Wool', 'Rayon', 'Lycra', 'Denim', 'Chiffon', 'Georgette', 'Net', 'Viscose']
const PATTERNS = ['Solid', 'Striped', 'Checked', 'Printed', 'Embroidered', 'Floral', 'Geometric', 'Abstract']
const UNITS = ['PCS', 'SET', 'DOZEN', 'BOX', 'KG', 'MTR']

export default function NewProductPage() {
  const router = useRouter()

  // Variant state
  const [selectedSizes, setSelectedSizes] = useState<string[]>([])
  const [selectedColors, setSelectedColors] = useState<{ name: string; code: string }[]>([])
  const [customSize, setCustomSize] = useState('')
  const [customColor, setCustomColor] = useState({ name: '', code: '#000000' })

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      unit: 'PCS',
      lowStockAlert: 10,
      hasSizeVariants: true,
      hasColorVariants: true,
    },
  })

  const hasSizeVariants = watch('hasSizeVariants')
  const hasColorVariants = watch('hasColorVariants')

  // Load categories and brands
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => productsApi.getCategories().then(r => r.data.data),
  })
  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: () => productsApi.getBrands().then(r => r.data.data),
  })

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => productsApi.create(data),
    onSuccess: (res) => {
      toast.success('Product created successfully!')
      router.push(`/products`)
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error?.message || 'Failed to create product'
      toast.error(msg)
    },
  })

  // Build variants from sizes × colors matrix
  const buildVariants = useCallback(() => {
    const variants: Array<{ size?: string; color?: string; colorCode?: string }> = []
    if (selectedSizes.length > 0 && selectedColors.length > 0) {
      for (const color of selectedColors) {
        for (const size of selectedSizes) {
          variants.push({ size, color: color.name, colorCode: color.code })
        }
      }
    } else if (selectedSizes.length > 0) {
      for (const size of selectedSizes) {
        variants.push({ size })
      }
    } else if (selectedColors.length > 0) {
      for (const color of selectedColors) {
        variants.push({ color: color.name, colorCode: color.code })
      }
    }
    return variants
  }, [selectedSizes, selectedColors])

  const onSubmit = (values: FormValues) => {
    const variants = buildVariants()
    const payload: Record<string, unknown> = {
      ...values,
      variants,
      tags: [],
    }
    // Remove empty strings
    Object.keys(payload).forEach(k => {
      if (payload[k] === '' || payload[k] === undefined) delete payload[k]
    })
    createMutation.mutate(payload)
  }

  // Size helpers
  const toggleSize = (size: string) => {
    setSelectedSizes(prev =>
      prev.includes(size) ? prev.filter(s => s !== size) : [...prev, size]
    )
  }
  const addCustomSize = () => {
    const s = customSize.trim().toUpperCase()
    if (s && !selectedSizes.includes(s)) {
      setSelectedSizes(prev => [...prev, s])
    }
    setCustomSize('')
  }

  // Color helpers
  const toggleColor = (color: { name: string; code: string }) => {
    setSelectedColors(prev =>
      prev.some(c => c.name === color.name)
        ? prev.filter(c => c.name !== color.name)
        : [...prev, color]
    )
  }
  const addCustomColor = () => {
    const name = customColor.name.trim()
    if (name && !selectedColors.some(c => c.name === name)) {
      setSelectedColors(prev => [...prev, { name, code: customColor.code }])
    }
    setCustomColor({ name: '', code: '#000000' })
  }

  const variantCount = buildVariants().length

  return (
    <AppLayout title="Add Product">
      <form onSubmit={handleSubmit(onSubmit)}>
        {/* Header */}
        <div className="page-header">
          <div className="flex items-center gap-3">
            <Link
              href="/products"
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <h1 className="page-title">Add New Product</h1>
              <p className="text-sm text-slate-500 mt-0.5">Fill in the details to add a product to your catalog</p>
            </div>
          </div>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold
                     hover:bg-primary/90 transition-colors flex items-center gap-2
                     disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {createMutation.isPending ? (
              <><Loader2 size={15} className="animate-spin" /> Saving...</>
            ) : (
              <><Check size={15} /> Save Product</>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* ── LEFT COLUMN (2/3) ── */}
          <div className="lg:col-span-2 space-y-5">

            {/* Basic Info */}
            <div className="card">
              <h2 className="card-title">Basic Information</h2>
              <div className="space-y-4">

                <div>
                  <label className="form-label">Product Name <span className="text-red-500">*</span></label>
                  <input
                    {...register('name')}
                    placeholder="e.g. Men's Cotton Kurta"
                    className={cn('form-input', errors.name && 'border-red-400')}
                  />
                  {errors.name && <p className="form-error">{errors.name.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="form-label">SKU</label>
                    <input
                      {...register('sku')}
                      placeholder="Auto-generated if blank"
                      className="form-input"
                    />
                  </div>
                  <div>
                    <label className="form-label">HSN Code</label>
                    <input
                      {...register('hsnCode')}
                      placeholder="e.g. 6205"
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="form-label">Category</label>
                    <select {...register('categoryId')} className="form-input">
                      <option value="">— Select Category —</option>
                      {(categories as Array<{ id: string; name: string }>).map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Brand</label>
                    <select {...register('brandId')} className="form-input">
                      <option value="">— Select Brand —</option>
                      {(brands as Array<{ id: string; name: string }>).map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="form-label">Description</label>
                  <textarea
                    {...register('description')}
                    rows={3}
                    placeholder="Product description (optional)"
                    className="form-input resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Pricing */}
            <div className="card">
              <h2 className="card-title">Pricing</h2>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="form-label">Wholesale Price (₹) <span className="text-red-500">*</span></label>
                  <input
                    {...register('wholesalePrice')}
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    className={cn('form-input', errors.wholesalePrice && 'border-red-400')}
                  />
                  {errors.wholesalePrice && (
                    <p className="form-error">{errors.wholesalePrice.message}</p>
                  )}
                </div>
                <div>
                  <label className="form-label">MRP (₹)</label>
                  <input
                    {...register('mrp')}
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">Purchase Price (₹)</label>
                  <input
                    {...register('purchasePrice')}
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    className="form-input"
                  />
                </div>
              </div>
            </div>

            {/* Garment Details */}
            <div className="card">
              <h2 className="card-title">Garment Details</h2>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="form-label">Fabric Type</label>
                  <select {...register('fabricType')} className="form-input">
                    <option value="">— Select —</option>
                    {FABRIC_TYPES.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Pattern</label>
                  <select {...register('pattern')} className="form-input">
                    <option value="">— Select —</option>
                    {PATTERNS.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Gender</label>
                  <select {...register('gender')} className="form-input">
                    <option value="">— All —</option>
                    <option value="MEN">Men</option>
                    <option value="WOMEN">Women</option>
                    <option value="KIDS">Kids</option>
                    <option value="UNISEX">Unisex</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Variants */}
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h2 className="card-title mb-0">Size & Color Variants</h2>
                {variantCount > 0 && (
                  <span className="text-xs bg-primary/10 text-primary font-semibold px-2.5 py-1 rounded-full">
                    {variantCount} variant{variantCount !== 1 ? 's' : ''} will be created
                  </span>
                )}
              </div>

              {/* Toggle switches */}
              <div className="flex gap-6 mb-5">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasSizeVariants}
                    onClick={() => setValue('hasSizeVariants', !hasSizeVariants)}
                    className={cn(
                      'relative w-10 h-5 rounded-full transition-colors duration-200',
                      hasSizeVariants ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'
                    )}
                  >
                    <span className={cn(
                      'absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200',
                      hasSizeVariants ? 'translate-x-5' : 'translate-x-0.5'
                    )} />
                  </button>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Ruler size={14} /> Size variants
                  </span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasColorVariants}
                    onClick={() => setValue('hasColorVariants', !hasColorVariants)}
                    className={cn(
                      'relative w-10 h-5 rounded-full transition-colors duration-200',
                      hasColorVariants ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'
                    )}
                  >
                    <span className={cn(
                      'absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200',
                      hasColorVariants ? 'translate-x-5' : 'translate-x-0.5'
                    )} />
                  </button>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Palette size={14} /> Color variants
                  </span>
                </label>
              </div>

              {/* Sizes */}
              {hasSizeVariants && (
                <div className="mb-5">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2.5">
                    Select Sizes
                  </p>
                  {/* Quick-select chips */}
                  <div className="flex flex-wrap gap-2 mb-3">
                    {COMMON_SIZES.map(size => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => toggleSize(size)}
                        className={cn(
                          'px-3 py-1 text-sm rounded-md border font-medium transition-all',
                          selectedSizes.includes(size)
                            ? 'bg-primary text-white border-primary'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-primary hover:text-primary'
                        )}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                  {/* Custom size input */}
                  <div className="flex gap-2">
                    <input
                      value={customSize}
                      onChange={e => setCustomSize(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomSize() } }}
                      placeholder="Add custom size (e.g. 4XL)"
                      className="form-input flex-1 text-sm"
                    />
                    <button
                      type="button"
                      onClick={addCustomSize}
                      className="px-3 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-sm hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                  {/* Selected sizes summary */}
                  {selectedSizes.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {selectedSizes.map(size => (
                        <span
                          key={size}
                          className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs font-semibold px-2 py-1 rounded"
                        >
                          {size}
                          <button type="button" onClick={() => toggleSize(size)}>
                            <X size={10} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Colors */}
              {hasColorVariants && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2.5">
                    Select Colors
                  </p>
                  {/* Quick-select swatches */}
                  <div className="flex flex-wrap gap-2 mb-3">
                    {COMMON_COLORS.map(color => {
                      const isSelected = selectedColors.some(c => c.name === color.name)
                      return (
                        <button
                          key={color.name}
                          type="button"
                          onClick={() => toggleColor(color)}
                          title={color.name}
                          className={cn(
                            'flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md border font-medium transition-all',
                            isSelected
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-primary'
                          )}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-slate-300 flex-shrink-0"
                            style={{ backgroundColor: color.code }}
                          />
                          {color.name}
                          {isSelected && <Check size={10} className="text-primary" />}
                        </button>
                      )
                    })}
                  </div>
                  {/* Custom color input */}
                  <div className="flex gap-2 items-center">
                    <input
                      type="color"
                      value={customColor.code}
                      onChange={e => setCustomColor(prev => ({ ...prev, code: e.target.value }))}
                      className="w-9 h-9 rounded cursor-pointer border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-800"
                    />
                    <input
                      value={customColor.name}
                      onChange={e => setCustomColor(prev => ({ ...prev, name: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomColor() } }}
                      placeholder="Custom color name"
                      className="form-input flex-1 text-sm"
                    />
                    <button
                      type="button"
                      onClick={addCustomColor}
                      className="px-3 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-sm hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                  {/* Selected colors */}
                  {selectedColors.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {selectedColors.map(color => (
                        <span
                          key={color.name}
                          className="inline-flex items-center gap-1.5 bg-primary/10 text-primary text-xs font-semibold px-2 py-1 rounded"
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-primary/30"
                            style={{ backgroundColor: color.code }}
                          />
                          {color.name}
                          <button type="button" onClick={() => toggleColor(color)}>
                            <X size={10} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Matrix preview */}
              {variantCount > 0 && (
                <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-700">
                  <p className="text-xs text-slate-500 font-medium mb-2">
                    Variant matrix preview ({variantCount} combinations)
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {buildVariants().slice(0, 30).map((v, i) => (
                      <span
                        key={i}
                        className="text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded text-slate-600 dark:text-slate-400"
                      >
                        {[v.color, v.size].filter(Boolean).join(' / ')}
                      </span>
                    ))}
                    {variantCount > 30 && (
                      <span className="text-xs text-slate-400 px-2 py-0.5">
                        +{variantCount - 30} more…
                      </span>
                    )}
                  </div>
                </div>
              )}

              {!hasSizeVariants && !hasColorVariants && (
                <p className="text-sm text-slate-500 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-lg mt-2">
                  A single default variant will be created for this product.
                </p>
              )}
            </div>
          </div>

          {/* ── RIGHT COLUMN (1/3) ── */}
          <div className="space-y-5">

            {/* Stock Settings */}
            <div className="card">
              <h2 className="card-title">Stock Settings</h2>
              <div className="space-y-4">
                <div>
                  <label className="form-label">Unit of Measure</label>
                  <select {...register('unit')} className="form-input">
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Low Stock Alert</label>
                  <input
                    {...register('lowStockAlert')}
                    type="number"
                    min="0"
                    className="form-input"
                  />
                  <p className="text-xs text-slate-400 mt-1">Alert when total stock drops below this number</p>
                </div>
              </div>
            </div>

            {/* Tips */}
            <div className="card bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800">
              <h3 className="text-sm font-semibold text-blue-800 dark:text-blue-400 mb-2">💡 Tips</h3>
              <ul className="text-xs text-blue-700 dark:text-blue-400 space-y-1.5 list-disc list-inside">
                <li>SKU is auto-generated if left blank</li>
                <li>HSN code is needed for GST invoices</li>
                <li>Select sizes and colors to auto-generate all variant combinations</li>
                <li>Add opening stock from the Inventory tab after creating the product</li>
              </ul>
            </div>

            {/* Summary */}
            <div className="card sticky top-4">
              <h2 className="card-title">Summary</h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Sizes selected</span>
                  <span className="font-medium">{selectedSizes.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Colors selected</span>
                  <span className="font-medium">{selectedColors.length}</span>
                </div>
                <div className="flex justify-between border-t border-slate-100 dark:border-slate-700 pt-2 mt-2">
                  <span className="text-slate-500">Total variants</span>
                  <span className="font-bold text-primary">{variantCount || ((!hasSizeVariants && !hasColorVariants) ? 1 : 0)}</span>
                </div>
              </div>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="mt-4 w-full bg-primary text-white py-2.5 rounded-lg text-sm font-semibold
                         hover:bg-primary/90 transition-colors flex items-center justify-center gap-2
                         disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {createMutation.isPending ? (
                  <><Loader2 size={15} className="animate-spin" /> Saving...</>
                ) : (
                  <><Check size={15} /> Save Product</>
                )}
              </button>
            </div>

          </div>
        </div>
      </form>
    </AppLayout>
  )
}
