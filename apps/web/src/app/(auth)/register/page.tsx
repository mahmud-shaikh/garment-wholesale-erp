'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, Loader2, Shirt, CheckCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { authApi } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { INDIAN_STATES } from '@/lib/utils'

const registerSchema = z.object({
  businessName: z.string().min(2, 'Business name required'),
  firstName: z.string().min(1, 'First name required'),
  lastName: z.string().min(1, 'Last name required'),
  email: z.string().email('Invalid email'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter valid 10-digit mobile number'),
  password: z.string().min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Must contain uppercase letter')
    .regex(/[0-9]/, 'Must contain number'),
  state: z.string().optional(),
  city: z.string().optional(),
  gstin: z.string().optional(),
  plan: z.string().default('STARTER'),
})

type RegisterForm = z.infer<typeof registerSchema>

const PLANS = [
  {
    id: 'STARTER',
    name: 'Starter',
    price: '₹999/mo',
    features: ['GST Billing', 'Inventory', '1 User', 'Basic Reports'],
  },
  {
    id: 'GROWTH',
    name: 'Growth',
    price: '₹2499/mo',
    features: ['Everything in Starter', 'Party Ledger', 'WhatsApp', '5 Users'],
    popular: true,
  },
  {
    id: 'PRO',
    name: 'Pro',
    price: '₹4999/mo',
    features: ['Everything in Growth', 'Multi Warehouse', 'Analytics', '20 Users'],
  },
]

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState(1)
  const router = useRouter()
  const { setAuth } = useAuthStore()

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { plan: 'GROWTH' },
  })

  const selectedPlan = watch('plan')

  const onSubmit = async (data: RegisterForm) => {
    setLoading(true)
    try {
      const res = await authApi.register(data)
      const { accessToken, refreshToken, user, tenant, subscription } = res.data.data

      setAuth(user, tenant, subscription, accessToken, refreshToken)

      toast.success(`Welcome to Garment ERP! Your 14-day trial starts now. 🎉`)
      router.push('/dashboard')
    } catch (err: unknown) {
      const error = err as { response?: { data?: { error?: { message?: string } } } }
      toast.error(error?.response?.data?.error?.message || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
            <Shirt size={18} className="text-white" />
          </div>
          <span className="font-bold text-slate-800">Garment ERP</span>
        </div>
        <Link href="/login" className="text-sm text-slate-600 hover:text-primary transition-colors">
          Already have an account? Sign in →
        </Link>
      </header>

      <div className="flex-1 py-8 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-slate-900">Start Your Free Trial</h1>
            <p className="text-slate-500 mt-2">14 days free • No credit card required • Cancel anytime</p>
          </div>

          {/* Plan Selection */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            {PLANS.map(plan => (
              <button
                key={plan.id}
                type="button"
                onClick={() => setValue('plan', plan.id)}
                className={`relative p-4 rounded-xl border-2 text-left transition-all ${
                  selectedPlan === plan.id
                    ? 'border-primary bg-blue-50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-white text-xs font-bold px-3 py-0.5 rounded-full">
                    POPULAR
                  </div>
                )}
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-slate-800">{plan.name}</span>
                  {selectedPlan === plan.id && (
                    <CheckCircle size={18} className="text-primary" />
                  )}
                </div>
                <p className="text-xl font-bold text-primary mb-3">{plan.price}</p>
                <ul className="space-y-1">
                  {plan.features.map(f => (
                    <li key={f} className="text-xs text-slate-600 flex items-center gap-1.5">
                      <span className="text-green-500">✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
              </button>
            ))}
          </div>

          {/* Registration Form */}
          <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
            <h2 className="text-xl font-bold text-slate-800 mb-6">Create Your Account</h2>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              {/* Business Name */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Business Name *
                </label>
                <input
                  {...register('businessName')}
                  placeholder="Sharma Textiles, Patel Garments..."
                  className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                />
                {errors.businessName && (
                  <p className="text-red-500 text-xs mt-1">{errors.businessName.message}</p>
                )}
              </div>

              {/* Name */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    First Name *
                  </label>
                  <input
                    {...register('firstName')}
                    placeholder="Rajesh"
                    className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                  {errors.firstName && (
                    <p className="text-red-500 text-xs mt-1">{errors.firstName.message}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Last Name *
                  </label>
                  <input
                    {...register('lastName')}
                    placeholder="Sharma"
                    className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>
              </div>

              {/* Email & Phone */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Email *
                  </label>
                  <input
                    {...register('email')}
                    type="email"
                    placeholder="you@business.com"
                    className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                  {errors.email && (
                    <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Mobile Number *
                  </label>
                  <div className="flex">
                    <span className="px-3 py-2.5 border border-r-0 border-slate-300 rounded-l-lg text-sm text-slate-500 bg-slate-50">
                      +91
                    </span>
                    <input
                      {...register('phone')}
                      type="tel"
                      placeholder="9876543210"
                      maxLength={10}
                      className="flex-1 px-3 py-2.5 border border-slate-300 rounded-r-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                    />
                  </div>
                  {errors.phone && (
                    <p className="text-red-500 text-xs mt-1">{errors.phone.message}</p>
                  )}
                </div>
              </div>

              {/* State & City */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    State
                  </label>
                  <select
                    {...register('state')}
                    className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white"
                  >
                    <option value="">Select State</option>
                    {INDIAN_STATES.map(s => (
                      <option key={s.code} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    City
                  </label>
                  <input
                    {...register('city')}
                    placeholder="Surat, Mumbai, Jaipur..."
                    className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>
              </div>

              {/* GSTIN (optional) */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  GSTIN (Optional)
                </label>
                <input
                  {...register('gstin')}
                  placeholder="27AABCU9603R1ZX"
                  className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary uppercase"
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Password *
                </label>
                <div className="relative">
                  <input
                    {...register('password')}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Minimum 8 chars, 1 uppercase, 1 number"
                    className="w-full px-4 py-2.5 pr-10 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-white py-3 rounded-lg font-semibold text-sm
                         hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed
                         flex items-center justify-center gap-2 transition-colors"
              >
                {loading ? (
                  <><Loader2 size={16} className="animate-spin" /> Creating account...</>
                ) : (
                  `Start Free Trial — ${PLANS.find(p => p.id === selectedPlan)?.name} Plan`
                )}
              </button>

              <p className="text-center text-xs text-slate-400">
                By registering, you agree to our{' '}
                <a href="#" className="text-primary hover:underline">Terms</a> and{' '}
                <a href="#" className="text-primary hover:underline">Privacy Policy</a>
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
