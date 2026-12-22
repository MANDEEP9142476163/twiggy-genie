import { AlertTriangle, Clock, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import type { Cart } from '../types'

interface Props {
  cart: Cart | null
  busy: boolean
  onUpdateQty: (dishId: string, qty: number) => void
  onClear: () => void
  onPreview: () => void
}

export function LiveCartPanel({ cart, busy, onUpdateQty, onClear, onPreview }: Props) {
  const hasItems = Boolean(cart && cart.items.length > 0)

  return (
    <div className="flex flex-col rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden flex-1 min-h-0">
      <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3 bg-stone-50/70">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-700">
          <ShoppingBag className="h-3.5 w-3.5 text-brand-600" />
          Live Cart
          {hasItems && (
            <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] text-white">
              {cart!.item_count}
            </span>
          )}
        </div>
        {hasItems && (
          <button
            disabled={busy}
            onClick={onClear}
            className="text-[11px] font-medium text-stone-500 hover:text-red-600 flex items-center gap-1"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      {!hasItems ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-stone-400">
          <ShoppingBag className="h-7 w-7 mb-2 opacity-50" />
          <p className="font-medium text-stone-500">Your cart is empty</p>
          <p className="mt-0.5">Ask Genie to find dishes or browse the menu.</p>
        </div>
      ) : (
        <>
          <div className="border-b border-stone-100 px-4 py-2 bg-brand-50/40 flex items-center justify-between text-xs">
            <span className="font-semibold text-stone-800 truncate">{cart!.restaurant_name}</span>
            {cart!.eta_minutes && (
              <span className="flex items-center gap-1 text-stone-600 shrink-0">
                <Clock className="h-3 w-3 text-brand-600" /> ~{cart!.eta_minutes}m
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-stone-100 px-4">
            {cart!.items.map((item) => (
              <div key={item.dish_id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 truncate">{item.dish_name}</p>
                  <p className="text-[11px] text-stone-500">
                    ₹{item.unit_price} · {item.jain_friendly ? 'Jain' : item.veg_type}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center rounded-lg border border-stone-200 bg-stone-50">
                    <button
                      disabled={busy}
                      onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                      className="p-1 hover:bg-stone-200/70 rounded-l-lg"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="px-2 text-xs font-semibold">{item.quantity}</span>
                    <button
                      disabled={busy}
                      onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                      className="p-1 hover:bg-stone-200/70 rounded-r-lg"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <span className="text-xs font-semibold text-stone-800 w-12 text-right">₹{item.line_total}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-stone-100 bg-stone-50/70 p-4 space-y-2.5">
            {cart!.warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-600" />
                <span>{w}</span>
              </div>
            ))}

            <div className="space-y-1 text-xs text-stone-600">
              <div className="flex justify-between"><span>Subtotal</span><span>₹{cart!.subtotal}</span></div>
              <div className="flex justify-between"><span>Delivery</span><span>₹{cart!.delivery_fee}</span></div>
              <div className="flex justify-between"><span>Tax (5%)</span><span>₹{cart!.tax}</span></div>
              <div className="flex justify-between pt-1 border-t border-stone-200 text-sm font-bold text-stone-900">
                <span>Total</span><span>₹{cart!.total}</span>
              </div>
            </div>

            <button
              disabled={busy || cart!.restaurant_is_open === false}
              onClick={onPreview}
              className="w-full rounded-xl bg-brand-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-40"
            >
              Preview Order & Confirm
            </button>
          </div>
        </>
      )}
    </div>
  )
}
