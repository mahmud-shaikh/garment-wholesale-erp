'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Package, AlertTriangle, ArrowUpDown, Plus,
  Minus, ArrowLeftRight, Search, Filter,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { inventoryApi, warehousesApi } from '@/lib/api'
import { formatCurrency } from '@/lib/utils'
import toast from 'react-hot-toast'

export default function InventoryPage() {
  const [warehouseId, setWarehouseId] = useState('')
  const [search, setSearch] = useState('')
  const [showLowStock, setShowLowStock] = useState(false)
  const [adjustModal, setAdjustModal] = useState<{
    variantId: string; productName: string; sku: string; currentQty: number
  } | null>(null)

  const queryClient = useQueryClient()

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesApi.list().then(r => r.data.data),
  })

  const { data: stockData, isLoading } = useQuery({
    queryKey: ['stock', warehouseId, showLowStock],
    queryFn: () => inventoryApi.getStock({
      warehouseId: warehouseId || undefined,
      lowStock: showLowStock ? 'true' : undefined,
    }).then(r => r.data.data),
  })

  const adjustMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => inventoryApi.adjust(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock'] })
      toast.success('Stock adjusted successfully')
      setAdjustModal(null)
    },
    onError: (err: unknown) => {
      const error = err as { response?: { data?: { error?: { message?: string } } } }
      toast.error(error?.response?.data?.error?.message || 'Adjustment failed')
    },
  })

  const stock = stockData || []

  const filteredStock = search
    ? stock.filter((s: { variant: { product: { name: string; sku: string }; sku: string; size?: string; color?: string } }) =>
        s.variant.product.name.toLowerCase().includes(search.toLowerCase()) ||
        s.variant.sku.toLowerCase().includes(search.toLowerCase()) ||
        s.variant.size?.toLowerCase().includes(search.toLowerCase()) ||
        s.variant.color?.toLowerCase().includes(search.toLowerCase())
      )
    : stock

  const totalValue = stock.reduce((sum: number, s: { quantity: number; variant: { wholesalePrice?: number; product: { wholesalePrice: number } } }) => {
    const price = s.variant.wholesalePrice || s.variant.product.wholesalePrice
    return sum + (s.quantity * price)
  }, 0)

  const lowStockCount = stock.filter((s: { quantity: number; variant: { product: { lowStockAlert: number } } }) =>
    s.quantity <= s.variant.product.lowStockAlert
  ).length

  return (
    <AppLayout title="Inventory">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventory</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {stock.length} variants •{' '}
            Stock Value: <strong>{formatCurrency(totalValue)}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            className="bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-50 flex items-center gap-2 transition-colors"
          >
            <ArrowUpDown size={15} />
            Opening Stock
          </button>
          <button
            className="bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-50 flex items-center gap-2 transition-colors"
          >
            <ArrowLeftRight size={15} />
            Transfer
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <SummaryCard
          label="Total Variants"
          value={String(stock.length)}
          icon={Package}
          color="blue"
        />
        <SummaryCard
          label="Stock Value"
          value={formatCurrency(totalValue)}
          icon={Package}
          color="green"
        />
        <SummaryCard
          label="Low Stock"
          value={String(lowStockCount)}
          icon={AlertTriangle}
          color={lowStockCount > 0 ? 'orange' : 'green'}
        />
        <SummaryCard
          label="Warehouses"
          value={String(warehouses?.length || 0)}
          icon={Package}
          color="purple"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 flex-1 min-w-48">
          <Search size={15} className="text-slate-400" />
          <input
            type="text"
            placeholder="Search product, SKU, color, size..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="outline-none text-sm bg-transparent w-full placeholder:text-slate-400"
          />
        </div>

        {warehouses && warehouses.length > 1 && (
          <select
            value={warehouseId}
            onChange={e => setWarehouseId(e.target.value)}
            className="border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-800 outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">All Warehouses</option>
            {warehouses.map((w: { id: string; name: string }) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        )}

        <button
          onClick={() => setShowLowStock(!showLowStock)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
            showLowStock
              ? 'bg-orange-50 border-orange-300 text-orange-700'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle size={14} />
          Low Stock Only
        </button>
      </div>

      {/* Stock Table */}
      {isLoading ? (
        <div className="space-y-2">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-14 bg-slate-200 dark:bg-slate-700 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Color</th>
                  <th>Size</th>
                  <th>Warehouse</th>
                  <th className="text-right">In Stock</th>
                  <th className="text-right">Reserved</th>
                  <th className="text-right">Available</th>
                  <th className="text-right">Value</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredStock.map((item: {
                  id: string
                  quantity: number
                  reservedQty: number
                  warehouse: { id: string; name: string }
                  variant: {
                    id: string
                    sku: string
                    size?: string
                    color?: string
                    colorCode?: string
                    wholesalePrice?: number
                    product: {
                      id: string
                      name: string
                      sku: string
                      wholesalePrice: number
                      lowStockAlert: number
                    }
                  }
                }) => {
                  const available = item.quantity - item.reservedQty
                  const isLow = item.quantity <= item.variant.product.lowStockAlert
                  const price = item.variant.wholesalePrice || item.variant.product.wholesalePrice
                  const value = item.quantity * price

                  return (
                    <tr key={item.id} className={isLow ? 'bg-orange-50/50 dark:bg-orange-900/10' : ''}>
                      <td>
                        <div>
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {item.variant.product.name}
                          </p>
                          <p className="text-xs text-slate-400">{item.variant.product.sku}</p>
                        </div>
                      </td>
                      <td className="font-mono text-xs text-slate-600 dark:text-slate-400">
                        {item.variant.sku}
                      </td>
                      <td>
                        {item.variant.color ? (
                          <div className="flex items-center gap-1.5">
                            <div
                              className="w-3.5 h-3.5 rounded-full border border-slate-200 dark:border-slate-700"
                              style={{ backgroundColor: item.variant.colorCode || item.variant.color.toLowerCase() }}
                            />
                            <span className="text-sm">{item.variant.color}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-sm">—</span>
                        )}
                      </td>
                      <td>
                        {item.variant.size ? (
                          <span className="badge badge-info">{item.variant.size}</span>
                        ) : (
                          <span className="text-slate-400 text-sm">—</span>
                        )}
                      </td>
                      <td className="text-sm text-slate-600 dark:text-slate-400">
                        {item.warehouse.name}
                      </td>
                      <td className="text-right">
                        <span className={`font-semibold text-sm ${isLow ? 'text-orange-600' : 'text-slate-700 dark:text-slate-300'}`}>
                          {item.quantity}
                          {isLow && <AlertTriangle size={12} className="inline ml-1 text-orange-500" />}
                        </span>
                      </td>
                      <td className="text-right text-sm text-slate-500">{item.reservedQty}</td>
                      <td className="text-right">
                        <span className={`font-semibold text-sm ${available <= 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {available}
                        </span>
                      </td>
                      <td className="text-right text-sm font-medium text-slate-700 dark:text-slate-300">
                        {formatCurrency(value)}
                      </td>
                      <td>
                        <button
                          onClick={() => setAdjustModal({
                            variantId: item.variant.id,
                            productName: item.variant.product.name,
                            sku: item.variant.sku,
                            currentQty: item.quantity,
                          })}
                          className="text-xs text-primary hover:underline"
                        >
                          Adjust
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {filteredStock.length === 0 && (
              <div className="py-12 text-center text-slate-400">
                <Package size={32} className="mx-auto mb-2 opacity-40" />
                <p>No stock records found</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Adjust Modal */}
      {adjustModal && (
        <AdjustModal
          item={adjustModal}
          warehouses={warehouses || []}
          onClose={() => setAdjustModal(null)}
          onSubmit={(data) => adjustMutation.mutate(data)}
          loading={adjustMutation.isPending}
        />
      )}
    </AppLayout>
  )
}

function SummaryCard({
  label, value, icon: Icon, color,
}: { label: string; value: string; icon: React.ElementType; color: string }) {
  const colors: Record<string, string> = {
    blue: 'text-blue-600 bg-blue-50',
    green: 'text-green-600 bg-green-50',
    orange: 'text-orange-600 bg-orange-50',
    purple: 'text-purple-600 bg-purple-50',
  }
  return (
    <div className="stat-card">
      <div className={`p-2.5 rounded-lg w-fit ${colors[color]} mb-3`}>
        <Icon size={18} />
      </div>
      <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{value}</p>
      <p className="text-xs text-slate-500 mt-1">{label}</p>
    </div>
  )
}

function AdjustModal({
  item, warehouses, onClose, onSubmit, loading,
}: {
  item: { variantId: string; productName: string; sku: string; currentQty: number }
  warehouses: Array<{ id: string; name: string }>
  onClose: () => void
  onSubmit: (data: Record<string, unknown>) => void
  loading: boolean
}) {
  const [type, setType] = useState<'ADD' | 'SUBTRACT'>('ADD')
  const [quantity, setQuantity] = useState(1)
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || '')
  const [notes, setNotes] = useState('')

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl w-full max-w-md p-6">
        <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1">Adjust Stock</h3>
        <p className="text-sm text-slate-500 mb-4">{item.productName} — {item.sku}</p>

        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 block">
              Adjustment Type
            </label>
            <div className="flex gap-2">
              {(['ADD', 'SUBTRACT'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors flex items-center justify-center gap-1.5 ${
                    type === t
                      ? t === 'ADD' ? 'bg-green-50 border-green-300 text-green-700' : 'bg-red-50 border-red-300 text-red-700'
                      : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t === 'ADD' ? <Plus size={14} /> : <Minus size={14} />}
                  {t === 'ADD' ? 'Add Stock' : 'Remove Stock'}
                </button>
              ))}
            </div>
          </div>

          {warehouses.length > 1 && (
            <div>
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">
                Warehouse
              </label>
              <select
                value={warehouseId}
                onChange={e => setWarehouseId(e.target.value)}
                className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary bg-white dark:bg-slate-700"
              >
                {warehouses.map(w => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">
              Quantity (Current: {item.currentQty})
            </label>
            <input
              type="number"
              value={quantity}
              onChange={e => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary bg-white dark:bg-slate-700"
              min="1"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">
              Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Reason for adjustment..."
              className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary bg-white dark:bg-slate-700"
            />
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onSubmit({
              warehouseId,
              variantId: item.variantId,
              type,
              quantity,
              notes,
            })}
            disabled={loading}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
              type === 'ADD' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {loading ? 'Saving...' : `${type === 'ADD' ? 'Add' : 'Remove'} ${quantity} pcs`}
          </button>
        </div>
      </div>
    </div>
  )
}
