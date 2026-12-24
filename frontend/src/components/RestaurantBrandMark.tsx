import type { RestaurantTheme } from '../utils/restaurantThemes'

interface Props {
  theme: RestaurantTheme
  name: string
  size?: 'sm' | 'lg'
}

/**
 * Stylized monogram brand mark generated purely from the restaurant's own name & theme.
 * Never imitates or misrepresents any real-world third-party restaurant logo.
 */
export function RestaurantBrandMark({ theme, name, size = 'sm' }: Props) {
  const dim = size === 'lg' ? 'h-14 w-14 sm:h-16 sm:w-16 rounded-2xl' : 'h-10 w-10 rounded-xl'
  const textSize = size === 'lg' ? 'text-lg sm:text-xl' : 'text-xs'
  const headingFont =
    theme.headingStyle === 'serif' || theme.headingStyle === 'editorial'
      ? 'font-serif'
      : 'font-extrabold'

  return (
    <div
      aria-label={`${name} brand mark`}
      className={`relative shrink-0 ${dim} flex items-center justify-center overflow-hidden shadow-md ring-2 ring-white/80 select-none`}
      style={{
        background: `linear-gradient(135deg, ${theme.heroFromHex}, ${theme.heroToHex})`,
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="absolute inset-0 h-full w-full opacity-25"
        fill="none"
      >
        <rect x="6" y="6" width="52" height="52" rx="12" stroke="white" strokeWidth="1.5" strokeDasharray="4 3" />
        <circle cx="32" cy="32" r="21" stroke="white" strokeWidth="1" />
      </svg>
      <span className={`relative z-10 ${headingFont} ${textSize} tracking-wider text-white drop-shadow-sm`}>
        {theme.monogram}
      </span>
    </div>
  )
}
