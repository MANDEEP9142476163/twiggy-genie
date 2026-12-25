import type { MarkFrame, RestaurantTheme } from '../utils/restaurantThemes'

interface Props {
  theme: RestaurantTheme
  name: string
  size?: 'sm' | 'lg'
}

function FrameOverlay({ frame }: { frame: MarkFrame }) {
  switch (frame) {
    case 'rounded-dashed':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-30" fill="none">
          <rect x="6" y="6" width="52" height="52" rx="12" stroke="white" strokeWidth="1.5" strokeDasharray="4 3" />
        </svg>
      )
    case 'circle-ring':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-35" fill="none">
          <circle cx="32" cy="32" r="24" stroke="white" strokeWidth="1.5" />
          <circle cx="32" cy="32" r="19" stroke="white" strokeWidth="0.9" strokeDasharray="3 2" />
        </svg>
      )
    case 'octa-corner':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-35" fill="none">
          <path d="M18 6 H46 L58 18 V46 L46 58 H18 L6 46 V18 Z" stroke="white" strokeWidth="1.4" />
        </svg>
      )
    case 'double-border':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-35" fill="none">
          <rect x="5" y="5" width="54" height="54" rx="10" stroke="white" strokeWidth="1.4" />
          <rect x="10" y="10" width="44" height="44" rx="7" stroke="white" strokeWidth="0.9" />
        </svg>
      )
    case 'diamond-inset':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-30" fill="none">
          <path d="M32 5 L59 32 L32 59 L5 32 Z" stroke="white" strokeWidth="1.3" />
        </svg>
      )
    case 'arc-badge':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-35" fill="none">
          <path d="M12 46 A22 22 0 1 1 52 46" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="16" y1="52" x2="48" y2="52" stroke="white" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      )
  }
}

/**
 * Stylized monogram brand mark generated purely from each restaurant's own name & unique theme.
 * Never imitates or misrepresents any real-world third-party restaurant logo.
 */
export function RestaurantBrandMark({ theme, name, size = 'sm' }: Props) {
  const dim =
    size === 'lg'
      ? `h-14 w-14 sm:h-16 sm:w-16 ${theme.markFrame === 'circle-ring' ? 'rounded-full' : 'rounded-2xl'}`
      : `h-10 w-10 ${theme.markFrame === 'circle-ring' ? 'rounded-full' : 'rounded-xl'}`
  const textSize = size === 'lg' ? 'text-lg sm:text-xl' : 'text-xs'
  const headingFont =
    theme.headingStyle === 'serif' || theme.headingStyle === 'editorial'
      ? 'font-serif'
      : 'font-extrabold'

  return (
    <div
      aria-label={`${name} brand mark`}
      data-mark-frame={theme.markFrame}
      className={`relative shrink-0 ${dim} flex items-center justify-center overflow-hidden shadow-md ring-2 ring-white/80 select-none`}
      style={{
        background: `linear-gradient(135deg, ${theme.heroFromHex}, ${theme.heroToHex})`,
      }}
    >
      <FrameOverlay frame={theme.markFrame} />
      <span className={`relative z-10 ${headingFont} ${textSize} tracking-wider text-white drop-shadow-sm`}>
        {theme.monogram}
      </span>
    </div>
  )
}
