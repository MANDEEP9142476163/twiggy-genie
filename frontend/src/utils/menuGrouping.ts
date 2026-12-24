import type { Dish } from '../types'

export interface DishGroup {
  /** Normalized exact dish name key (never merges distinct/similar names). */
  key: string
  /** Exact display name from the dataset. */
  displayName: string
  /** First visible variant (used for thumbnail & parent card metadata). */
  primaryDish: Dish
  /** Every legitimate selectable variant (strictly identical records collapsed deterministically). */
  variants: Dish[]
  /** Total underlying dataset records belonging to this group (preserved untouched). */
  originalRecordCount: number
  /** Count of strictly-identical duplicate records collapsed visually (0 for 737/739 groups). */
  collapsedIdenticalCount: number
  /** Deterministic hidden duplicate IDs mapped to the kept lowest ID, if any. */
  collapsedDuplicateIds: string[]
  /** True when the variants have different prices. */
  hasPriceRange: boolean
  minPrice: number
  maxPrice: number
}

const VARIANT_SUFFIX_RE = /\((Regular|Large|Combo|Special)\)\s*$/i

export function normalizeDishName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().toLowerCase()
}

export function extractPortionLabel(name: string): string | null {
  const m = name.match(VARIANT_SUFFIX_RE)
  return m ? m[1] : null
}

function allergenSignature(allergens: string[] | undefined | null): string {
  return [...(allergens || [])].map((a) => a.trim().toLowerCase()).sort().join(',')
}

/**
 * Strict equality check across ALL attributes except `id`.
 * Used strictly for visual deduplication of records that are completely
 * indistinguishable to a customer (never hides any variant differing in
 * price, prep time, spice level, rating, diet, jain flag, or allergens).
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
  return [...items].sort(
    (a, b) =>
      a.price - b.price ||
      a.prep_minutes - b.prep_minutes ||
      b.rating - a.rating ||
      a.id.localeCompare(b.id),
  )
}

/**
 * Group a restaurant's menu dishes by exact normalized dish name (UI-only).
 * Does NOT alter, merge, or delete any underlying dish records or `dish.id`s.
 */
export function groupRestaurantDishes(dishes: Dish[]): DishGroup[] {
  const buckets = new Map<string, Dish[]>()
  for (const dish of dishes) {
    const key = normalizeDishName(dish.name)
    const list = buckets.get(key)
    if (list) {
      list.push(dish)
    } else {
      buckets.set(key, [dish])
    }
  }

  const groups: DishGroup[] = []
  for (const [key, rawItems] of buckets.entries()) {
    // Deterministically keep lowest ID among records that are strictly identical
    // in every single field except `id` (e.g., R031 D0763/D0774, R092 D2284/D2286).
    const sortedById = [...rawItems].sort((a, b) => a.id.localeCompare(b.id))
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

    groups.push({
      key,
      displayName: orderedVariants[0].name,
      primaryDish: orderedVariants[0],
      variants: orderedVariants,
      originalRecordCount: rawItems.length,
      collapsedIdenticalCount: collapsedIds.length,
      collapsedDuplicateIds: collapsedIds,
      hasPriceRange: minPrice !== maxPrice,
      minPrice,
      maxPrice,
    })
  }

  return groups
}
