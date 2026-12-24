import type { Dish } from '../types'

export type PortionLabel = 'Base' | 'Regular' | 'Large' | 'Combo' | 'Special'

export interface DishGroup {
  /** Normalized restaurant-scoped base dish name key (e.g. "R001::masala dosa"). */
  key: string
  /** Restaurant ID owning this group. */
  restaurantId: string
  /** Clean base dish display name (meaningful descriptors like "(Coastal)" preserved). */
  displayName: string
  /** First visible variant (used for thumbnail & parent card metadata). */
  primaryDish: Dish
  /** Every legitimate selectable variant (strictly identical records collapsed deterministically). */
  variants: Dish[]
  /** Total underlying dataset records belonging to this base dish group (preserved untouched). */
  originalRecordCount: number
  /** Count of strictly-identical duplicate records collapsed visually (0 for almost all groups). */
  collapsedIdenticalCount: number
  /** Deterministic hidden duplicate IDs mapped to the kept lowest ID, if any. */
  collapsedDuplicateIds: string[]
  /** True when the visible variants span different prices. */
  hasPriceRange: boolean
  minPrice: number
  maxPrice: number
  /** True when every visible variant shares the same veg_type. */
  uniformDiet: Dish['veg_type'] | null
  /** True when every visible variant is Jain-friendly. */
  allJainFriendly: boolean
}

/**
 * Match ONLY genuine trailing portion/size labels.
 * Preserves meaningful identity descriptors such as "(Coastal)" in "Veg Thali (Coastal)".
 */
const PORTION_SUFFIX_RE = /\s*\((Regular|Large|Combo|Special)\)\s*$/i

const PORTION_ORDER: Record<PortionLabel, number> = {
  Base: 0,
  Regular: 1,
  Large: 2,
  Combo: 3,
  Special: 4,
}

export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function normalizeDishName(name: string): string {
  return normalizeWhitespace(name).toLowerCase()
}

/**
 * Extract the clean base dish name without removing meaningful words or identity qualifiers.
 */
export function extractBaseDishName(name: string): string {
  const cleaned = normalizeWhitespace(name)
  const stripped = cleaned.replace(PORTION_SUFFIX_RE, '')
  return normalizeWhitespace(stripped) || cleaned
}

/**
 * Extract the portion/variant tier label ("Base", "Regular", "Large", "Combo", "Special").
 */
export function extractPortionLabel(name: string): PortionLabel {
  const m = normalizeWhitespace(name).match(PORTION_SUFFIX_RE)
  if (!m) return 'Base'
  const raw = m[1].toLowerCase()
  if (raw === 'regular') return 'Regular'
  if (raw === 'large') return 'Large'
  if (raw === 'combo') return 'Combo'
  if (raw === 'special') return 'Special'
  return 'Base'
}

function allergenSignature(allergens: string[] | undefined | null): string {
  return [...(allergens || [])].map((a) => normalizeWhitespace(a).toLowerCase()).sort().join(',')
}

/**
 * Strict equality check across ALL attributes except `id`.
 * Used strictly for visual deduplication of records that are completely
 * indistinguishable to a customer (never hides any variant differing in
 * variant name, price, prep time, spice level, rating, diet, jain flag, or allergens).
 */
export function areStrictlyIdenticalDishes(a: Dish, b: Dish): boolean {
  return (
    normalizeDishName(a.name) === normalizeDishName(b.name) &&
    a.restaurant_id === b.restaurant_id &&
    a.veg_type === b.veg_type &&
    a.jain_friendly === b.jain_friendly &&
    a.spice_level === b.spice_level &&
    a.price === b.price &&
    a.prep_minutes === b.prep_minutes &&
    a.rating === b.rating &&
    allergenSignature(a.allergens) === allergenSignature(b.allergens)
  )
}

function sortVariants(items: Dish[]): Dish[] {
  return [...items].sort((a, b) => {
    const tierDiff = PORTION_ORDER[extractPortionLabel(a.name)] - PORTION_ORDER[extractPortionLabel(b.name)]
    if (tierDiff !== 0) return tierDiff
    return (
      a.price - b.price ||
      a.prep_minutes - b.prep_minutes ||
      b.rating - a.rating ||
      a.id.localeCompare(b.id)
    )
  })
}

/**
 * Group a restaurant's menu dishes globally by `(restaurant_id, normalized base dish name)`.
 * Pure UI transformation: does NOT alter, merge, or delete any underlying dataset record or `dish.id`.
 */
export function groupRestaurantDishes(dishes: Dish[]): DishGroup[] {
  const buckets = new Map<string, { restaurantId: string; baseDisplay: string; items: Dish[] }>()

  for (const dish of dishes) {
    const baseDisplay = extractBaseDishName(dish.name)
    const key = `${dish.restaurant_id}::${baseDisplay.toLowerCase()}`
    const existing = buckets.get(key)
    if (existing) {
      existing.items.push(dish)
    } else {
      buckets.set(key, {
        restaurantId: dish.restaurant_id,
        baseDisplay,
        items: [dish],
      })
    }
  }

  const groups: DishGroup[] = []
  for (const [key, bucket] of buckets.entries()) {
    // Deterministically keep the lowest ID among records that are strictly identical
    // in every single field except `id` (e.g. R031 D0763/D0774, R092 D2284/D2286).
    const sortedById = [...bucket.items].sort((a, b) => a.id.localeCompare(b.id))
    const visible: Dish[] = []
    const collapsedIds: string[] = []

    for (const candidate of sortedById) {
      const hasIdentical = visible.some((kept) => areStrictlyIdenticalDishes(kept, candidate))
      if (hasIdentical) {
        collapsedIds.push(candidate.id)
      } else {
        visible.push(candidate)
      }
    }

    const orderedVariants = sortVariants(visible)
    const prices = orderedVariants.map((d) => d.price)
    const minPrice = Math.min(...prices)
    const maxPrice = Math.max(...prices)
    const diets = new Set(orderedVariants.map((d) => d.veg_type))

    groups.push({
      key,
      restaurantId: bucket.restaurantId,
      displayName: bucket.baseDisplay,
      primaryDish: orderedVariants[0],
      variants: orderedVariants,
      originalRecordCount: bucket.items.length,
      collapsedIdenticalCount: collapsedIds.length,
      collapsedDuplicateIds: collapsedIds,
      hasPriceRange: minPrice !== maxPrice,
      minPrice,
      maxPrice,
      uniformDiet: diets.size === 1 ? orderedVariants[0].veg_type : null,
      allJainFriendly: orderedVariants.every((d) => d.jain_friendly),
    })
  }

  // Keep restaurant menu visually clean and predictable: alphabetical by base dish name
  groups.sort((a, b) => a.displayName.localeCompare(b.displayName))
  return groups
}
