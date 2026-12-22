import { CheckCircle2, Clock, Package, RefreshCw, XCircle } from 'lucide-react'
import type { Order } from '../types'

const STAGES = ['PLACED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']

interface Props {
  orders: Order[]
  onRefresh: () => void
  onCancel: (orderId: string) => void
}

export function OrdersTab({ orders, onRefresh, onCancel }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-stone-900">Your Orders & Live Tracking</h2>
          <p className="text-xs text-stone-500">Order statuses advance automatically via the backend lifecycle simulator.</p>
        </div>
        <button
          onClick={onRefresh}
          className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center text-sm text-stone-400">
          <Package className="h-8 w-8 mx-auto mb-2 opacity-50" />
          No orders yet. Confirm a preview from Genie Chat or your Cart to track it here.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {orders.map((order) => {
            const isCancelled = order.status === 'CANCELLED'
            const stageIdx = STAGES.indexOf(order.status)
            return (
              <div key={order.id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <code className="font-mono font-bold text-sm text-stone-900">{order.id}</code>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          isCancelled
                            ? 'bg-red-100 text-red-700'
                            : order.status === 'DELIVERED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-brand-100 text-brand-700'
                        }`}
                      >
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 mt-0.5">
                      {order.restaurant_name} · ₹{order.total}
                    </p>
                  </div>
                  {order.remaining_eta_minutes !== null && !isCancelled && order.status !== 'DELIVERED' && (
                    <span className="flex items-center gap-1 text-xs font-semibold text-stone-700 bg-stone-100 px-2.5 py-1 rounded-full">
                      <Clock className="h-3.5 w-3.5 text-brand-600" /> ~{order.remaining_eta_minutes}m left
                    </span>
                  )}
                </div>

                {/* Progress bar */}
                {!isCancelled ? (
                  <div className="flex items-center gap-1">
                    {STAGES.map((st, idx) => (
                      <div key={st} className="flex-1">
                        <div className={`h-1.5 rounded-full ${idx <= stageIdx ? 'bg-brand-500' : 'bg-stone-200'}`} />
                        <p className="text-[9px] text-stone-400 mt-1 truncate">{st.split('_')[0]}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2">
                    <XCircle className="h-4 w-4 shrink-0" /> This order has been cancelled.
                  </div>
                )}

                {/* Items */}
                <div className="text-xs text-stone-700 bg-stone-50 rounded-xl p-3 space-y-1">
                  {order.items.map((item, i) => (
                    <div key={i} className="flex justify-between">
                      <span>{item.quantity} × {item.dish_name}</span>
                      <span>₹{item.line_total}</span>
                    </div>
                  ))}
                </div>

                {/* Events */}
                <div className="space-y-1 text-[11px] text-stone-500">
                  {order.events.slice(-3).map((ev, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                      <span>{ev.message}</span>
                    </div>
                  ))}
                </div>

                {order.cancellable && (
                  <button
                    onClick={() => onCancel(order.id)}
                    className="w-full rounded-xl border border-red-200 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Cancel Order
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
