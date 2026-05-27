'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@tanstack/react-query'
import Link from 'next/link'
import {
  Search, Plus, Minus, Trash2, Save, CheckCircle,
  User, Package, IndianRupee, Loader2, X,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { ordersApi, customersApi, productsApi } from '@/lib/api'
import { formatCurrency, debounce, GARMENT_SIZES } from '@/lib/utils'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/store/authStore'

interface OrderItem {
  productId: string
  variantId?: string
  productName: string
  variantName?: string
  sku: string
  hsnCode?: string
  unitPrice: number
  quantity: number
  discountPercent: number
  taxRate: number
  image?: string
}

export default function NewOrderPage() {
  const router = useRouter()
  const { hasFeature } = useAuthStore()

  const [selectedCustomer, setSelectedCustomer] = useState<{
    id: string; name: string; businessName?: string; phone: string;
    gstin?: string; outstandingBalance?: number; creditLimit?: number;
  } | null>(null)
  const [items, setItems] = useState<OrderItem[]>([])
  const [notes, setNotes] = useState('')
  const [discountPercent, setDiscountPercent] = useState(0)
  const [gstType, setGstType] = useState<'CGST_SGST' | 'IGST'>('CGST_SGST')
  const [isDraft, setIsDraft] = useState(false)

  const [customerSearch, setCustomerSearch] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false)
  const [showProductDropdown, setShowProductDropdown] = useState(false)

  // Customer search
  const { data: customers, isLoading: loadingCustomers } = useQuery({
    queryKey: ['customers-search', customerSearch],
    queryFn: () => customersApi.list({ search: customerSearch, limit: 8 }).then(r => r.data.data),
    enabled: customerSearch.length > 1,
  })

  // Product search
  const { data: productResults, isLoading: loadingProducts } = useQuery({
    queryKey: ['products-search', productSearch],
    queryFn: () => productsApi.search(productSearch).then(r => r.data.data),
    enabled: productSearch.length > 1,
  })

  const createOrderMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => ordersApi.create(data),
    onSuccess: (res) => {
      const order = res.data.data
      toast.success(`Order ${order.orderNumber} created! 🎉`)
      router.push(`/orders/${order.id}`)
    },
    onError: (err: unknown) => {
      const error = err as { response?: { data?: { error?: { message?: string } } } }
      toast.error(error?.response?.data?.error?.message || 'Failed to create order')
    },
  })

  // Calculations
  const subtotal = items.reduce((sum, item) => {
    const itemTotal = item.unitPrice * item.quantity
    const discount = itemTotal * (item.discountPercent / 100)
    return sum + itemTotal - discount
  }, 0)

  const orderDiscount = subtotal * (discountPercent / 100)
  const taxableAmount = subtotal - orderDiscount

  const taxAmount = items.reduce((sum, item) => {
    const itemTotal = item.unitPrice * item.quantity
    const discount = itemTotal * (item.discountPercent / 100)
    const taxable = itemTotal - discount
    return sum + taxable * (item.taxRate / 100)
  }, 0)

  const totalAmount = taxableAmount + taxAmount

  // Add item
  const addItem = (product: {
    id: string
    name: string
    sku: string
    hsnCode?: string
    wholesalePrice: number
    taxRate?: { rate: number }
    images?: string[]
    variants?: Array<{
      id: string
      size?: string
      color?: string
      wholesalePrice?: number
      sku: string
    }>
  }, variantId?: string) => {
    const variant = variantId
      ? product.variants?.find(v => v.id === variantId)
      : null

    const existingIdx = items.findIndex(
      i => i.productId === product.id && i.variantId === variantId
    )

    if (existingIdx >= 0) {
      const updated = [...items]
      updated[existingIdx].quantity += 1
      setItems(updated)
    } else {
      const variantName = variant
        ? [variant.color, variant.size].filter(Boolean).join(' / ')
        : undefined

      setItems(prev => [
        ...prev,
        {
          productId: product.id,
          variantId,
          productName: product.name,
          variantName,
          sku: variant?.sku || product.sku,
          hsnCode: product.hsnCode,
          unitPrice: variant?.wholesalePrice || product.wholesalePrice,
          quantity: 1,
          discountPercent: 0,
          taxRate: product.taxRate?.rate || 0,
          image: product.images?.[0],
        },
      ])
    }

    setProductSearch('')
    setShowProductDropdown(false)
  }

  const updateQty = (idx: number, qty: number) => {
    if (qty < 1) {
      removeItem(idx)
      return
    }
    const updated = [...items]
    updated[idx].quantity = qty
    setItems(updated)
  }

  const updateDiscount = (idx: number, discount: number) => {
    const updated = [...items]
    updated[idx].discountPercent = Math.min(100, Math.max(0, discount))
    setItems(updated)
  }

  const removeItem = (idx: number) => {
    setItems(items.filter((_, i) => i !== idx))
  }

  const handleSubmit = (asDraft = false) => {
    if (!selectedCustomer) {
      toast.error('Please select a customer')
      return
    }
    if (items.length === 0) {
      toast.error('Please add at least one product')
      return
    }

    createOrderMutation.mutate({
      customerId: selectedCustomer.id,
      items: items.map(i => ({
        productId: i.productId,
        variantId: i.variantId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discountPercent: i.discountPercent,
      })),
      discountPercent,
      gstType,
      notes,
      isDraft: asDraft,
    })
  }

  return (
    <AppLayout title="New Order">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* Left: Items */}
        <div className="xl:col-span-2 space-y-4">

          {/* Customer Selection */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
              <User size={16} />
              Select Customer
            </h3>

            {selectedCustomer ? (
              <div className="flex items-center justify-between p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedCustomer.businessName || selectedCustomer.name}
                  </p>
                  <p className="text-sm text-slate-500">{selectedCustomer.phone}</p>
                  {selectedCustomer.gstin && (
                    <p className="text-xs text-slate-400">GSTIN: {selectedCustomer.gstin}</p>
                  )}
                  {(selectedCustomer.outstandingBalance || 0) > 0 && (
                    <p className="text-xs text-orange-500 font-medium">
                      Outstanding: {formatCurrency(selectedCustomer.outstandingBalance || 0)}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setSelectedCustomer(null)}
                  className="text-slate-400 hover:text-red-500 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <div className="flex items-center gap-2 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2.5 focus-within:ring-2 focus-within:ring-primary focus-within:border-primary">
                  <Search size={15} className="text-slate-400 flex-shrink-0" />
                  <input
                    type="text"
                    placeholder="Search customer by name or phone..."
                    value={customerSearch}
                    onChange={e => {
                      setCustomerSearch(e.target.value)
                      setShowCustomerDropdown(true)
                    }}
                    className="flex-1 outline-none text-sm bg-transparent placeholder:text-slate-400"
                  />
                  {loadingCustomers && <Loader2 size={14} className="animate-spin text-slate-400" />}
                </div>

                {showCustomerDropdown && customers?.items?.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg z-50 max-h-64 overflow-y-auto">
                    {customers.items.map((c: { id: string; name: string; businessName?: string; phone: string; gstin?: string; outstandingBalance: number; creditLimit: number }) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedCustomer(c)
                          setShowCustomerDropdown(false)
                          setCustomerSearch('')
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700 border-b border-slate-100 dark:border-slate-700 last:border-0 transition-colors"
                      >
                        <p className="font-medium text-sm text-slate-800 dark:text-slate-200">
                          {c.businessName || c.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {c.phone}
                          {c.gstin && ` • ${c.gstin}`}
                        </p>
                        {c.outstandingBalance > 0 && (
                          <p className="text-xs text-orange-500">
                            Outstanding: {formatCurrency(c.outstandingBalance)}
                          </p>
                        )}
                      </button>
                    ))}
                    <Link
                      href="/customers/new"
                      className="flex items-center gap-2 px-4 py-3 text-sm text-primary hover:bg-blue-50 dark:hover:bg-blue-900/20"
                    >
                      <Plus size={14} />
                      Add new customer
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Product Search & Add */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
              <Package size={16} />
              Add Products
            </h3>

            <div className="relative">
              <div className="flex items-center gap-2 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2.5 focus-within:ring-2 focus-within:ring-primary focus-within:border-primary">
                <Search size={15} className="text-slate-400 flex-shrink-0" />
                <input
                  type="text"
                  placeholder="Search product by name, SKU, or barcode..."
                  value={productSearch}
                  onChange={e => {
                    setProductSearch(e.target.value)
                    setShowProductDropdown(true)
                  }}
                  className="flex-1 outline-none text-sm bg-transparent placeholder:text-slate-400"
                />
                {loadingProducts && <Loader2 size={14} className="animate-spin text-slate-400" />}
              </div>

              {showProductDropdown && productResults?.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg z-50 max-h-80 overflow-y-auto">
                  {productResults.map((p: {
                    id: string
                    name: string
                    sku: string
                    wholesalePrice: number
                    hsnCode?: string
                    taxRate?: { rate: number }
                    images?: string[]
                    variants?: Array<{
                      id: string
                      size?: string
                      color?: string
                      wholesalePrice?: number
                      sku: string
                      stockItems?: Array<{ quantity: number; reservedQty: number }>
                    }>
                  }) => (
                    <div key={p.id} className="border-b border-slate-100 dark:border-slate-700 last:border-0">
                      {p.variants && p.variants.length > 0 ? (
                        // Product with variants
                        <div className="p-3">
                          <p className="font-medium text-sm text-slate-800 dark:text-slate-200 mb-2">
                            {p.name}
                            <span className="text-xs text-slate-400 ml-2">{p.sku}</span>
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {p.variants.map(v => {
                              const stock = v.stockItems?.reduce((s, si) => s + si.quantity - si.reservedQty, 0) || 0
                              return (
                                <button
                                  key={v.id}
                                  onClick={() => addItem(p, v.id)}
                                  disabled={stock <= 0}
                                  className={`px-2 py-1 rounded text-xs border transition-colors ${
                                    stock > 0
                                      ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/20 dark:text-blue-400'
                                      : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed dark:border-slate-700 dark:bg-slate-700 dark:text-slate-500'
                                  }`}
                                >
                                  {[v.color, v.size].filter(Boolean).join('/')}
                                  <span className="ml-1 opacity-70">({stock})</span>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => addItem(p)}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-medium text-sm text-slate-800 dark:text-slate-200">{p.name}</p>
                              <p className="text-xs text-slate-400">{p.sku}</p>
                            </div>
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                              {formatCurrency(p.wholesalePrice)}
                            </p>
                          </div>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Order Items Table */}
            {items.length > 0 ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="text-left pb-2 text-xs text-slate-500 font-semibold">Product</th>
                      <th className="text-right pb-2 text-xs text-slate-500 font-semibold w-20">Rate</th>
                      <th className="text-center pb-2 text-xs text-slate-500 font-semibold w-28">Qty</th>
                      <th className="text-right pb-2 text-xs text-slate-500 font-semibold w-20">Disc%</th>
                      <th className="text-right pb-2 text-xs text-slate-500 font-semibold w-24">Amount</th>
                      <th className="w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => {
                      const lineTotal = item.unitPrice * item.quantity * (1 - item.discountPercent / 100)
                      return (
                        <tr key={`${item.productId}-${item.variantId}-${idx}`} className="border-b border-slate-100 dark:border-slate-700/50">
                          <td className="py-2.5">
                            <p className="font-medium text-slate-800 dark:text-slate-200 leading-tight">
                              {item.productName}
                            </p>
                            {item.variantName && (
                              <p className="text-xs text-blue-500">{item.variantName}</p>
                            )}
                            <p className="text-xs text-slate-400">{item.sku}</p>
                          </td>
                          <td className="py-2.5 text-right">
                            <input
                              type="number"
                              value={item.unitPrice}
                              onChange={e => {
                                const updated = [...items]
                                updated[idx].unitPrice = parseFloat(e.target.value) || 0
                                setItems(updated)
                              }}
                              className="w-full text-right bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-primary text-sm py-0.5"
                            />
                          </td>
                          <td className="py-2.5">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => updateQty(idx, item.quantity - 1)}
                                className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-700 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                              >
                                <Minus size={12} />
                              </button>
                              <input
                                type="number"
                                value={item.quantity}
                                onChange={e => updateQty(idx, parseInt(e.target.value) || 1)}
                                className="w-12 text-center bg-transparent border border-slate-200 dark:border-slate-700 rounded text-sm py-0.5 focus:outline-none focus:border-primary"
                                min="1"
                              />
                              <button
                                onClick={() => updateQty(idx, item.quantity + 1)}
                                className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-700 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 text-right">
                            <input
                              type="number"
                              value={item.discountPercent}
                              onChange={e => updateDiscount(idx, parseFloat(e.target.value) || 0)}
                              className="w-14 text-right bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-primary text-sm py-0.5"
                              min="0"
                              max="100"
                            />
                            <span className="text-xs text-slate-400">%</span>
                          </td>
                          <td className="py-2.5 text-right font-semibold text-slate-700 dark:text-slate-300">
                            {formatCurrency(lineTotal)}
                          </td>
                          <td className="py-2.5 pl-2">
                            <button
                              onClick={() => removeItem(idx)}
                              className="text-slate-400 hover:text-red-500 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-6 py-12 text-center text-slate-400 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                <Package size={32} className="mx-auto mb-2 opacity-40" />
                <p className="text-sm">Search and add products above</p>
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              Order Notes
            </label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add delivery instructions, special notes..."
              rows={3}
              className="w-full text-sm border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-transparent placeholder:text-slate-400 resize-none"
            />
          </div>
        </div>

        {/* Right: Order Summary */}
        <div className="space-y-4">
          {/* Summary Card */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 sticky top-[calc(var(--header-height)+1.5rem)]">
            <h3 className="font-semibold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
              <IndianRupee size={16} />
              Order Summary
            </h3>

            {/* GST Type */}
            <div className="mb-4">
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-1.5 block">
                GST Type
              </label>
              <div className="flex gap-2">
                {(['CGST_SGST', 'IGST'] as const).map(type => (
                  <button
                    key={type}
                    onClick={() => setGstType(type)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      gstType === type
                        ? 'bg-primary text-white border-primary'
                        : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-600 hover:border-primary'
                    }`}
                  >
                    {type === 'CGST_SGST' ? 'CGST + SGST' : 'IGST'}
                  </button>
                ))}
              </div>
            </div>

            {/* Order Discount */}
            <div className="mb-4">
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-1.5 block">
                Order Discount (%)
              </label>
              <input
                type="number"
                value={discountPercent}
                onChange={e => setDiscountPercent(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)))}
                className="w-full text-sm border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-transparent"
                min="0"
                max="100"
                step="0.5"
              />
            </div>

            {/* Totals */}
            <div className="space-y-2 py-3 border-t border-slate-100 dark:border-slate-700">
              <SummaryRow label="Subtotal" value={subtotal} />
              {discountPercent > 0 && (
                <SummaryRow label={`Discount (${discountPercent}%)`} value={-orderDiscount} />
              )}
              <SummaryRow label="Taxable Amount" value={taxableAmount} />
              {gstType === 'CGST_SGST' ? (
                <>
                  <SummaryRow label="CGST" value={taxAmount / 2} small />
                  <SummaryRow label="SGST" value={taxAmount / 2} small />
                </>
              ) : (
                <SummaryRow label="IGST" value={taxAmount} small />
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-100">Total Amount</span>
                <span className="text-xl font-bold text-primary">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
              <p className="text-xs text-slate-400 text-right mt-0.5">
                {items.reduce((s, i) => s + i.quantity, 0)} items
              </p>
            </div>

            {/* Action Buttons */}
            <div className="mt-4 space-y-2">
              <button
                onClick={() => handleSubmit(false)}
                disabled={createOrderMutation.isPending || !selectedCustomer || items.length === 0}
                className="w-full bg-primary text-white py-3 rounded-lg font-semibold text-sm
                         hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed
                         flex items-center justify-center gap-2 transition-colors"
              >
                {createOrderMutation.isPending ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <CheckCircle size={16} />
                )}
                Confirm Order
              </button>

              <button
                onClick={() => handleSubmit(true)}
                disabled={createOrderMutation.isPending || !selectedCustomer || items.length === 0}
                className="w-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300
                         py-2.5 rounded-lg font-medium text-sm hover:bg-slate-200 dark:hover:bg-slate-600
                         disabled:opacity-50 disabled:cursor-not-allowed
                         flex items-center justify-center gap-2 transition-colors"
              >
                <Save size={16} />
                Save as Draft
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}

function SummaryRow({ label, value, small = false }: { label: string; value: number; small?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${small ? 'text-xs text-slate-500' : 'text-sm text-slate-700 dark:text-slate-300'}`}>
      <span>{label}</span>
      <span className={value < 0 ? 'text-green-600' : ''}>
        {value < 0 ? '-' : ''}{formatCurrency(Math.abs(value))}
      </span>
    </div>
  )
}

