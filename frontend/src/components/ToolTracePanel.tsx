import { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  Loader2,
  MapPin,
  ReceiptText,
  Search,
  ShieldBan,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  UtensilsCrossed,
  Wrench,
  XCircle,
} from 'lucide-react'
import type { ToolTraceEntry } from '../types'

interface Props {
  entries: ToolTraceEntry[]
  running?: boolean
}

const TOOL_LABELS: Record<string, { label: string; icon: typeof Wrench }> = {
  search_restaurants: { label: 'Search Restaurants', icon: Search },
  get_menu: { label: 'View Menu', icon: UtensilsCrossed },
  add_to_cart: { label: 'Add to Cart', icon: ShoppingCart },
  view_cart: { label: 'View Cart', icon: ShoppingBag },
  preview_order: { label: 'Preview Order', icon: ReceiptText },
  place_order: { label: 'Place Order', icon: CheckCircle2 },
  track_order: { label: 'Track Order', icon: MapPin },
  cancel_order: { label: 'Cancel Order', icon: XCircle },
  update_cart_item: { label: 'Update Cart Quantity', icon: ShoppingCart },
  remove_cart_item: { label: 'Remove Cart Item', icon: Trash2 },
  clear_cart: { label: 'Clear Cart', icon: Trash2 },
}

const ARG_LABELS: Record<string, string> = {
  city: 'City',
  cuisine: 'Cuisine',
  query: 'Search',
  diet: 'Diet',
  exclude_allergens: 'Excluded allergens',
  max_price: 'Max price',
  max_dish_price: 'Max dish price',
  max_price_band: 'Price band',
  min_rating: 'Min rating',
  min_spice: 'Min spice',
  max_spice: 'Max spice',
  max_eta_minutes: 'Max ETA',
  open_only: 'Open only',
  limit: 'Limit',
  restaurant_id: 'Restaurant',
  dish_id: 'Dish',
  quantity: 'Quantity',
  replace_cart: 'Replace cart',
  delivery_address: 'Address',
  order_id: 'Order',
  reason: 'Reason',
  notes: 'Notes',
}

const RESULT_LABELS: Record<string, string> = {
  count: 'Matches found',
  dishes: 'Safe dishes',
  item_count: 'Items in cart',
  total: 'Total',
  status: 'Order status',
  restaurant_id: 'Restaurant',
  order_id: 'Order',
  security_notice: 'Safety check',
  requires_high_value_confirm: 'Extra confirmation',
  code: 'Reason',
}

const HIDDEN_KEYS = new Set([
  'confirmation_id',
  'user_confirmed',
  'high_value_confirmed',
  'ids',
  'session_id',
])

const DIET_LABELS: Record<string, string> = {
  veg: 'Vegetarian',
  jain: 'Jain',
  egg: 'Eggetarian',
  nonveg: 'Non-vegetarian',
}

const ERROR_CODE_LABELS: Record<string, string> = {
  ALLERGEN_BLOCKED: 'Allergen safety block',
  DIET_VIOLATION: 'Dietary restriction',
  RESTAURANT_CLOSED: 'Restaurant closed',
  EXPLICIT_CONFIRMATION_REQUIRED: 'Confirmation required',
  BUDGET_EXCEEDED: 'Budget limit',
  DIFFERENT_RESTAURANT: 'Single-restaurant cart rule',
  CART_EMPTY: 'Cart is empty',
  UNKNOWN_TOOL: 'Unsupported action',
}

function getToolMeta(tool: string) {
  const known = TOOL_LABELS[tool]
  if (known) return known
  const fallback = tool
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
  return { label: fallback, icon: Eye }
}

/**
 * Remove accidental raw tags, leading uppercase error codes, or raw JSON snippets
 * from human-facing trace descriptions.
 */
function formatSummary(raw: string | undefined): string {
  if (!raw) return ''
  let text = raw
    .replace(/<\/?untrusted_restaurant_data>/gi, '')
    .replace(/\[injection neutralized\]/gi, '· Untrusted instructions ignored')
    .replace(/\(injection blocked:[^)]*\)/gi, '· Untrusted instructions ignored')
    .replace(/^[A-Z][A-Z0-9_]{2,}:\s*/, '')
    .replace(/\bCNF-[A-Z0-9_-]+\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\(\s*,/g, '(')
    .replace(/,\s*\)/g, ')')
    .replace(/\(\s*\)/g, '')
    .trim()
  // Never show raw JSON/code objects inside the summary line
  if ((text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'))) {
    return 'Action completed.'
  }
  return text
}

function formatReadableValue(key: string, value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (Array.isArray(value)) {
    const cleaned = value.map((v) => String(v).replace(/_/g, ' ').trim()).filter(Boolean)
    return cleaned.length > 0 ? cleaned.join(', ') : null
  }
  if (typeof value === 'boolean') {
    if (key === 'requires_high_value_confirm') return value ? 'Required' : 'Not required'
    return value ? 'Yes' : 'No'
  }
  if (typeof value === 'number') {
    if (key === 'total' || key === 'max_price' || key === 'max_dish_price') return `₹${value}`
    if (key === 'max_eta_minutes') return `${value} min`
    if (key === 'min_spice' || key === 'max_spice') return `${value}/5`
    if (key === 'min_rating') return `${value}+`
    return String(value)
  }
  if (typeof value === 'object') return null
  const s = String(value).replace(/<\/?untrusted_restaurant_data>/gi, '').trim()
  if (!s) return null
  if (key === 'diet') return DIET_LABELS[s.toLowerCase()] ?? s
  if (key === 'code') return ERROR_CODE_LABELS[s] ?? s.replace(/_/g, ' ').toLowerCase()
  if (key === 'status') return s.replace(/_/g, ' ')
  return s
}

function extractReadablePairs(
  obj: unknown,
  labelMap: Record<string, string>,
): Array<{ label: string; value: string }> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return []
  const pairs: Array<{ label: string; value: string }> = []
  for (const [key, rawVal] of Object.entries(obj as Record<string, unknown>)) {
    if (HIDDEN_KEYS.has(key)) continue
    const label = labelMap[key]
    if (!label) continue
    const formatted = formatReadableValue(key, rawVal)
    if (formatted !== null) {
      pairs.push({ label, value: formatted })
    }
  }
  return pairs
}

export function ToolTracePanel({ entries, running = false }: Props) {
  const [expanded, setExpanded] = useState<number | null>(null)

  return (
    <div
      data-testid="tool-trace-panel"
      className="flex flex-col rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3 bg-stone-50/70">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-700">
          <Activity className="h-3.5 w-3.5 text-brand-600" />
          Tool-Call Trace
        </div>
        <div className="flex items-center gap-1.5">
          {running && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 border border-brand-200 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
              Running
            </span>
          )}
          <span
            data-testid="tool-trace-count"
            className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-semibold text-stone-700"
          >
            {entries.length} step{entries.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="max-h-72 overflow-y-auto p-3">
        {entries.length === 0 && !running ? (
          <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-stone-400">
            <Wrench className="h-5 w-5 mb-1.5 opacity-60" />
            <p>Live assistant actions will appear here as Genie works</p>
          </div>
        ) : (
          <ol className="relative space-y-2 border-l border-stone-200 ml-2.5 pl-4">
            {entries.map((entry, idx) => {
              const isOpen = expanded === idx
              const meta = getToolMeta(entry.tool)
              const ToolIcon = meta.icon
              const cleanSummary = formatSummary(entry.summary)
              const inputPairs = extractReadablePairs(entry.arguments, ARG_LABELS)
              const outcomePairs = extractReadablePairs(entry.result_preview, RESULT_LABELS)
              const hasDetails = inputPairs.length > 0 || outcomePairs.length > 0

              const statusDot =
                entry.status === 'ok'
                  ? 'bg-emerald-500 ring-emerald-100'
                  : entry.status === 'blocked'
                    ? 'bg-amber-500 ring-amber-100'
                    : 'bg-red-500 ring-red-100'

              const statusPill =
                entry.status === 'ok'
                  ? { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' }
                  : entry.status === 'blocked'
                    ? { label: 'Blocked', cls: 'bg-amber-50 text-amber-800 border-amber-200/80' }
                    : { label: 'Failed', cls: 'bg-red-50 text-red-700 border-red-200/80' }

              const StatusIcon =
                entry.status === 'ok'
                  ? CheckCircle2
                  : entry.status === 'blocked'
                    ? ShieldBan
                    : AlertTriangle

              return (
                <li
                  key={`${entry.tool}-${entry.status}-${idx}`}
                  data-testid="tool-trace-item"
                  data-tool={entry.tool}
                  data-status={entry.status}
                  className="relative"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full ring-4 ${statusDot}`}
                  />

                  <div
                    className={`rounded-xl border text-xs overflow-hidden transition ${
                      entry.status === 'blocked'
                        ? 'border-amber-200/90 bg-amber-50/40'
                        : entry.status === 'error'
                          ? 'border-red-200/90 bg-red-50/40'
                          : 'border-stone-200/90 bg-stone-50/50'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!hasDetails}
                      onClick={() => hasDetails && setExpanded(isOpen ? null : idx)}
                      className={`flex w-full items-center gap-2 px-2.5 py-2 text-left transition ${
                        hasDetails ? 'hover:bg-white/80 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      {hasDetails ? (
                        isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                        )
                      ) : (
                        <StatusIcon className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                      )}
                      <ToolIcon className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                      <span className="font-semibold text-stone-800 truncate">{meta.label}</span>
                      <span
                        className={`ml-auto shrink-0 inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${statusPill.cls}`}
                      >
                        {statusPill.label}
                      </span>
                      {entry.duration_ms > 0 && (
                        <span className="shrink-0 text-[10px] tabular-nums text-stone-400">
                          {entry.duration_ms}ms
                        </span>
                      )}
                    </button>

                    {cleanSummary && (
                      <p className="px-3 pb-2 text-[11px] text-stone-600 leading-snug">
                        {cleanSummary}
                      </p>
                    )}

                    {isOpen && hasDetails && (
                      <div className="border-t border-stone-200/70 bg-white px-3 py-2.5 space-y-2">
                        {inputPairs.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400 mb-1">
                              Details
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {inputPairs.map((pair) => (
                                <span
                                  key={pair.label}
                                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] text-stone-700"
                                >
                                  <span className="font-medium text-stone-500">{pair.label}:</span>
                                  <span className="font-semibold text-stone-800">{pair.value}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {outcomePairs.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400 mb-1">
                              Outcome
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {outcomePairs.map((pair) => (
                                <span
                                  key={pair.label}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 text-[11px] text-emerald-900"
                                >
                                  <span className="font-medium text-emerald-700">{pair.label}:</span>
                                  <span className="font-semibold">{pair.value}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}

            {running && (
              <li data-testid="tool-trace-running" className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full bg-brand-500 ring-4 ring-brand-100 animate-pulse"
                />
                <div className="flex items-center gap-2 rounded-xl border border-brand-200/80 bg-brand-50/60 px-3 py-2 text-[11px] font-medium text-brand-800">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600 shrink-0" />
                  Executing requested tools…
                </div>
              </li>
            )}
          </ol>
        )}
      </div>
    </div>
  )
}
