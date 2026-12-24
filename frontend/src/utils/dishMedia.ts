import type { Dish } from '../types'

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
  /** Local verified static thumbnail URL, or null when no accurate photo exists. */
  imageSrc: string | null
  /** Human-readable alt / badge label. */
  label: string
  /** Category used for the graceful placeholder UI (and onError fallback). */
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
  biryani: {
    label: 'Biryani',
    bgClass: 'from-amber-100 via-orange-50 to-amber-50 border-amber-200/80',
    accentClass: 'text-amber-700',
  },
  south_indian: {
    label: 'South Indian',
    bgClass: 'from-yellow-50 via-amber-50 to-orange-50 border-amber-200/80',
    accentClass: 'text-amber-700',
  },
  north_indian: {
    label: 'Curry',
    bgClass: 'from-orange-100 via-orange-50 to-amber-50 border-orange-200/80',
    accentClass: 'text-orange-700',
  },
  chinese: {
    label: 'Indo-Chinese',
    bgClass: 'from-rose-50 via-orange-50 to-amber-50 border-rose-200/80',
    accentClass: 'text-rose-700',
  },
  street_food: {
    label: 'Street Food',
    bgClass: 'from-amber-100 via-yellow-50 to-orange-50 border-amber-200/80',
    accentClass: 'text-orange-700',
  },
  seafood: {
    label: 'Seafood',
    bgClass: 'from-sky-50 via-cyan-50 to-slate-50 border-sky-200/80',
    accentClass: 'text-sky-700',
  },
  healthy: {
    label: 'Healthy Bowl',
    bgClass: 'from-emerald-50 via-lime-50 to-green-50 border-emerald-200/80',
    accentClass: 'text-emerald-700',
  },
  dessert: {
    label: 'Dessert',
    bgClass: 'from-pink-50 via-rose-50 to-amber-50 border-pink-200/80',
    accentClass: 'text-pink-700',
  },
  egg: {
    label: 'Egg Special',
    bgClass: 'from-amber-50 via-yellow-50 to-stone-50 border-amber-200/80',
    accentClass: 'text-amber-700',
  },
  rice: {
    label: 'Rice Bowl',
    bgClass: 'from-amber-50 via-orange-50 to-stone-50 border-stone-200',
    accentClass: 'text-amber-700',
  },
  bread: {
    label: 'Flatbread',
    bgClass: 'from-orange-50 via-amber-50 to-yellow-50 border-amber-200/80',
    accentClass: 'text-amber-800',
  },
  roll: {
    label: 'Kathi Roll',
    bgClass: 'from-orange-100 via-amber-50 to-stone-50 border-orange-200/80',
    accentClass: 'text-orange-800',
  },
  thali: {
    label: 'Veg Thali',
    bgClass: 'from-emerald-50 via-amber-50 to-orange-50 border-emerald-200/80',
    accentClass: 'text-emerald-700',
  },
  default: {
    label: 'Chef Dish',
    bgClass: 'from-stone-100 via-orange-50 to-stone-50 border-stone-200',
    accentClass: 'text-stone-600',
  },
}

/**
 * Strip portion/variant suffixes like "(Regular)", "(Large)", "(Combo)", "(Special)".
 */
export function normalizeDishBaseName(name: string): string {
  return name.replace(/\s*\((Regular|Large|Combo|Special)\)\s*$/i, '').trim().toLowerCase()
}

function makeMedia(
  category: PlaceholderCategory,
  imageSrc: string | null,
  labelOverride?: string,
): DishMedia {
  const meta = PLACEHOLDERS[category]
  return {
    imageSrc,
    label: labelOverride ?? meta.label,
    category,
    bgClass: meta.bgClass,
    accentClass: meta.accentClass,
  }
}

/**
 * Resolve a diet-safe, accurate local image or category placeholder for a dish.
 *
 * Safety rule: never assign a non-veg or seafood photo to a `veg` or `egg` dish,
 * and never invent external image URLs. If no tightly matching local asset exists,
 * return `imageSrc: null` so `DishThumbnail` renders a crisp category placeholder.
 */
export function getDishMedia(
  dish: Pick<Dish, 'name' | 'veg_type'>,
  cuisine?: string | null,
): DishMedia {
  const base = normalizeDishBaseName(dish.name)
  const isVeg = dish.veg_type === 'veg'
  const isEgg = dish.veg_type === 'egg'
  const isNonVeg = dish.veg_type === 'nonveg'

  // Dessert brownie (dataset tags Chocolate Brownie as veg_type="egg", so match before generic egg fallback)
  if (base.includes('brownie')) {
    return makeMedia('dessert', '/images/dishes/brownie.jpg', 'Brownie')
  }

  // Strict egg dishes -> dedicated Egg placeholder (never chicken or veg-only photo)
  if (isEgg || base.includes('egg ')) {
    if (base.includes('biryani')) return makeMedia('egg', null, 'Egg Biryani')
    if (base.includes('fried rice')) return makeMedia('egg', null, 'Egg Rice')
    return makeMedia('egg', null)
  }

  // Biryani
  if (base.includes('biryani')) {
    if (isVeg) return makeMedia('biryani', '/images/dishes/biryani-veg.jpg', 'Veg Biryani')
    if (isNonVeg) return makeMedia('biryani', '/images/dishes/biryani-nonveg.jpg', 'Biryani')
    return makeMedia('biryani', null)
  }

  // South Indian
  if (base.includes('dosa')) {
    return makeMedia('south_indian', isVeg ? '/images/dishes/dosa.jpg' : null, 'Dosa')
  }
  if (base.includes('idli') || base.includes('medu vada')) {
    return makeMedia('south_indian', isVeg ? '/images/dishes/idli-vada.jpg' : null, base.includes('idli') ? 'Idli' : 'Vada')
  }
  if (base.includes('upma') || base.includes('lemon rice') || base.includes('jeera rice') || base.includes('khichdi')) {
    return makeMedia('rice', null, base.includes('upma') ? 'Upma' : base.includes('khichdi') ? 'Khichdi' : 'Rice')
  }

  // North Indian curries & breads
  if (base.includes('paneer butter masala') || base.includes('kadai paneer')) {
    return makeMedia('north_indian', isVeg ? '/images/dishes/north-curry-veg.jpg' : null, 'Paneer Curry')
  }
  if (base.includes('dal makhani')) {
    return makeMedia('north_indian', null, 'Dal Makhani')
  }
  if (base.includes('butter chicken') || base.includes('rogan josh') || base.includes('chettinad chicken')) {
    return makeMedia('north_indian', isNonVeg ? '/images/dishes/north-curry-nonveg.jpg' : null, 'Spiced Curry')
  }
  if (base.includes('paratha') || base.includes('chole bhature')) {
    return makeMedia('bread', null, base.includes('paratha') ? 'Paratha' : 'Bhature')
  }

  // Indo-Chinese
  if (base.includes('hakka noodles') || base.includes('noodles')) {
    return makeMedia('chinese', isVeg ? '/images/dishes/chinese-veg.jpg' : null, 'Noodles')
  }
  if (base.includes('manchurian') || base.includes('chilli paneer') || base.includes('schezwan fried rice') || base.includes('kung pao')) {
    return makeMedia('chinese', null, base.includes('fried rice') ? 'Fried Rice' : base.includes('kung pao') ? 'Wok Chicken' : 'Indo-Chinese')
  }

  // Street Food
  if (base === 'vada pav' || base === 'dabeli') {
    return makeMedia('street_food', isVeg ? '/images/dishes/street-food-veg.jpg' : null, base === 'vada pav' ? 'Vada Pav' : 'Dabeli')
  }
  if (base.includes('pav bhaji') || base.includes('pani puri') || base.includes('bhel puri')) {
    return makeMedia('street_food', null, base.includes('pani puri') ? 'Chaat' : base.includes('bhel') ? 'Bhel Puri' : 'Pav Bhaji')
  }
  if (base.includes('kathi roll') || base.includes('roll')) {
    return makeMedia('roll', null, 'Roll')
  }

  // Seafood (category placeholder until a verified seafood photo is bundled)
  if (base.includes('fish fry') || base.includes('prawn') || base.includes('crab')) {
    return makeMedia('seafood', null, base.includes('prawn') ? 'Prawn Curry' : base.includes('crab') ? 'Crab Masala' : 'Fish Fry')
  }

  // Coastal Veg Thali
  if (base.includes('thali')) {
    return makeMedia('thali', null, 'Veg Thali')
  }

  // Healthy & Salads
  if (base.includes('quinoa salad') || base.includes('paneer tikka salad') || base.includes('sprouts chaat')) {
    return makeMedia('healthy', isVeg ? '/images/dishes/healthy-veg.jpg' : null, base.includes('chaat') ? 'Sprouts' : 'Salad Bowl')
  }
  if (base.includes('grilled chicken bowl')) {
    return makeMedia('healthy', null, 'Protein Bowl')
  }

  // Desserts
  if (base.includes('gulab jamun')) {
    return makeMedia('dessert', '/images/dishes/desserts-indian.jpg', 'Gulab Jamun')
  }
  if (base.includes('rasmalai') || base.includes('custard') || base.includes('chikki')) {
    return makeMedia('dessert', null, base.includes('rasmalai') ? 'Rasmalai' : base.includes('custard') ? 'Custard' : 'Sweet')
  }

  // Cuisine-level graceful placeholder fallback (no misleading photo)
  const c = (cuisine || '').toLowerCase()
  if (c.includes('biryani')) return makeMedia('biryani', null)
  if (c.includes('south indian')) return makeMedia('south_indian', null)
  if (c.includes('north indian')) return makeMedia('north_indian', null)
  if (c.includes('chinese')) return makeMedia('chinese', null)
  if (c.includes('street')) return makeMedia('street_food', null)
  if (c.includes('seafood')) return makeMedia('seafood', null)
  if (c.includes('healthy')) return makeMedia('healthy', null)
  if (c.includes('dessert')) return makeMedia('dessert', null)
  return makeMedia('default', null)
}
