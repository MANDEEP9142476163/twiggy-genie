import { useEffect, useState } from 'react'
import {
  CakeSlice,
  ChefHat,
  Cookie,
  Egg,
  Fish,
  Flame,
  Salad,
  Soup,
  UtensilsCrossed,
  Wheat,
} from 'lucide-react'
import type { Dish } from '../types'
import { getDishMedia, type PlaceholderCategory } from '../utils/dishMedia'

interface Props {
  dish: Pick<Dish, 'id' | 'name' | 'veg_type' | 'jain_friendly'>
  cuisine?: string | null
  blocked?: boolean
  /** Optional explicit override (also helpful for verifying fallback behavior). */
  imageSrcOverride?: string | null
}

function CategoryIcon({ category, className }: { category: PlaceholderCategory; className?: string }) {
  switch (category) {
    case 'biryani':
    case 'rice':
      return <Soup className={className} />
    case 'south_indian':
    case 'thali':
    case 'default':
      return <UtensilsCrossed className={className} />
    case 'north_indian':
      return <Flame className={className} />
    case 'chinese':
    case 'roll':
      return <ChefHat className={className} />
    case 'street_food':
      return <Cookie className={className} />
    case 'seafood':
      return <Fish className={className} />
    case 'healthy':
      return <Salad className={className} />
    case 'dessert':
      return <CakeSlice className={className} />
    case 'egg':
      return <Egg className={className} />
    case 'bread':
      return <Wheat className={className} />
  }
}

export function DishThumbnail({ dish, cuisine, blocked = false, imageSrcOverride }: Props) {
  const media = getDishMedia(dish, cuisine)
  const resolvedSrc = imageSrcOverride !== undefined ? imageSrcOverride : media.imageSrc
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [resolvedSrc])

  const showImage = Boolean(resolvedSrc) && !imgFailed

  return (
    <div
      className={`relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-xl border transition-opacity ${
        showImage
          ? 'border-stone-200 bg-stone-100'
          : `bg-gradient-to-br ${media.bgClass}`
      } ${blocked ? 'grayscale-[45%]' : ''}`}
      data-testid="dish-thumbnail"
      data-media-mode={showImage ? 'photo' : 'placeholder'}
    >
      {showImage ? (
        <img
          src={resolvedSrc!}
          alt={`${dish.name} (${dish.veg_type})`}
          loading="lazy"
          decoding="async"
          width={96}
          height={96}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center transition-transform duration-200 group-hover:scale-105"
        />
      ) : (
        <div
          role="img"
          aria-label={`${dish.name} – ${media.label}`}
          className={`flex h-full w-full flex-col items-center justify-center gap-1 px-1.5 text-center ${media.accentClass}`}
        >
          <CategoryIcon category={media.category} className="h-6 w-6 sm:h-7 sm:w-7 opacity-90" />
          <span className="text-[10px] font-semibold leading-tight tracking-tight opacity-90 line-clamp-2">
            {media.label}
          </span>
        </div>
      )}

      {/* Subtle diet indicator square (Indian food-app standard) */}
      <span
        title={`Diet: ${dish.veg_type}`}
        className="absolute left-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-[4px] bg-white/95 shadow-sm ring-1 ring-stone-200/80"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            dish.veg_type === 'veg'
              ? 'bg-emerald-600'
              : dish.veg_type === 'egg'
                ? 'bg-amber-500'
                : 'bg-red-600'
          }`}
        />
      </span>
    </div>
  )
}
