'use client'

import { useQuery } from '@tanstack/react-query'
import {
  TrendingUp, TrendingDown, ShoppingCart, Users,
  AlertTriangle, CreditCard, Package, FileText,
  ArrowUpRight, Clock, IndianRupee,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { dashboardApi } from '@/lib/api'
import { formatCurrency, formatShortAmount, formatDate, getStatusColor } from '@/lib/utils'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, BarChart, Bar,
} from 'recharts'
import Link from 'next/link'
import { useAuthStore } from '@/store/authStore'

export default function DashboardPage() {
  const { user, tenant, subscription } = useAuthStore()

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => dashboardApi.getData().then(r => r.data.data),
    refetchInterval: 60000, // Refresh every minute
  })

  if (isLoading) {
    return (
      <AppLayout title="Dashboard">
        <DashboardSkeleton />
      </AppLayout>
    )
  }

  const d = dashboard

  return (
    <AppLayout title="Dashboard">
      {/* Welcome Banner */}
      <div className="mb-6 p-4 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl text-white flex items-center justify-between">
        <div>
          <h2 className="font-semibold">
            Good morning, {user?.firstName}! 👋
          </h2>
          <p className="text-blue-100 text-sm">
            {tenant?.name} • {subscription?.plan} Plan
          </p>
        </div>
        <Link
          href="/orders/new"
          className="bg-white text-blue-600 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-50 transition-colors"
        >
          + New Order
        </Link>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Today's Sales"
          value={formatShortAmount(d?.summary?.todaySales?.amount || 0)}
          sub={`${d?.summary?.todaySales?.count || 0} invoices today`}
          icon={IndianRupee}
          color="blue"
        />
        <StatCard
          title="This Month"
          value={formatShortAmount(d?.summary?.monthSales?.amount || 0)}
          sub={`${d?.summary?.monthSales?.growth > 0 ? '↑' : '↓'} ${Math.abs(d?.summary?.monthSales?.growth || 0).toFixed(1)}% vs last month`}
          icon={TrendingUp}
          color={d?.summary?.monthSales?.growth >= 0 ? 'green' : 'red'}
          trend={d?.summary?.monthSales?.growth}
        />
        <StatCard
          title="Outstanding"
          value={formatShortAmount(d?.summary?.outstanding?.total || 0)}
          sub={`₹${formatShortAmount(d?.summary?.outstanding?.overdue || 0)} overdue`}
          icon={CreditCard}
          color="orange"
          alert={d?.summary?.outstanding?.overdue > 0}
        />
        <StatCard
          title="Pending Orders"
          value={String(d?.summary?.pendingOrders || 0)}
          sub="Awaiting dispatch"
          icon={Package}
          color="purple"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Sales Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-800 dark:text-slate-100">Sales Overview</h3>
            <span className="text-xs text-slate-500">Last 6 months</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={d?.salesChart || []}>
              <defs>
                <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`}
              />
              <Tooltip
                formatter={(v: number) => [formatCurrency(v), 'Revenue']}
                contentStyle={{
                  background: '#1e293b',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#3b82f6"
                strokeWidth={2}
                fill="url(#salesGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Top Products */}
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-800 dark:text-slate-100">Top Products</h3>
            <Link href="/products" className="text-xs text-primary hover:underline">View all</Link>
          </div>
          <div className="space-y-3">
            {d?.topProducts?.slice(0, 5).map((item: { productId: string; product: { name: string }; _sum: { quantity: number; totalAmount: number } }, idx: number) => (
              <div key={item.productId} className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-400 w-4">{idx + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                    {item.product?.name}
                  </p>
                  <p className="text-xs text-slate-400">{item._sum.quantity} pcs sold</p>
                </div>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {formatShortAmount(item._sum.totalAmount || 0)}
                </span>
              </div>
            )) || (
              <p className="text-sm text-slate-400 text-center py-4">No sales data yet</p>
            )}
          </div>
        </div>
      </div>

      {/* Low Stock & Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Low Stock Alerts */}
        {(d?.lowStockAlerts?.length || 0) > 0 && (
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-orange-200 dark:border-orange-800 p-5">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle size={18} className="text-orange-500" />
              <h3 className="font-semibold text-slate-800 dark:text-slate-100">
                Low Stock Alerts
              </h3>
              <span className="badge badge-warning">{d?.lowStockAlerts?.length}</span>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {d?.lowStockAlerts?.map((item: { variant_id: string; product_name: string; sku: string; size?: string; color?: string; total_qty: number }) => (
                <div
                  key={item.variant_id}
                  className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-700 last:border-0"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      {item.product_name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {item.sku}
                      {item.color && ` • ${item.color}`}
                      {item.size && ` • ${item.size}`}
                    </p>
                  </div>
                  <span className="badge badge-warning text-xs">
                    {item.total_qty} pcs
                  </span>
                </div>
              ))}
            </div>
            <Link
              href="/inventory?filter=lowstock"
              className="mt-3 block text-center text-xs text-primary hover:underline"
            >
              View all low stock →
            </Link>
          </div>
        )}

        {/* Recent Orders */}
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-800 dark:text-slate-100">Recent Orders</h3>
            <Link href="/orders" className="text-xs text-primary hover:underline">View all</Link>
          </div>
          <div className="space-y-2">
            {d?.recentOrders?.slice(0, 6).map((order: { id: string; orderNumber: string; customer: { name: string; businessName?: string }; totalAmount: number; status: string; orderDate: string }) => (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-700 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-700/50 -mx-2 px-2 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {order.customer?.businessName || order.customer?.name}
                  </p>
                  <p className="text-xs text-slate-400">
                    {order.orderNumber} • {formatDate(order.orderDate)}
                  </p>
                </div>
                <div className="text-right flex-shrink-0 ml-2">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {formatCurrency(order.totalAmount)}
                  </p>
                  <span className={`badge text-xs ${getStatusColor(order.status)}`}>
                    {order.status}
                  </span>
                </div>
              </Link>
            )) || (
              <p className="text-sm text-slate-400 text-center py-4">No orders yet</p>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  )
}

// ── Sub-components ────────────────────────────────────────────

interface StatCardProps {
  title: string
  value: string
  sub: string
  icon: React.ElementType
  color: 'blue' | 'green' | 'red' | 'orange' | 'purple'
  trend?: number
  alert?: boolean
}

const colorMap = {
  blue: 'text-blue-600 bg-blue-50',
  green: 'text-green-600 bg-green-50',
  red: 'text-red-600 bg-red-50',
  orange: 'text-orange-600 bg-orange-50',
  purple: 'text-purple-600 bg-purple-50',
}

function StatCard({ title, value, sub, icon: Icon, color, trend, alert }: StatCardProps) {
  return (
    <div className={`stat-card ${alert ? 'border-orange-200 dark:border-orange-800' : ''}`}>
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2.5 rounded-lg ${colorMap[color]}`}>
          <Icon size={18} />
        </div>
        {trend !== undefined && (
          <div className={`flex items-center gap-1 text-xs font-medium ${trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {Math.abs(trend).toFixed(1)}%
          </div>
        )}
      </div>
      <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">{value}</p>
      <p className="text-xs text-slate-500 mt-1">{sub}</p>
      <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-1">{title}</p>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-16 bg-slate-200 dark:bg-slate-700 rounded-xl" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-28 bg-slate-200 dark:bg-slate-700 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-64 bg-slate-200 dark:bg-slate-700 rounded-xl" />
        <div className="h-64 bg-slate-200 dark:bg-slate-700 rounded-xl" />
      </div>
    </div>
  )
}
