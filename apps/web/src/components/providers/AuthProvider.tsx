'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'

const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/pricing']

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    const isPublicPath = PUBLIC_PATHS.some(p => pathname.startsWith(p))

    if (!isAuthenticated && !isPublicPath) {
      router.push(`/login?redirect=${encodeURIComponent(pathname)}`)
    }

    if (isAuthenticated && isPublicPath) {
      router.push('/dashboard')
    }
  }, [isAuthenticated, pathname, router])

  return <>{children}</>
}
