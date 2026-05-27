'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Loader2, Shirt } from 'lucide-react'
import toast from 'react-hot-toast'
import { authApi } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

type LoginForm = z.infer<typeof loginSchema>

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  const { setAuth } = useAuthStore()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) })

  const onSubmit = async (data: LoginForm) => {
    setLoading(true)
    try {
      const res = await authApi.login(data)
      const { accessToken, refreshToken, user, tenant, subscription } = res.data.data

      setAuth(user, tenant, subscription, accessToken, refreshToken)

      toast.success(`Welcome back, ${user.firstName}! 👋`)

      const redirect = searchParams.get('redirect') || '/dashboard'
      router.push(redirect)
    } catch (err: unknown) {
      const error = err as { response?: { data?: { error?: { message?: string } } } }
      toast.error(error?.response?.data?.error?.message || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Left - Branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900 text-white flex-col justify-between p-12">
        <div>
          <div className="flex items-center gap-3 mb-12">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <Shirt size={24} />
            </div>
            <span className="text-xl font-bold">Garment ERP</span>
          </div>

          <h1 className="text-4xl font-bold mb-4 leading-tight">
            India&apos;s #1 SaaS for<br />Garment Wholesalers
          </h1>
          <p className="text-blue-200 text-lg mb-8">
            GST billing, inventory tracking, WhatsApp orders — everything your wholesale business needs.
          </p>

          <div className="space-y-4">
            {[
              '✅ Fast GST Invoice Generation',
              '✅ Size × Color Inventory Matrix',
              '✅ WhatsApp Catalog & Reminders',
              '✅ Party Ledger & Outstanding',
              '✅ Multi-warehouse Management',
            ].map((feature) => (
              <p key={feature} className="text-blue-100 text-sm flex items-center gap-2">
                {feature}
              </p>
            ))}
          </div>
        </div>

        <div className="text-sm text-blue-300">
          Trusted by 5000+ garment businesses across Surat, Mumbai, Jaipur & Delhi
        </div>
      </div>

      {/* Right - Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-50">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <Shirt size={18} className="text-white" />
            </div>
            <span className="font-bold text-slate-800">Garment ERP</span>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
            <h2 className="text-2xl font-bold text-slate-900 mb-1">Welcome back</h2>
            <p className="text-slate-500 text-sm mb-6">
              Sign in to your business account
            </p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  {...register('email')}
                  type="email"
                  placeholder="you@yourbusiness.com"
                  className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm
                           focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary
                           placeholder:text-slate-400"
                  autoComplete="email"
                />
                {errors.email && (
                  <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    {...register('password')}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    className="w-full px-4 py-2.5 pr-10 border border-slate-300 rounded-lg text-sm
                             focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary
                             placeholder:text-slate-400"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>
                )}
              </div>

              <div className="flex items-center justify-end">
                <Link
                  href="/forgot-password"
                  className="text-sm text-primary hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-white py-2.5 rounded-lg font-semibold text-sm
                         hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed
                         transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Signing in...
                  </>
                ) : (
                  'Sign In'
                )}
              </button>
            </form>

            <div className="mt-4 pt-4 border-t border-slate-100 text-center">
              <p className="text-sm text-slate-600">
                Don&apos;t have an account?{' '}
                <Link href="/register" className="text-primary font-medium hover:underline">
                  Start free trial →
                </Link>
              </p>
            </div>

            {/* Demo credentials */}
            <div className="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <p className="text-xs font-semibold text-blue-700 mb-1">Demo Credentials:</p>
              <p className="text-xs text-blue-600">Email: admin@demo.com</p>
              <p className="text-xs text-blue-600">Password: Admin@123</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
