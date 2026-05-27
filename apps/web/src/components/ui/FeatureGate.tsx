'use client'

import { useFeature } from '@/hooks/useFeature'
import Link from 'next/link'
import { Lock } from 'lucide-react'

interface FeatureGateProps {
  feature: string
  children: React.ReactNode
  fallback?: React.ReactNode
  showUpgrade?: boolean
}

/**
 * Wraps content that requires a specific subscription feature.
 * Shows upgrade prompt if feature not available.
 */
export function FeatureGate({
  feature,
  children,
  fallback,
  showUpgrade = true,
}: FeatureGateProps) {
  const hasFeature = useFeature(feature)

  if (hasFeature) {
    return <>{children}</>
  }

  if (fallback) {
    return <>{fallback}</>
  }

  if (!showUpgrade) {
    return null
  }

  return (
    <div className="relative rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 p-8 text-center">
      <div className="absolute inset-0 bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm rounded-xl" />
      <div className="relative z-10">
        <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-3">
          <Lock size={20} className="text-primary" />
        </div>
        <h3 className="font-semibold text-slate-800 dark:text-slate-100 mb-1">
          Feature Locked
        </h3>
        <p className="text-sm text-slate-500 mb-4">
          Upgrade your plan to access this feature.
        </p>
        <Link
          href="/billing/subscription"
          className="inline-flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          Upgrade Plan →
        </Link>
      </div>
    </div>
  )
}
