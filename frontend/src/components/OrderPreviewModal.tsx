import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, MapPin, ShieldAlert, X } from 'lucide-react'
import type { OrderPreview } from '../types'

interface Props {
  preview: OrderPreview
  loading: boolean
  onConfirm: (highValueConfirmed: boolean) => void
  onClose: () => void
}

export function OrderPreviewModal({ preview, loading, onConfirm, onClose }: Props) {
  const [userChecked, setUserChecked] = useState(false)
  const [highValueChecked, setHighValueChecked] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(() => {
    const diff = Math.floor((new Date(preview.expires_at).getTime() - Date.now()) / 1000)
    return Math.max(0, diff)
  })

  useEffect(() => {
    const timer = setInterval(() => {
      const diff = Math.floor((new Date(preview.expires_at).getTime() - Date.now()) / 1000)
      setSecondsLeft(Math.max(0, diff))
    }, 1000)
    return () => clearInterval(timer)
  }, [preview.expires_at])

  const expired = secondsLeft <= 0
  const canPlace = !expired && !loading && userChecked && (!preview.requires_high_value_confirm || highValueChecked)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4 bg-brand-50/70">
          <div>
            <h2 className="text-lg font-bold text-stone-900">Confirm Your Order</h2>
            <p className="text-xs text-stone-600">{preview.restaurant_name} · {preview.restaurant_id}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/70">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto px-5 py-4 space-y-4">
          {/* Confirmation ID & TTL */}
          <div className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs border ${expired ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
            <div className="truncate font-mono">
              ID: <span className="font-semibold">{preview.confirmation_id}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0 font-semibold">
              <Clock className="h-3.5 w-3.5" />
              {expired ? 'EXPIRED' : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`}
            </div>
          </div>

          {/* Warnings */}
          {preview.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
              {preview.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-600" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Items */}
          <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
            {preview.items.map((item) => (
              <div key={item.dish_id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                <div>
                  <span className="font-medium text-stone-900">{item.quantity} × {item.dish_name}</span>
                  <span className="ml-2 text-xs text-stone-500">({item.veg_type})</span>
                </div>
                <span className="font-medium text-stone-800">₹{item.line_total}</span>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="space-y-1 text-sm bg-stone-50 rounded-xl p-3 border border-stone-200/70">
            <div className="flex justify-between text-stone-600"><span>Subtotal</span><span>₹{preview.subtotal}</span></div>
            <div className="flex justify-between text-stone-600"><span>Delivery fee</span><span>₹{preview.delivery_fee}</span></div>
            <div className="flex justify-between text-stone-600"><span>GST / Tax (5%)</span><span>₹{preview.tax}</span></div>
            <div className="flex justify-between border-t border-stone-200 pt-1.5 font-bold text-stone-900 text-base">
              <span>Total</span><span>₹{preview.total}</span>
            </div>
          </div>

          {/* Delivery Info */}
          <div className="flex items-center justify-between text-xs text-stone-600">
            <span className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3.5 w-3.5 text-brand-600 shrink-0" />
              {preview.delivery_address}
            </span>
            <span className="shrink-0 font-medium text-stone-800">ETA ~{preview.eta_minutes} min</span>
          </div>

          {/* Explicit Confirmation Checkboxes */}
          <div className="space-y-2.5 border-t border-stone-100 pt-3">
            <label className="flex items-start gap-2.5 cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={userChecked}
                onChange={(e) => setUserChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
              />
              <span className="text-stone-800">
                I explicitly confirm placing this order for <strong>₹{preview.total}</strong>.
              </span>
            </label>

            {preview.requires_high_value_confirm && (
              <label className="flex items-start gap-2.5 cursor-pointer text-sm rounded-xl border border-amber-300 bg-amber-50 p-2.5">
                <input
                  type="checkbox"
                  checked={highValueChecked}
                  onChange={(e) => setHighValueChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-amber-950 flex items-start gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    <strong>High-value double confirmation:</strong> I understand this order exceeds ₹{preview.high_value_threshold}.
                  </span>
                </span>
              </label>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-stone-100 px-5 py-3 bg-stone-50">
          <button
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200/70"
          >
            Cancel
          </button>
          <button
            disabled={!canPlace}
            onClick={() => onConfirm(highValueChecked)}
            className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="h-4 w-4" />
            {loading ? 'Placing…' : expired ? 'Preview Expired' : `Confirm & Pay ₹${preview.total}`}
          </button>
        </div>
      </div>
    </div>
  )
}
