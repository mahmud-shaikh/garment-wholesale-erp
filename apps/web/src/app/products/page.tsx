'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus, Search, Filter, MoreVertical, Edit, Trash2,
  Package, Image as ImageIcon, BarChart2,
} from 'lucide-react'
import Link from 'next/link'
import { AppLayout } from '@/components/layout/AppLayout'
import { productsApi } from '@/lib/api'
import { formatCurrency, getStatusColor } from '@/lib/utils'
import toast from 'react-hot-toast'

export default function ProductsPage() {
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [status, setStatus] = useState('ACTIVE')
  const [page, setPage] = useState(1)
  const queryClient = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['products', search, categoryId, status, page],
    queryFn: () => productsApi.list({ search, categoryId, status, page, limit: 20 }).then(r => r.data),
  })

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => productsApi.getCategories().then(r => r.data.data),
  })

  const deleteMutation = useMutation({
    mutationFn: productsApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success('Product archived')
    },
  })

  const products = data?.data || []
  const pagination = data?.pagination

  return (
    <AppLayout title="Products">
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Products</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {pagination?.total || 0} products in your catalog
          </p>
        </div>
        <Link
          href="/products/new"
          className="bg-primary text-white px-4 py-2.5 rounded-lg text-sm font-semibold
                   hover:bg-primary/90 transition-colors flex items-center gap-2"
        >
          <Plus size={16} />
          Add Product
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 flex-1 min-w-48">
          <Search size={15} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="outline-none text-sm bg-transparent w-full placeholder:text-slate-400"
          />
        </div>

        <select
          value={categoryId}
          onChange={e => { setCategoryId(e.target.value); setPage(1) }}
          className="border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">All Categories</option>
          {categories?.map((c: { id: string; name: string }) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <select
          value={status}
          onChange={e => { setStatus(e.target.value); setPage(1) }}
          className="border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="DRAFT">Draft</option>
        </select>
      </div>

      {/* Products Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-64 bg-slate-200 dark:bg-slate-700 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Package size={48} className="mx-auto mb-3 opacity-40" />
          <p className="text-base font-medium">No products found</p>
          <p className="text-sm mt-1">Add your first product to get started</p>
          <Link
            href="/products/new"
            className="mt-4 inline-flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <Plus size={15} />
            Add Product
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {products.map((product: {
              id: string
              name: string
              sku: string
              wholesalePrice: number
              mrp?: number
              status: string
              totalStock: number
              lowStockAlert: number
              images?: string[]
              category?: { name: string }
              brand?: { name: string }
              _count: { variants: number }
              variants: Array<{ id: string; size?: string; color?: string }>
            }) => (
              <Link
                key={product.id}
                href={`/products/${product.id}`}
                className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden hover:shadow-md transition-shadow group"
              >
                {/* Product Image */}
                <div className="aspect-square bg-slate-100 dark:bg-slate-700 relative overflow-hidden">
                  {product.images?.[0] ? (
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ImageIcon size={32} className="text-slate-300 dark:text-slate-600" />
                    </div>
                  )}

                  {/* Status badge */}
                  <div className="absolute top-2 left-2">
                    <span className={`badge ${getStatusColor(product.status)}`}>
                      {product.status}
                    </span>
                  </div>

                  {/* Low stock warning */}
                  {product.totalStock <= product.lowStockAlert && product.totalStock > 0 && (
                    <div className="absolute top-2 right-2">
                      <span className="badge badge-warning">Low</span>
                    </div>
                  )}
                  {product.totalStock === 0 && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                      <span className="text-white text-sm font-semibold">Out of Stock</span>
                    </div>
                  )}
                </div>

                {/* Product Info */}
                <div className="p-3">
                  {product.category && (
                    <p className="text-xs text-slate-400 mb-0.5">{product.category.name}</p>
                  )}
                  <h3 className="font-semibold text-sm text-slate-800 dark:text-slate-200 leading-tight truncate">
                    {product.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">{product.sku}</p>

                  <div className="flex items-center justify-between mt-2">
                    <div>
                      <p className="font-bold text-primary">{formatCurrency(product.wholesalePrice)}</p>
                      {product.mrp && product.mrp > product.wholesalePrice && (
                        <p className="text-xs text-slate-400 line-through">
                          {formatCurrency(product.mrp)}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">
                        {product._count.variants} variants
                      </p>
                      <p className={`text-xs font-medium ${product.totalStock <= product.lowStockAlert ? 'text-orange-500' : 'text-green-600'}`}>
                        {product.totalStock} in stock
                      </p>
                    </div>
                  </div>

                  {/* Color dots */}
                  {product.variants.filter(v => v.color).length > 0 && (
                    <div className="flex gap-1 mt-2 flex-wrap">
                      {Array.from(new Set(product.variants.filter(v => v.color).map(v => v.color))).slice(0, 6).map((color) => (
                        <div
                          key={color}
                          className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600"
                          title={color || undefined}
                          style={{ backgroundColor: color?.toLowerCase() }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={!pagination.hasPrev}
                className="px-4 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Previous
              </button>
              <span className="text-sm text-slate-600 dark:text-slate-400">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setPage(p => p + 1)}
                disabled={!pagination.hasNext}
                className="px-4 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </AppLayout>
  )
}
