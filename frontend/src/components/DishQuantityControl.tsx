import { Minus, Plus } from 'lucide-react'

interface Props {
  dishId: string
  restaurantId: string
  quantity: number
  blocked: boolean
  busy: boolean
  compact?: boolean
  onAdd: (dishId: string, restaurantId: string) => void
  onUpdateQty: (dishId: string, quantity: number) => void
}

export function DishQuantityControl({
  dishId,
  restaurantId,
  quantity,
  blocked,
  busy,
  compact = false,
  onAdd,
  onUpdateQty,
}: Props) {
  const heightClass = compact ? 'h-8' : 'h-8'

  if (quantity <= 0) {
    return (
      <button
        type="button"
        data-testid="dish-add-btn"
        data-dish-id={dishId}
        disabled={blocked || busy}
        onClick={() => onAdd(dishId, restaurantId)}
        className={`shrink-0 ${heightClass} inline-flex items-center justify-center gap-1 rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.98] disabled:bg-stone-300 disabled:shadow-none disabled:cursor-not-allowed`}
      >
        <Plus className="h-3.5 w-3.5" /> Add
      </button>
    )
  }

  return (
    <div
      data-testid="dish-qty-control"
      data-dish-id={dishId}
      className={`shrink-0 ${heightClass} inline-flex items-center rounded-xl border border-brand-500 bg-brand-50/70 shadow-sm overflow-hidden`}
    >
      <button
        type="button"
        data-testid="dish-qty-dec"
        aria-label={`Decrease quantity for ${dishId}`}
        disabled={busy}
        onClick={() => onUpdateQty(dishId, Math.max(0, quantity - 1))}
        className="flex h-full w-7 items-center justify-center text-brand-700 transition hover:bg-brand-100 active:bg-brand-200 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span
        data-testid="dish-qty-value"
        aria-live="polite"
        className={`min-w-[26px] text-center text-xs font-bold tabular-nums text-brand-800 ${
          busy ? 'opacity-50' : ''
        }`}
      >
        {quantity}
      </span>
      <button
        type="button"
        data-testid="dish-qty-inc"
        aria-label={`Increase quantity for ${dishId}`}
        disabled={blocked || busy || quantity >= 50}
        onClick={() => onUpdateQty(dishId, quantity + 1)}
        className="flex h-full w-7 items-center justify-center text-brand-700 transition hover:bg-brand-100 active:bg-brand-200 disabled:text-stone-400 disabled:opacity-45 disabled:hover:bg-transparent disabled:cursor-not-allowed"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
