import type { RestaurantSummary } from '../types'

export type ThemePattern = 'kolam' | 'arch' | 'lattice' | 'stripes' | 'botanical' | 'waves' | 'diamond' | 'minimal'
export type HeadingStyle = 'serif' | 'editorial' | 'modern' | 'bold' | 'clean'

export interface RestaurantTheme {
  /** Restaurant ID or cuisine default key. */
  id: string
  /** True only for the 5 handcrafted showcase prototypes in Phase 1. */
  isPrototype: boolean
  /** 2-letter stylized brand monogram (never imitates a third-party brand). */
  monogram: string
  /** Short cuisine-and-city descriptor tagline. */
  tagline: string
  /** Verified local Wikimedia Commons hero photograph URL (or null for gradient-only). */
  heroImage: string | null
  /** Deep primary gradient behind white hero text (WCAG AA/AAA contrast). */
  heroFromHex: string
  heroToHex: string
  /** Accent color used for selection rails, brand mark ring, and active highlights. */
  accentHex: string
  /** Soft light background tint used subtly inside the menu detail container. */
  panelTintClass: string
  /** Accent pill classes for cuisine/prototype tags. */
  chipClass: string
  /** Decorative geometric SVG pattern rendered subtly over the hero banner. */
  pattern: ThemePattern
  /** Distinctive typographic treatment for the restaurant title. */
  headingStyle: HeadingStyle
}

export const PROTOTYPE_RESTAURANT_IDS = ['R001', 'R003', 'R004', 'R005', 'R006'] as const

const PROTOTYPE_THEMES: Record<string, RestaurantTheme> = {
  // Prototype 1 — South Indian (Bengaluru): Temple Gold & Leaf Emerald
  R001: {
    id: 'R001',
    isPrototype: true,
    monogram: 'CH',
    tagline: 'Crispy dosas, steamed tiffins & heritage South Indian flavours',
    heroImage: '/images/dishes/masala-dosa.jpg',
    heroFromHex: '#0b3b2c',
    heroToHex: '#7a4f0c',
    accentHex: '#b45309',
    panelTintClass: 'bg-emerald-50/35 border-emerald-200/70',
    chipClass: 'bg-amber-400/20 text-amber-100 border-amber-300/35',
    pattern: 'kolam',
    headingStyle: 'serif',
  },
  // Prototype 2 — Chinese (Delhi): Wok Charcoal & Lacquer Crimson
  R003: {
    id: 'R003',
    isPrototype: true,
    monogram: 'RP',
    tagline: 'Smoky wok-tossed noodles, bold spices & Indo-Chinese classics',
    heroImage: '/images/dishes/veg-hakka-noodles.jpg',
    heroFromHex: '#231919',
    heroToHex: '#881337',
    accentHex: '#be123c',
    panelTintClass: 'bg-rose-50/35 border-rose-200/70',
    chipClass: 'bg-rose-400/20 text-rose-100 border-rose-300/35',
    pattern: 'lattice',
    headingStyle: 'modern',
  },
  // Prototype 3 — Biryani (Hyderabad): Royal Plum & Saffron Brass
  R004: {
    id: 'R004',
    isPrototype: true,
    monogram: 'RC',
    tagline: 'Slow-cooked dum biryanis layered with saffron & aromatic whole spices',
    heroImage: '/images/dishes/hyderabadi-chicken-biryani.jpg',
    heroFromHex: '#3b153c',
    heroToHex: '#92400e',
    accentHex: '#a16207',
    panelTintClass: 'bg-amber-50/40 border-amber-200/70',
    chipClass: 'bg-amber-300/20 text-amber-50 border-amber-200/40',
    pattern: 'arch',
    headingStyle: 'editorial',
  },
  // Prototype 4 — Street Food (Pune): Marigold & Masala Terracotta
  R005: {
    id: 'R005',
    isPrototype: true,
    monogram: 'TJ',
    tagline: 'Punchy street-side chaats, toasted pav & vibrant Pune bites',
    heroImage: '/images/dishes/vada-pav.jpg',
    heroFromHex: '#431407',
    heroToHex: '#b45309',
    accentHex: '#c2410c',
    panelTintClass: 'bg-orange-50/40 border-orange-200/70',
    chipClass: 'bg-yellow-300/20 text-yellow-50 border-yellow-200/40',
    pattern: 'stripes',
    headingStyle: 'bold',
  },
  // Prototype 5 — Healthy (Chennai): Botanical Sage & Fresh Teal
  R006: {
    id: 'R006',
    isPrototype: true,
    monogram: 'SH',
    tagline: 'Balanced grain bowls, vibrant sprouts & wholesome everyday plates',
    heroImage: '/images/dishes/quinoa-salad.jpg',
    heroFromHex: '#0f3d2e',
    heroToHex: '#115e59',
    accentHex: '#0f766e',
    panelTintClass: 'bg-teal-50/35 border-teal-200/70',
    chipClass: 'bg-emerald-300/20 text-emerald-50 border-emerald-200/40',
    pattern: 'botanical',
    headingStyle: 'clean',
  },
}

const CUISINE_FALLBACKS: Record<string, Omit<RestaurantTheme, 'id' | 'monogram' | 'tagline'>> = {
  biryani: {
    isPrototype: false,
    heroImage: '/images/dishes/veg-dum-biryani.jpg',
    heroFromHex: '#3f1d2e',
    heroToHex: '#854d0e',
    accentHex: '#a16207',
    panelTintClass: 'bg-stone-50/50 border-stone-200',
    chipClass: 'bg-white/15 text-white border-white/25',
    pattern: 'arch',
    headingStyle: 'editorial',
  },
  chinese: {
    isPrototype: false,
    heroImage: '/images/dishes/chilli-paneer.jpg',
    heroFromHex: '#27201e',
    heroToHex: '#7f1d1d',
    accentHex: '#991b1b',
    panelTintClass: 'bg-stone-50/50 border-stone-200',
    chipClass: 'bg-white/15 text-white border-white/25',
    pattern: 'lattice',
    headingStyle: 'modern',
  },
  'south indian': {
    isPrototype: false,
    heroImage: '/images/dishes/idli-sambar.jpg',
    heroFromHex: '#134e4a',
    heroToHex: '#92400e',
    accentHex: '#0f766e',
    panelTintClass: 'bg-stone-50/50 border-stone-200',
    chipClass: 'bg-white/15 text-white border-white/25',
    pattern: 'kolam',
    headingStyle: 'serif',
  },
  'north indian': {
    isPrototype: false,
    heroImage: '/images/dishes/paneer-butter-masala.jpg',
    heroFromHex: '#451a03',
    heroToHex: '#9a3412',
    accentHex: '#c2410c',
    panelTintClass: 'bg-stone-50/50 border-stone-200',
    chipClass: 'bg-white/15 text-white border-white/25',
    pattern: 'diamond',
    headingStyle: 'editorial',
  },
  'street food': {
    isPrototype: false,
    heroImage: '/images/dishes/pav-bhaji.jpg',
    heroFromHex: '#4a1d1f',
    heroToHex: '#c2410c',
    accentHex: '#ea580c',
    panelTintClass: 'bg-stone-50/50 border-stone-200',
    chipClass: 'bg-white/15 text-white border-white/25',
    pattern: 'stripes',
    headingStyle: 'bold',
  },
  desserts: {
    isPrototype: false,
    heroImage: '/images/dishes/rasmalai.jpg',
    heroFromHex: '#4a044e',
    heroToHex: '#9d174d',
    accentHex: '#be185d',
    panelTintClass: 'bg-stone-50/50 border-stone-200',
    chipClass: 'bg-white/15 text-white border-white/25',
    pattern: 'diamond',
    headingStyle: 'serif',
  },
  healthy: {
    isPrototype: false,
    heroImage: '/images/dishes/sprouts-chaat.jpg',
    heroFromHex: '#14532d',
    heroToHex: '#0f766e',
    accentHex: '#15803d',
    panelTintClass: 'bg-stone-50/50 border-stone-200',
    chipClass: 'bg-white/15 text-white border-white/25',
    pattern: 'botanical',
    headingStyle: 'clean',
  },
  seafood: {
    isPrototype: false,
    heroImage: '/images/dishes/fish-fry.jpg',
    heroFromHex: '#0c4a6e',
    heroToHex: '#155e75',
    accentHex: '#0369a1',
    panelTintClass: 'bg-stone-50/50 border-stone-200',
    chipClass: 'bg-white/15 text-white border-white/25',
    pattern: 'waves',
    headingStyle: 'clean',
  },
}

const DEFAULT_FALLBACK: Omit<RestaurantTheme, 'id' | 'monogram' | 'tagline'> = {
  isPrototype: false,
  heroImage: null,
  heroFromHex: '#292524',
  heroToHex: '#c2410c',
  accentHex: '#ea580c',
  panelTintClass: 'bg-stone-50/50 border-stone-200',
  chipClass: 'bg-white/15 text-white border-white/25',
  pattern: 'minimal',
  headingStyle: 'clean',
}

function buildMonogram(name: string): string {
  const words = name
    .replace(/\d+/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return 'TG'
}

export function getHeadingClasses(style: HeadingStyle): string {
  switch (style) {
    case 'serif':
      return 'font-serif tracking-tight'
    case 'editorial':
      return 'font-serif italic tracking-normal'
    case 'modern':
      return 'font-sans uppercase tracking-[0.08em]'
    case 'bold':
      return 'font-black tracking-tight'
    case 'clean':
      return 'font-bold tracking-tight'
  }
}

export function getRestaurantTheme(
  restaurant: Pick<RestaurantSummary, 'id' | 'name' | 'cuisine' | 'city'>,
): RestaurantTheme {
  const exact = PROTOTYPE_THEMES[restaurant.id]
  if (exact) return exact

  const base = CUISINE_FALLBACKS[restaurant.cuisine.trim().toLowerCase()] ?? DEFAULT_FALLBACK
  return {
    id: restaurant.id,
    monogram: buildMonogram(restaurant.name),
    tagline: `${restaurant.cuisine} kitchen in ${restaurant.city}`,
    ...base,
  }
}
