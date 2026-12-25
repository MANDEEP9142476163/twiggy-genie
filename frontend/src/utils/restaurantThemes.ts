import registryRaw from '../data/restaurantThemeRegistry.json'
import type { RestaurantSummary } from '../types'

export type ThemePattern =
  | 'kolam'
  | 'arch'
  | 'lattice'
  | 'stripes'
  | 'botanical'
  | 'waves'
  | 'diamond'
  | 'dots'
  | 'minimal'

export type HeadingStyle = 'serif' | 'editorial' | 'modern' | 'bold' | 'clean'

export type MarkFrame =
  | 'rounded-dashed'
  | 'circle-ring'
  | 'octa-corner'
  | 'double-border'
  | 'diamond-inset'
  | 'arc-badge'

export interface RestaurantThemeConfig {
  monogram: string
  tagline: string
  heroImage: string | null
  heroFromHex: string
  heroToHex: string
  accentHex: string
  pattern: ThemePattern
  headingStyle: HeadingStyle
  markFrame: MarkFrame
}

export interface RestaurantTheme extends RestaurantThemeConfig {
  id: string
  /** Whether the restaurant has an individually configured registry identity. */
  isCustomIdentity: boolean
}

const REGISTRY = registryRaw as Record<string, RestaurantThemeConfig>

export const TOTAL_REGISTERED_THEMES = Object.keys(REGISTRY).length

const DEFAULT_THEME: RestaurantThemeConfig = {
  monogram: 'TG',
  tagline: 'Freshly prepared kitchen favourites',
  heroImage: null,
  heroFromHex: '#292524',
  heroToHex: '#9a3412',
  accentHex: '#c2410c',
  pattern: 'minimal',
  headingStyle: 'clean',
  markFrame: 'rounded-dashed',
}

function buildMonogram(name: string): string {
  const words = name.replace(/\d+/g, '').trim().split(/\s+/).filter(Boolean)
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
      return 'font-sans uppercase tracking-[0.07em]'
    case 'bold':
      return 'font-black tracking-tight'
    case 'clean':
      return 'font-bold tracking-tight'
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return `rgba(234, 88, 12, ${alpha})`
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function getPriceBandLabel(band: number): string {
  if (band <= 1) return '₹ Value'
  if (band === 2) return '₹₹ Moderate'
  if (band === 3) return '₹₹₹ Premium'
  return '₹₹₹₹ Fine'
}

export function getRestaurantTheme(
  restaurant: Pick<RestaurantSummary, 'id' | 'name' | 'cuisine' | 'city'>,
): RestaurantTheme {
  const cfg = REGISTRY[restaurant.id]
  if (cfg) {
    return {
      id: restaurant.id,
      isCustomIdentity: true,
      ...cfg,
    }
  }
  return {
    id: restaurant.id,
    isCustomIdentity: false,
    ...DEFAULT_THEME,
    monogram: buildMonogram(restaurant.name),
    tagline: `${restaurant.cuisine} kitchen in ${restaurant.city}`,
  }
}
