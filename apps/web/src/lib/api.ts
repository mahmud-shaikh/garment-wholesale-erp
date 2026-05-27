import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios'
import Cookies from 'js-cookie'
import toast from 'react-hot-toast'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'

export const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
})

// ── Request Interceptor ───────────────────────────────────────
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = Cookies.get('access_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// ── Response Interceptor ──────────────────────────────────────
let isRefreshing = false
let failedQueue: Array<{
  resolve: (value: unknown) => void
  reject: (reason?: unknown) => void
}> = []

const processQueue = (error: Error | null, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error)
    } else {
      prom.resolve(token)
    }
  })
  failedQueue = []
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ error: { message: string; code?: string } }>) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }

    // Token expired - try refresh
    if (
      error.response?.status === 401 &&
      error.response?.data?.error?.code === 'TOKEN_EXPIRED' &&
      !originalRequest._retry
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`
            return api(originalRequest)
          })
          .catch((err) => Promise.reject(err))
      }

      originalRequest._retry = true
      isRefreshing = true

      const refreshToken = Cookies.get('refresh_token')

      try {
        const { data } = await axios.post(`${API_URL}/auth/refresh-token`, {
          refreshToken,
        })

        Cookies.set('access_token', data.data.accessToken, { expires: 1 })
        Cookies.set('refresh_token', data.data.refreshToken, { expires: 7 })

        processQueue(null, data.data.accessToken)
        originalRequest.headers.Authorization = `Bearer ${data.data.accessToken}`

        return api(originalRequest)
      } catch (refreshError) {
        processQueue(refreshError as Error, null)
        Cookies.remove('access_token')
        Cookies.remove('refresh_token')
        window.location.href = '/login'
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }

    // Subscription required
    if (error.response?.data?.error?.code === 'SUBSCRIPTION_REQUIRED') {
      window.location.href = '/billing?required=true'
    }

    // Feature restricted
    if (error.response?.data?.error?.code === 'FEATURE_RESTRICTED') {
      toast.error('This feature requires a higher plan. Please upgrade.')
    }

    return Promise.reject(error)
  }
)

// ── API Methods ───────────────────────────────────────────────
export const authApi = {
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  register: (data: Record<string, unknown>) =>
    api.post('/auth/register', data),
  logout: () => api.post('/auth/logout'),
  refreshToken: (token: string) =>
    api.post('/auth/refresh-token', { refreshToken: token }),
  forgotPassword: (email: string) =>
    api.post('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) =>
    api.post('/auth/reset-password', { token, password }),
  getProfile: () => api.get('/auth/profile'),
}

export const dashboardApi = {
  getData: () => api.get('/dashboard'),
  getOutstanding: () => api.get('/dashboard/outstanding'),
}

export const productsApi = {
  list: (params?: Record<string, unknown>) => api.get('/products', { params }),
  search: (q: string) => api.get('/products/search', { params: { q } }),
  get: (id: string) => api.get(`/products/${id}`),
  create: (data: Record<string, unknown>) => api.post('/products', data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/products/${id}`, data),
  delete: (id: string) => api.delete(`/products/${id}`),
  addVariants: (id: string, data: Record<string, unknown>) =>
    api.post(`/products/${id}/variants`, data),
  getCategories: () => api.get('/products/categories'),
  getBrands: () => api.get('/products/brands'),
}

export const customersApi = {
  list: (params?: Record<string, unknown>) => api.get('/customers', { params }),
  get: (id: string) => api.get(`/customers/${id}`),
  getLedger: (id: string, params?: Record<string, unknown>) =>
    api.get(`/customers/${id}/ledger`, { params }),
  create: (data: Record<string, unknown>) => api.post('/customers', data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/customers/${id}`, data),
  delete: (id: string) => api.delete(`/customers/${id}`),
}

export const ordersApi = {
  list: (params?: Record<string, unknown>) => api.get('/orders', { params }),
  get: (id: string) => api.get(`/orders/${id}`),
  create: (data: Record<string, unknown>) => api.post('/orders', data),
  confirm: (id: string) => api.patch(`/orders/${id}/confirm`),
  cancel: (id: string, reason?: string) => api.patch(`/orders/${id}/cancel`, { reason }),
  dispatch: (id: string, trackingNumber?: string) =>
    api.patch(`/orders/${id}/dispatch`, { trackingNumber }),
}

export const invoicesApi = {
  list: (params?: Record<string, unknown>) => api.get('/invoices', { params }),
  get: (id: string) => api.get(`/invoices/${id}`),
  createFromOrder: (orderId: string) =>
    api.post('/invoices/from-order', { orderId }),
  recordPayment: (id: string, data: Record<string, unknown>) =>
    api.post(`/invoices/${id}/payment`, data),
  getPdfUrl: (id: string) => `${API_URL}/invoices/${id}/pdf`,
}

export const inventoryApi = {
  getStock: (params?: Record<string, unknown>) =>
    api.get('/inventory/stock', { params }),
  setOpeningStock: (data: Record<string, unknown>) =>
    api.post('/inventory/opening-stock', data),
  adjust: (data: Record<string, unknown>) =>
    api.post('/inventory/adjust', data),
  transfer: (data: Record<string, unknown>) =>
    api.post('/inventory/transfer', data),
  getMovements: (params?: Record<string, unknown>) =>
    api.get('/inventory/movements', { params }),
}

export const subscriptionApi = {
  getPlans: () => api.get('/subscriptions/plans'),
  getCurrent: () => api.get('/subscriptions/current'),
  createOrder: (data: Record<string, unknown>) =>
    api.post('/subscriptions/create-order', data),
  verifyPayment: (data: Record<string, unknown>) =>
    api.post('/subscriptions/verify-payment', data),
}

export const whatsappApi = {
  sendInvoice: (data: Record<string, unknown>) =>
    api.post('/whatsapp/send-invoice', data),
  sendReminder: (data: Record<string, unknown>) =>
    api.post('/whatsapp/payment-reminder', data),
  shareCatalog: (data: Record<string, unknown>) =>
    api.post('/whatsapp/share-catalog', data),
  getLogs: (params?: Record<string, unknown>) =>
    api.get('/whatsapp/logs', { params }),
}

export const reportsApi = {
  getSales: (params?: Record<string, unknown>) =>
    api.get('/reports/sales', { params }),
  getOutstanding: () => api.get('/reports/outstanding'),
  getInventory: () => api.get('/reports/inventory'),
  getGst: (params?: Record<string, unknown>) =>
    api.get('/reports/gst', { params }),
}

export const warehousesApi = {
  list: () => api.get('/warehouses'),
  create: (data: Record<string, unknown>) => api.post('/warehouses', data),
  update: (id: string, data: Record<string, unknown>) =>
    api.put(`/warehouses/${id}`, data),
}
