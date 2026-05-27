import { useAuthStore } from '@/store/authStore'

/**
 * Hook to check if a feature is available in the current plan
 *
 * Usage:
 * const canUseWhatsApp = useFeature('whatsapp_catalog')
 * const canUseMultiWH = useFeature('multi_warehouse')
 */
export function useFeature(featureKey: string): boolean {
  const { hasFeature } = useAuthStore()
  return hasFeature(featureKey)
}

/**
 * Hook to check user role
 */
export function useRole(...roles: string[]): boolean {
  const { hasRole } = useAuthStore()
  return hasRole(...roles)
}

/**
 * Feature constants
 */
export const FEATURES = {
  GST_BILLING: 'gst_billing',
  BASIC_INVENTORY: 'basic_inventory',
  PRODUCT_MANAGEMENT: 'product_management',
  CUSTOMER_MANAGEMENT: 'customer_management',
  BASIC_REPORTS: 'basic_reports',
  PDF_INVOICES: 'pdf_invoices',
  PARTY_LEDGER: 'party_ledger',
  OUTSTANDING_TRACKING: 'outstanding_tracking',
  WHATSAPP_CATALOG: 'whatsapp_catalog',
  BARCODE_SUPPORT: 'barcode_support',
  MULTIPLE_USERS: 'multiple_users',
  WHOLESALE_ORDERS: 'wholesale_orders',
  SALES_REPORTS: 'sales_reports',
  RATE_CARDS: 'rate_cards',
  PAYMENT_TRACKING: 'payment_tracking',
  MULTI_WAREHOUSE: 'multi_warehouse',
  ADVANCED_ANALYTICS: 'advanced_analytics',
  API_ACCESS: 'api_access',
  MULTI_BRANCH: 'multi_branch',
  STAFF_MANAGEMENT: 'staff_management',
  ADVANCED_REPORTS: 'advanced_reports',
  ROLE_PERMISSIONS: 'role_permissions',
  PURCHASE_MANAGEMENT: 'purchase_management',
  STOCK_TRANSFER: 'stock_transfer',
} as const
