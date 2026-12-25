import { useEffect, useState } from 'react'
import { Clock, MapPin, ShieldAlert, Star } from 'lucide-react'
import type { RestaurantSummary } from '../types'
import { getHeadingClasses, getPriceBandLabel, type RestaurantTheme, type ThemePattern } from '../utils/restaurantThemes'
import { RestaurantBrandMark } from './RestaurantBrandMark'

interface MenuCounts {
  parentCount: number
  totalVariants: number
  collapsedIdentical: number
  renderedRows: number
  safetyBlocked: number
  selectable: number
  isOpen: boolean
}

interface Props {
  restaurant: RestaurantSummary
  theme: RestaurantTheme
  menuCounts: MenuCounts | null
  securityNotice: string | null
}

function HeroPattern({ pattern }: { pattern: ThemePattern }) {
  switch (pattern) {
    case 'kolam':
      return (
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-15" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="pat-kolam" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M20 4 L36 20 L20 36 L4 20 Z" fill="none" stroke="white" strokeWidth="1" />
              <circle cx="20" cy="20" r="4" fill="none" stroke="white" strokeWidth="1" />
              <circle cx="20" cy="20" r="1.2" fill="white" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pat-kolam)" />
        </svg>
      )
    case 'arch':
      return (
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-15" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="pat-arch" width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M0 36 Q18 4 36 36" fill="none" stroke="white" strokeWidth="1.2" />
              <circle cx="18" cy="14" r="1.5" fill="white" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pat-arch)" />
        </svg>
      )
    case 'lattice':
      return (
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-15" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="pat-lattice" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M0 14 H28 M14 0 V28 M0 0 L28 28 M28 0 L0 28" stroke="white" strokeWidth="0.6" fill="none" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pat-lattice)" />
        </svg>
      )
    case 'stripes':
      return (
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="pat-stripes" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
              <rect width="6" height="20" fill="white" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pat-stripes)" />
        </svg>
      )
    case 'botanical':
      return (
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-15" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="pat-botanical" width="44" height="44" patternUnits="userSpaceOnUse">
              <path d="M22 6 C30 14 30 26 22 36 C14 26 14 14 22 6 Z" fill="none" stroke="white" strokeWidth="1" />
              <line x1="22" y1="6" x2="22" y2="36" stroke="white" strokeWidth="0.7" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pat-botanical)" />
        </svg>
      )
    case 'waves':
      return (
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-15" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="pat-waves" width="48" height="20" patternUnits="userSpaceOnUse">
              <path d="M0 10 Q12 2 24 10 T48 10" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pat-waves)" />
        </svg>
      )
    case 'diamond':
      return (
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-12" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="pat-diamond" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M16 2 L30 16 L16 30 L2 16 Z" fill="none" stroke="white" strokeWidth="0.9" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pat-diamond)" />
        </svg>
      )
    case 'dots':
      return (
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-15" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="pat-dots" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="6" cy="6" r="1.4" fill="white" />
              <circle cx="18" cy="18" r="1.4" fill="white" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pat-dots)" />
        </svg>
      )
    default:
      return null
  }
}

export function RestaurantHeroBanner({ restaurant, theme, menuCounts, securityNotice }: Props) {
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [theme.heroImage, restaurant.id])

  const showHeroPhoto = Boolean(theme.heroImage) && !imgFailed

  return (
    <div className="shrink-0 border-b border-stone-200/80 bg-white">
      {/* Visual Hero */}
      <div
        data-testid="restaurant-hero"
        data-theme-id={theme.id}
        data-custom-identity={theme.isCustomIdentity ? 'true' : 'false'}
        data-pattern={theme.pattern}
        data-heading-style={theme.headingStyle}
        className="relative overflow-hidden px-4 py-4 sm:px-5 sm:py-5 text-white transition-colors duration-200"
        style={{
          background: `linear-gradient(125deg, ${theme.heroFromHex} 0%, ${theme.heroToHex} 100%)`,
        }}
      >
        {showHeroPhoto && (
          <img
            src={theme.heroImage!}
            alt={`${restaurant.name} cuisine banner`}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-35 mix-blend-luminosity scale-[1.02]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: `linear-gradient(110deg, ${theme.heroFromHex}eb 0%, ${theme.heroFromHex}c7 48%, ${theme.heroToHex}a6 100%)`,
          }}
        />
        <HeroPattern pattern={theme.pattern} />

        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <RestaurantBrandMark theme={theme} name={restaurant.name} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-lg sm:text-xl leading-tight text-white drop-shadow-sm ${getHeadingClasses(theme.headingStyle)}`}>
                  {restaurant.name}
                </h3>
                <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-[10px] text-white/90 border border-white/20">
                  {restaurant.id}
                </span>
                <span className="inline-flex items-center rounded-full bg-white/15 border border-white/25 px-2 py-0.5 text-[10px] font-medium text-white/95">
                  {getPriceBandLabel(restaurant.price_band)}
                </span>
              </div>

              <p className="mt-1 text-xs text-white/85 line-clamp-2 max-w-xl">{theme.tagline}</p>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-white">
                  {restaurant.cuisine}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-white">
                  <MapPin className="h-3 w-3 opacity-85" />
                  {restaurant.city}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-0.5 text-white font-semibold shadow-sm">
                  <Star className="h-3 w-3 fill-white text-white" />
                  {restaurant.rating.toFixed(1)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-white">
                  <Clock className="h-3 w-3 opacity-85" />
                  {restaurant.estimated_min_eta_minutes ? `~${restaurant.estimated_min_eta_minutes}m ETA` : restaurant.open_hours}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold ${
                    restaurant.is_open
                      ? 'bg-emerald-400/25 border border-emerald-200/40 text-emerald-50'
                      : 'bg-red-500/90 text-white'
                  }`}
                >
                  {restaurant.is_open ? 'Open Now' : 'Closed'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Description, Counts & Safety Notice Strip */}
      <div className="px-4 py-2.5 space-y-1.5 bg-white">
        {menuCounts && (
          <p data-testid="menu-header-counts" className="text-xs text-stone-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="font-semibold text-stone-900">
              {menuCounts.parentCount} parent {menuCounts.parentCount === 1 ? 'dish' : 'dishes'}
            </span>
            <span>· {menuCounts.totalVariants} original {menuCounts.totalVariants === 1 ? 'variant' : 'variants'}</span>
            <span>
              · <span className={menuCounts.selectable > 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                {menuCounts.selectable} selectable
              </span>
            </span>
            {menuCounts.isOpen ? (
              <span>· {menuCounts.safetyBlocked} blocked by safety profile</span>
            ) : (
              <span className="font-medium text-red-700">
                · Restaurant closed
                {menuCounts.safetyBlocked > 0
                  ? ` (${menuCounts.safetyBlocked} also blocked by safety profile)`
                  : ''}
              </span>
            )}
            {menuCounts.collapsedIdentical > 0 && (
              <span className="text-stone-500">
                · {menuCounts.collapsedIdentical} identical grouped ({menuCounts.renderedRows} rows shown)
              </span>
            )}
          </p>
        )}
        <p className="text-xs text-stone-500">{restaurant.safe_description}</p>
        {securityNotice && (
          <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{securityNotice}</span>
          </div>
        )}
      </div>
    </div>
  )
}
