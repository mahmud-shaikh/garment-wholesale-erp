'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard, Package, Warehouse, Users, ShoppingCart,
  FileText, CreditCard, BarChart3, Settings, LogOut,
  Shirt, MessageCircle, Tag, ChevronRight, Building2,
  AlertTriangle, Shield,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { authApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

interface NavItem {
  label: string
  href: string
  icon: React.ElementType
  badge?: string
  requiredFeature?: string
  requiredRole?: string[]
  children?: NavItem[]
}

const navItems: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'Orders',
    href: '/orders',
    icon: ShoppingCart,
    requiredFeature: 'wholesale_orders',
  },
  {
    label: 'Invoices',
    href: '/billing',
    icon: FileText,
    requiredFeature: 'gst_billing',
  },
  {
    label: 'Products',
    href: '/products',
    icon: Shirt,
  },
  {
    label: 'Inventory',
    href: '/inventory',
    icon: Package,
  },
  {
    label: 'Customers',
    href: '/customers',
    icon: Users,
  },
  {
    label: 'Payments',
    href: '/billing/payments',
    icon: CreditCard,
    requiredFeature: 'payment_tracking',
  },
  {
    label: 'WhatsApp',
    href: '/whatsapp',
    icon: MessageCircle,
    requiredFeature: 'whatsapp_catalog',
  },
  {
    label: 'Warehouses',
    href: '/warehouses',
    icon: Warehouse,
    requiredFeature: 'multi_warehouse',
  },
  {
    label: 'Reports',
    href: '/reports',
    icon: BarChart3,
    requiredFeature: 'basic_reports',
  },
  {
    label: 'Rate Cards',
    href: '/settings/rate-cards',
    icon: Tag,
    requiredFeature: 'rate_cards',
  },
]

const bottomItems: NavItem[] = [
  {
    label: 'Settings',
    href: '/settings',
    icon: Settings,
  },
  {
    label: 'Subscription',
    href: '/billing/subscription',
    icon: CreditCard,
  },
]

export function Sidebar() {
  const pathname = usePathname()
  const { user, tenant, subscription, hasFeature, logout } = useAuthStore()

  const handleLogout = async () => {
    try {
      await authApi.logout()
    } catch {
      // Ignore error
    } finally {
      logout()
      window.location.href = '/login'
    }
  }

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard'
    return pathname.startsWith(href)
  }

  const visibleItems = navItems.filter(item => {
    if (item.requiredFeature && !hasFeature(item.requiredFeature)) return false
    return true
  })

  return (
    <aside className="sidebar flex flex-col">
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-white/10">
        <div className="w-9 h-9 bg-primary rounded-lg flex items-center justify-center flex-shrink-0">
          <Shirt size={20} className="text-white" />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-white text-sm leading-tight truncate">
            {tenant?.name || 'Garment ERP'}
          </p>
          <p className="text-xs text-slate-400 truncate">
            {subscription?.plan || 'TRIAL'}
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-3 overflow-y-auto">
        <div className="space-y-0.5">
          {visibleItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn('sidebar-link', isActive(item.href) && 'active')}
            >
              <item.icon size={18} className="flex-shrink-0" />
              <span className="flex-1">{item.label}</span>
              {item.badge && (
                <span className="bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5 min-w-[1.2rem] text-center">
                  {item.badge}
                </span>
              )}
            </Link>
          ))}
        </div>

        {/* Admin section */}
        {user?.role === 'SUPER_ADMIN' && (
          <>
            <div className="mt-4 mb-2 px-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Super Admin
              </p>
            </div>
            <Link
              href="/admin"
              className={cn('sidebar-link', isActive('/admin') && 'active')}
            >
              <Shield size={18} />
              <span>Admin Panel</span>
            </Link>
          </>
        )}
      </nav>

      {/* Bottom */}
      <div className="border-t border-white/10 py-3 space-y-0.5">
        {bottomItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn('sidebar-link', isActive(item.href) && 'active')}
          >
            <item.icon size={18} />
            <span>{item.label}</span>
          </Link>
        ))}

        {/* User info */}
        <div className="px-4 pt-2 pb-1">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-xs text-slate-400 truncate">{user?.role}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 w-full text-left px-2 py-2 rounded-lg
                     text-sm text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
