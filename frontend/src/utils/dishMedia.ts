import dishImageMapRaw from '../data/dishImageMap.json'
import type { Dish } from '../types'

const DISH_IMAGE_MAP = dishImageMapRaw as Record<string, string | null>

export type PlaceholderCategory =
  | 'biryani'
  | 'south_indian'
  | 'north_indian'
  | 'chinese'
  | 'street_food'
  | 'seafood'
  | 'healthy'
  | 'dessert'
  | 'egg'
  | 'rice'
  | 'bread'
  | 'roll'
  | 'thali'
  | 'default'

export interface DishMedia {
  /** Exact verified local photograph URL mapped by `dish_id`, or null for neutral placeholder. */
  imageSrc: string | null
  /** Human-readable placeholder/alt label. */
  label: string
  /** Category used for neutral placeholder iconography (and onError fallback). */
  category: PlaceholderCategory
  /** Tailwind gradient + border classes for the placeholder container. */
  bgClass: string
  /** Tailwind icon/text tint classes for the placeholder container. */
  accentClass: string
}

const PLACEHOLDERS: Record<
  PlaceholderCategory,
  { label: string; bgClass: string; accentClass: string }
> = {
  biryani: { label: 'Biryani', bgClass: 'from-stone-100 via-amber-50 to-stone-50 border-stone-200', accentClass: 'text-amber-700' },
  south_indian: { label: 'South Indian', bgClass: 'from-stone-100 via-amber-50 to-stone-50 border-stone-200', accentClass: 'text-amber-700' },
  north_indian: { label: 'Curry', bgClass: 'from-stone-100 via-orange-50 to-stone-50 border-stone-200', accentClass: 'text-orange-700' },
  chinese: { label: 'Indo-Chinese', bgClass: 'from-stone-100 via-rose-50 to-stone-50 border-stone-200', accentClass: 'text-rose-700' },
  street_food: { label: 'Street Food', bgClass: 'from-stone-100 via-orange-50 to-stone-50 border-stone-200', accentClass: 'text-orange-700' },
  seafood: { label: 'Seafood', bgClass: 'from-stone-100 via-sky-50 to-stone-50 border-stone-200', accentClass: 'text-sky-700' },
  healthy: { label: 'Healthy Bowl', bgClass: 'from-stone-100 via-emerald-50 to-stone-50 border-stone-200', accentClass: 'text-emerald-700' },
  dessert: { label: 'Dessert', bgClass: 'from-stone-100 via-pink-50 to-stone-50 border-stone-200', accentClass: 'text-pink-700' },
  egg: { label: 'Egg Dish', bgClass: 'from-stone-100 via-amber-50 to-stone-50 border-stone-200', accentClass: 'text-amber-700' },
  rice: { label: 'Rice Bowl', bgClass: 'from-stone-100 via-amber-50 to-stone-50 border-stone-200', accentClass: 'text-amber-700' },
  bread: { label: 'Flatbread', bgClass: 'from-stone-100 via-orange-50 to-stone-50 border-stone-200', accentClass: 'text-amber-800' },
  roll: { label: 'Kathi Roll', bgClass: 'from-stone-100 via-orange-50 to-stone-50 border-stone-200', accentClass: 'text-orange-800' },
  thali: { label: 'Veg Thali', bgClass: 'from-stone-100 via-emerald-50 to-stone-50 border-stone-200', accentClass: 'text-emerald-700' },
  default: { label: 'Photo unavailable', bgClass: 'from-stone-100 to-stone-50 border-stone-200', accentClass: 'text-stone-500' },
}

function placeholderCategoryFor(name: string, cuisine?: string | null): { category: PlaceholderCategory; label?: string } {
  const n = name.toLowerCase()
  if (n.includes('grilled chicken bowl')) return { category: 'healthy', label: 'No photo yet' }
  if (n.includes('millet khichdi')) return { category: 'rice', label: 'No photo yet' }
  if (n.includes('paneer tikka salad')) return { category: 'healthy', label: 'No photo yet' }
  if (n.includes('biryani')) return { category: 'biryani' }
  if (n.includes('dosa') || n.includes('idli') || n.includes('vada') || n.includes('upma')) return { category: 'south_indian' }
  if (n.includes('egg')) return { category: 'egg' }
  if (n.includes('noodles') || n.includes('manchurian') || n.includes('chilli') || n.includes('fried rice')) return { category: 'chinese' }
  if (n.includes('salad') || n.includes('sprouts') || n.includes('bowl')) return { category: 'healthy' }
  if (n.includes('brownie') || n.includes('jamun') || n.includes('rasmalai') || n.includes('custard') || n.includes('chikki')) return { category: 'dessert' }
  if (n.includes('fish') || n.includes('prawn') || n.includes('crab')) return { category: 'seafood' }
  if (n.includes('thali')) return { category: 'thali' }
  if (n.includes('roll')) return { category: 'roll' }
  if (n.includes('paratha') || n.includes('bhature')) return { category: 'bread' }
  if (n.includes('rice') || n.includes('khichdi')) return { category: 'rice' }

  const c = (cuisine || '').toLowerCase()
  if (c.includes('biryani')) return { category: 'biryani' }
  if (c.includes('south')) return { category: 'south_indian' }
  if (c.includes('north')) return { category: 'north_indian' }
  if (c.includes('chinese')) return { category: 'chinese' }
  if (c.includes('street')) return { category: 'street_food' }
  if (c.includes('seafood')) return { category: 'seafood' }
  if (c.includes('healthy')) return { category: 'healthy' }
  if (c.includes('dessert')) return { category: 'dessert' }
  return { category: 'default' }
}

/**
 * Resolve the exact locally bundled Wikimedia Commons photograph for a `dish_id`.
 *
 * Uses strict `dish_id -> imagePath` lookup from `dishImageMap.json`.
 * Never falls back to a photo of a different dish; returns `imageSrc: null`
 * when no exact verified photograph exists so `DishThumbnail` displays a clean
 * neutral placeholder.
 */
export function getDishMedia(
  dish: Pick<Dish, 'id' | 'name' | 'veg_type'>,
  cuisine?: string | null,
): DishMedia {
  const mappedPath = Object.prototype.hasOwnProperty.call(DISH_IMAGE_MAP, dish.id)
    ? DISH_IMAGE_MAP[dish.id]
    : null
  const { category, label } = placeholderCategoryFor(dish.name, cuisine)
  const meta = PLACEHOLDERS[category]

  return {
    imageSrc: mappedPath ?? null,
    label: label ?? meta.label,
    category,
    bgClass: meta.bgClass,
    accentClass: meta.accentClass,
  }
}
