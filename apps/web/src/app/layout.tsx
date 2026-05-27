import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Toaster } from 'react-hot-toast'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { AuthProvider } from '@/components/providers/AuthProvider'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })

export const metadata: Metadata = {
  title: {
    template: '%s | Garment ERP',
    default: 'Garment Wholesale ERP — India\'s Best SaaS for Garment Business',
  },
  description:
    'Complete wholesale ERP for Indian garment businesses. GST billing, inventory management, order booking, WhatsApp integration, and more.',
  keywords: [
    'garment erp', 'wholesale billing', 'gst billing', 'inventory management',
    'surat textile', 'garment software', 'saree wholesale', 'kids wear erp',
  ],
  authors: [{ name: 'Garment ERP' }],
  robots: 'index, follow',
  openGraph: {
    type: 'website',
    title: 'Garment Wholesale ERP',
    description: 'Complete SaaS ERP for Indian Garment Wholesalers',
    siteName: 'Garment ERP',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased bg-background text-foreground`}>
        <QueryProvider>
          <AuthProvider>
            {children}
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#1e293b',
                  color: '#f8fafc',
                  borderRadius: '8px',
                  fontSize: '14px',
                },
                success: { iconTheme: { primary: '#22c55e', secondary: '#fff' } },
                error: { iconTheme: { primary: '#ef4444', secondary: '#fff' } },
              }}
            />
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  )
}
