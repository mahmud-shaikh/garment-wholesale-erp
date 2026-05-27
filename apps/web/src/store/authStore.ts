import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import Cookies from 'js-cookie'

export interface AuthUser {
  id: string
  tenantId: string
  email: string
  role: string
  firstName: string
  lastName: string
}

export interface AuthTenant {
  id: string
  name: string
  slug: string
  logo?: string
}

export interface AuthSubscription {
  plan: string
  status: string
  currentPeriodEnd: string
  features: string[]
}

interface AuthState {
  user: AuthUser | null
  tenant: AuthTenant | null
  subscription: AuthSubscription | null
  isAuthenticated: boolean

  // Actions
  setAuth: (user: AuthUser, tenant: AuthTenant, subscription: AuthSubscription | null, accessToken: string, refreshToken: string) => void
  logout: () => void
  updateUser: (user: Partial<AuthUser>) => void
  updateTenant: (tenant: Partial<AuthTenant>) => void
  hasFeature: (feature: string) => boolean
  hasRole: (...roles: string[]) => boolean
  isOwnerOrManager: () => boolean
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      tenant: null,
      subscription: null,
      isAuthenticated: false,

      setAuth: (user, tenant, subscription, accessToken, refreshToken) => {
        Cookies.set('access_token', accessToken, { expires: 1, sameSite: 'strict' })
        Cookies.set('refresh_token', refreshToken, { expires: 7, sameSite: 'strict' })

        set({ user, tenant, subscription, isAuthenticated: true })
      },

      logout: () => {
        Cookies.remove('access_token')
        Cookies.remove('refresh_token')
        set({ user: null, tenant: null, subscription: null, isAuthenticated: false })
      },

      updateUser: (updates) => {
        set(state => ({
          user: state.user ? { ...state.user, ...updates } : null,
        }))
      },

      updateTenant: (updates) => {
        set(state => ({
          tenant: state.tenant ? { ...state.tenant, ...updates } : null,
        }))
      },

      hasFeature: (feature: string) => {
        const { subscription } = get()
        if (!subscription) return false
        const features = subscription.features as string[]
        return features.includes('*') || features.includes(feature)
      },

      hasRole: (...roles: string[]) => {
        const { user } = get()
        if (!user) return false
        return roles.includes(user.role)
      },

      isOwnerOrManager: () => {
        const { user } = get()
        if (!user) return false
        return ['OWNER', 'MANAGER', 'SUPER_ADMIN'].includes(user.role)
      },
    }),
    {
      name: 'garment-erp-auth',
      partialize: (state) => ({
        user: state.user,
        tenant: state.tenant,
        subscription: state.subscription,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)
