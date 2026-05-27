'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  FileText, Download, Send, Plus, Search,
  CreditCard, Eye, Printer,
} from 'lucide-react'
import Link from 'next/link'
import { AppLayout } from '@/components/layout/AppLayout'
import { invoicesApi, whatsappApi } from '@/lib/api'
import { formatCurrency, formatDate, getStatusColor } from '@/lib/utils'
import toast from 'react-hot-toast'

export default function BillingPage() {
  const [search, setSearch] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('')
  const [page, setPage] = useState(1)
  const [paymentModal, setPaymentModal] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', search, paymentStatus, page],
    queryFn: () => invoicesApi.list({ search, paymentStatus, page, limit: 20 }).then(r => r.data),
  })

  const whatsappMutation = useMutation({
    mutationFn: (invoiceId: string) => whatsappApi.sendInvoice({ invoiceId }),
    onSuccess: () => toast.success('Invoice sent via WhatsApp! 📱'),
    onError: () => toast.error('Failed to send via WhatsApp'),
  })

  const invoices = data?.data || []
  const pagination = data?.pagination

  const totalPending = invoices
    .filter((i: { paymentStatus: string; balanceAmount: number }) => i.paymentStatus !== 'PAID')
    .reduce((sum: number, i: { balanceAmount: number }) => sum + i.balanceAmount, 0)

  return (
    <AppLayout title="GST Invoices">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">GST Invoices</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {pagination?.total || 0} invoices •{' '}
            Pending: <strong className="text-orange-600">{formatCurrency(totalPending)}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/orders/new"
            className="bg-primary text-white px-4 py-2.5 rounded-lg text-sm font-semibold
                     hover:bg-primary/90 transition-colors flex items-center gap-2"
          >
            <Plus size={16} />
            New Invoice
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 flex-1 min-w-48">
          <Search size={15} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder="Search invoice number or party..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="outline-none text-sm bg-transparent w-full placeholder:text-slate-400"
          />
        </div>

        <select
          value={paymentStatus}
          onChange={e => { setPaymentStatus(e.target.value); setPage(1) }}
          className="border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-800 outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">All Status</option>
          <option value="PENDING">Pending</option>
          <option value="PARTIAL">Partial</option>
          <option value="PAID">Paid</option>
          <option value="OVERDUE">Overdue</option>
        </select>
      </div>

      {/* Invoice Table */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Party</th>
                <th>Date</th>
                <th>Due Date</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Paid</th>
                <th className="text-right">Balance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array(6).fill(0).map((_, i) => (
                  <tr key={i}>
                    {Array(9).fill(0).map((_, j) => (
                      <td key={j}><div className="h-4 bg-slate-200 dark:bg-slate-700 rounded animate-pulse" /></td>
                    ))}
                  </tr>
                ))
              ) : invoices.map((invoice: {
                id: string
                invoiceNumber: string
                buyerName: string
                invoiceDate: string
                dueDate?: string
                totalAmount: number
                paidAmount: number
                balanceAmount: number
                paymentStatus: string
                customer: { phone: string }
              }) => (
                <tr key={invoice.id}>
                  <td>
                    <Link
                      href={`/billing/${invoice.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {invoice.invoiceNumber}
                    </Link>
                  </td>
                  <td className="font-medium text-slate-700 dark:text-slate-300">
                    {invoice.buyerName}
                  </td>
                  <td className="text-slate-500 text-sm">{formatDate(invoice.invoiceDate)}</td>
                  <td className="text-sm">
                    {invoice.dueDate ? (
                      <span className={
                        new Date(invoice.dueDate) < new Date() && invoice.paymentStatus !== 'PAID'
                          ? 'text-red-600 font-medium'
                          : 'text-slate-500'
                      }>
                        {formatDate(invoice.dueDate)}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="text-right font-semibold text-slate-700 dark:text-slate-300">
                    {formatCurrency(invoice.totalAmount)}
                  </td>
                  <td className="text-right text-green-600 font-medium">
                    {invoice.paidAmount > 0 ? formatCurrency(invoice.paidAmount) : '—'}
                  </td>
                  <td className="text-right">
                    {invoice.balanceAmount > 0 ? (
                      <span className="font-bold text-orange-600">
                        {formatCurrency(invoice.balanceAmount)}
                      </span>
                    ) : (
                      <span className="text-green-600 font-medium">Paid ✓</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${getStatusColor(invoice.paymentStatus)}`}>
                      {invoice.paymentStatus}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      <a
                        href={invoicesApi.getPdfUrl(invoice.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded transition-colors"
                        title="Download PDF"
                      >
                        <Download size={14} />
                      </a>
                      <button
                        onClick={() => whatsappMutation.mutate(invoice.id)}
                        className="p-1.5 text-slate-400 hover:text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 rounded transition-colors"
                        title="Send via WhatsApp"
                      >
                        <Send size={14} />
                      </button>
                      {invoice.balanceAmount > 0 && (
                        <button
                          onClick={() => setPaymentModal(invoice.id)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded transition-colors"
                          title="Record Payment"
                        >
                          <CreditCard size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!isLoading && invoices.length === 0 && (
            <div className="py-12 text-center text-slate-400">
              <FileText size={32} className="mx-auto mb-2 opacity-40" />
              <p>No invoices found</p>
            </div>
          )}
        </div>
      </div>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-5">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={!pagination.hasPrev}
            className="px-4 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Previous
          </button>
          <span className="text-sm text-slate-500">
            {pagination.page} / {pagination.totalPages}
          </span>
          <button
            onClick={() => setPage(p => p + 1)}
            disabled={!pagination.hasNext}
            className="px-4 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Next
          </button>
        </div>
      )}

      {/* Payment Modal */}
      {paymentModal && (
        <PaymentModal
          invoiceId={paymentModal}
          onClose={() => setPaymentModal(null)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['invoices'] })
            setPaymentModal(null)
            toast.success('Payment recorded!')
          }}
        />
      )}
    </AppLayout>
  )
}

function PaymentModal({
  invoiceId, onClose, onSuccess,
}: { invoiceId: string; onClose: () => void; onSuccess: () => void }) {
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState('CASH')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)

  const { data: invoice } = useQuery({
    queryKey: ['invoice', invoiceId],
    queryFn: () => invoicesApi.get(invoiceId).then(r => r.data.data),
  })

  const handleSubmit = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error('Enter a valid amount')
      return
    }
    setLoading(true)
    try {
      await invoicesApi.recordPayment(invoiceId, {
        amount: parseFloat(amount),
        mode,
        notes,
      })
      onSuccess()
    } catch {
      toast.error('Failed to record payment')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl w-full max-w-md p-6">
        <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1">Record Payment</h3>
        {invoice && (
          <p className="text-sm text-slate-500 mb-4">
            {invoice.invoiceNumber} • Balance: {formatCurrency(invoice.balanceAmount)}
          </p>
        )}

        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">
              Amount (₹)
            </label>
            <input
              type="number"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              placeholder={invoice ? `Max: ${invoice.balanceAmount}` : ''}
              className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary bg-white dark:bg-slate-700"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">
              Payment Mode
            </label>
            <select
              value={mode}
              onChange={e => setMode(e.target.value)}
              className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary bg-white dark:bg-slate-700"
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
              <option value="CHEQUE">Cheque</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">
              Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Transaction ID, cheque number..."
              className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary bg-white dark:bg-slate-700"
            />
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="flex-1 py-2.5 bg-primary text-white rounded-lg text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {loading ? 'Saving...' : 'Record Payment'}
          </button>
        </div>
      </div>
    </div>
  )
}
