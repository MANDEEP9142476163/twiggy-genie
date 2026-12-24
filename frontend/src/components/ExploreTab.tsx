import { useEffect, useMemo, useState } from 'react'
import { Clock, Flame, Search, ShieldAlert, Star } from 'lucide-react'
import type { Cart, MenuResponse, RestaurantSummary, User } from '../types'
import { api } from '../api/client'
import { DishQuantityControl } from './DishQuantityControl'
import { DishThumbnail } from './DishThumbnail'
import { extractPortionLabel, groupRestaurantDishes } from '../utils/menuGrouping'

const SPICE_LABELS: Record<number, string> = {
  0: 'No Spice',
  1: 'Mild',
  2: 'Light',
  3: 'Medium',
  4: 'Spicy',
  5: 'Fiery',
}

const CITIES = ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune']
const CUISINES = ['', 'South Indian', 'North Indian', 'Chinese', 'Biryani', 'Street Food', 'Healthy', 'Desserts', 'Seafood']

interface Props {
  token: string
  user: User
  cart: Cart | null
  busyDishIds: Record<string, boolean>
  onAddDish: (dishId: string, restaurantId: string) => void
  onUpdateQty: (dishId: string, quantity: number) => void
}

export function ExploreTab({ token, user, cart, busyDishIds, onAddDish, onUpdateQty }: Props) {
  const [selectedCity, setSelectedCity] = useState<string>(user.city)
  const [query, setQuery] = useState('')
  const [cuisine, setCuisine] = useState('')
  const [showClosed, setShowClosed] = useState(false)
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([])
  const [cityTotalCount, setCityTotalCount] = useState<number | null>(null)
  const [allCitiesTotalCount, setAllCitiesTotalCount] = useState<number | null>(null)
  const [selectedMenu, setSelectedMenu] = useState<MenuResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [menuLoading, setMenuLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Keep browse city synced when user switches profile city (without overwriting manual "all" browsing on mount)
  useEffect(() => {
    setSelectedCity(user.city)
  }, [user.city])

  // Fetch city & global totals only when token or selectedCity changes (not on every search keystroke).
  useEffect(() => {
    let active = true
    setCityTotalCount(null)
    const isAllCities = selectedCity === 'all'
    Promise.all([
      api.listRestaurants(token, { city: selectedCity, open_only: false, limit: isAllCities ? 200 : 100 }),
      api.listRestaurants(token, { city: 'all', open_only: false, limit: 200 }),
    ])
      .then(([cityAll, globalAll]) => {
        if (!active) return
        setCityTotalCount(cityAll.length)
        setAllCitiesTotalCount(globalAll.length)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [token, selectedCity])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    const isAllCities = selectedCity === 'all'
    api
      .listRestaurants(token, {
        city: selectedCity,
        cuisine: cuisine || undefined,
        query: query || undefined,
        open_only: !showClosed,
        limit: isAllCities ? 200 : 100,
      })
      .then((res) => {
        if (active) setRestaurants(res)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load restaurants.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token, selectedCity, user.diet, user.allergens.join(','), cuisine, query, showClosed])

  const openMenu = async (id: string) => {
    setMenuLoading(true)
    setError(null)
    try {
      const m = await api.getMenu(token, id, true)
      setSelectedMenu(m)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load menu.')
    } finally {
      setMenuLoading(false)
    }
  }

  const dishGroups = useMemo(
    () => (selectedMenu ? groupRestaurantDishes(selectedMenu.dishes) : []),
    [selectedMenu],
  )

  const cartQtyByDishId = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of cart?.items ?? []) {
      map.set(item.dish_id, item.quantity)
    }
    return map
  }, [cart])

  const menuCounts = useMemo(() => {
    if (!selectedMenu) return null
    const totalVariants = selectedMenu.dishes.length
    const collapsedIdentical = dishGroups.reduce((sum, g) => sum + g.collapsedIdenticalCount, 0)
    const renderedRows = dishGroups.reduce((sum, g) => sum + g.variants.length, 0)
    const safetyBlocked = selectedMenu.dishes.filter((d) => !d.diet_compatible || !d.allergen_safe).length
    const selectable = selectedMenu.restaurant.is_open ? totalVariants - safetyBlocked : 0
    return {
      parentCount: dishGroups.length,
      totalVariants,
      collapsedIdentical,
      renderedRows,
      safetyBlocked,
      selectable,
      isOpen: selectedMenu.restaurant.is_open,
    }
  }, [selectedMenu, dishGroups])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-140px)] lg:h-[calc(100vh-140px)]">
      {/* Restaurant List */}
      <div className="lg:col-span-5 flex flex-col rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
        <div className="p-3 border-b border-stone-100 space-y-2 bg-stone-50/70">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-stone-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={selectedCity === 'all' ? 'Search restaurants or dishes across all 6 cities…' : `Search restaurants or dishes in ${selectedCity}…`}
              className="w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter by city"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All Cities (6)</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Filter by cuisine"
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs focus:border-brand-500 focus:outline-none"
            >
              {CUISINES.map((c) => (
                <option key={c || 'all'} value={c}>{c || 'All cuisines'}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-stone-600">
            <span className="truncate">
              {selectedCity === 'all'
                ? `Showing ${restaurants.length} ${showClosed ? '' : 'open '}restaurants across All Cities${allCitiesTotalCount !== null ? ` (${allCitiesTotalCount} total)` : ''}`
                : `Showing ${restaurants.length} ${showClosed ? '' : 'open '}restaurants in ${selectedCity}${
                    cityTotalCount !== null && allCitiesTotalCount !== null
                      ? ` (${cityTotalCount} total; ${allCitiesTotalCount} across 6 cities)`
                      : allCitiesTotalCount !== null
                        ? ` (${allCitiesTotalCount} across 6 cities)`
                        : ''
                  }`}
            </span>
            <label className="flex items-center gap-1.5 text-xs text-stone-600 cursor-pointer shrink-0">
              <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} className="rounded" />
              Show closed
            </label>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
          {error && (
            <div className="m-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {loading ? (
            <p className="p-6 text-center text-sm text-stone-400">Loading restaurants…</p>
          ) : restaurants.length === 0 ? (
            <p className="p-6 text-center text-sm text-stone-400">No restaurants match these filters.</p>
          ) : (
            restaurants.map((r) => (
              <button
                key={r.id}
                onClick={() => openMenu(r.id)}
                className={`w-full text-left p-3.5 hover:bg-brand-50/40 transition ${
                  selectedMenu?.restaurant.id === r.id ? 'bg-brand-50/70 border-l-4 border-brand-600' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-stone-900">
                      {r.name} <span className="text-[11px] font-mono text-stone-400">{r.id}</span>
                    </p>
                    <p className="text-xs text-stone-500">
                      {selectedCity === 'all' ? `${r.city} · ` : ''}{r.cuisine} · {r.estimated_min_eta_minutes ? `~${r.estimated_min_eta_minutes}m ETA` : r.open_hours}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
                    <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                    {r.rating.toFixed(1)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {!r.is_open && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">CLOSED</span>
                  )}
                  {r.injection_detected && (
                    <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                      <ShieldAlert className="h-3 w-3" /> Untrusted text sanitized
                    </span>
                  )}
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-600">
                    {r.matching_dish_count ?? 0} safe dishes
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Menu Detail */}
      <div className="lg:col-span-7 flex flex-col rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
        {menuLoading ? (
          <p className="p-8 text-center text-sm text-stone-400">Loading menu…</p>
        ) : !selectedMenu ? (
          <div className="flex-1 flex items-center justify-center p-8 text-center text-sm text-stone-400">
            Select a restaurant to inspect its safety-filtered menu.
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-stone-100 bg-gradient-to-r from-brand-50/60 via-white to-stone-50/70 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base text-stone-900">
                      {selectedMenu.restaurant.name}
                    </h3>
                    <span className="text-[11px] font-mono text-stone-400">({selectedMenu.restaurant.id})</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                      {selectedMenu.restaurant.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {selectedMenu.restaurant.cuisine} · {selectedMenu.restaurant.city}
                  </p>
                  {menuCounts && (
                    <p data-testid="menu-header-counts" className="text-xs text-stone-600 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="font-semibold text-stone-800">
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
                  <p className="text-xs text-stone-600 mt-1">{selectedMenu.restaurant.safe_description}</p>
                </div>
                {!selectedMenu.restaurant.is_open && (
                  <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700">Closed</span>
                )}
              </div>
              {selectedMenu.security_notice && (
                <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-900">
                  <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>{selectedMenu.security_notice}</span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 bg-stone-50/40">
              {dishGroups.map((group) => {
                const isGrouped = group.variants.length > 1
                const primary = group.primaryDish
                const allBlocked = group.variants.every(
                  (v) => !v.diet_compatible || !v.allergen_safe || !selectedMenu.restaurant.is_open,
                )

                if (!isGrouped) {
                  const d = primary
                  const blocked = !d.diet_compatible || !d.allergen_safe || !selectedMenu.restaurant.is_open
                  const spiceLabel = SPICE_LABELS[d.spice_level] ?? `Level ${d.spice_level}`
                  const portionLabel = extractPortionLabel(d.name)
                  return (
                    <article
                      key={group.key}
                      data-testid="dish-card"
                      data-base-dish={group.displayName}
                      data-grouped="false"
                      data-variant-count="1"
                      className={`group rounded-2xl border bg-white p-3 shadow-sm transition hover:shadow-md ${
                        blocked
                          ? 'border-stone-200 bg-stone-50/70 opacity-75'
                          : 'border-stone-200/90 hover:border-brand-200'
                      }`}
                    >
                      <div className="flex gap-3">
                        <DishThumbnail
                          dish={d}
                          cuisine={selectedMenu.restaurant.cuisine}
                          blocked={blocked}
                        />

                        <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-sm text-stone-900 leading-snug">{group.displayName}</p>
                              <span className="rounded-full bg-stone-100 border border-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                                {portionLabel}
                              </span>
                              <span className="text-[10px] font-mono text-stone-400">{d.id}</span>
                              <span className="rounded-full bg-stone-100 border border-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium capitalize text-stone-600">
                                {d.veg_type}
                              </span>
                              {d.jain_friendly && (
                                <span className="rounded-full bg-emerald-100 border border-emerald-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  Jain
                                </span>
                              )}
                              {group.collapsedIdenticalCount > 0 && (
                                <span
                                  title={`Identical listing grouped: keeps ${d.id} (also ${group.collapsedDuplicateIds.join(', ')})`}
                                  className="rounded-full bg-stone-100 border border-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-500"
                                >
                                  {group.collapsedIdenticalCount} identical grouped
                                </span>
                              )}
                            </div>
                            {portionLabel !== 'Base' && (
                              <p className="text-[11px] text-stone-500 mt-0.5">{d.name}</p>
                            )}

                            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-600">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-stone-400" />
                                {d.eta_minutes !== null ? `~${d.eta_minutes}m (${d.prep_minutes}m prep)` : `${d.prep_minutes}m prep`}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  d.spice_level >= 4
                                    ? 'text-red-600'
                                    : d.spice_level >= 2
                                      ? 'text-brand-600'
                                      : 'text-stone-500'
                                }`}
                                title={`Spice level ${d.spice_level} out of 5`}
                              >
                                <Flame className="h-3.5 w-3.5" />
                                {spiceLabel} ({d.spice_level}/5)
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-emerald-700 font-medium">
                                <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                                {d.rating.toFixed(1)}
                              </span>
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              {d.allergens.length > 0 ? (
                                <>
                                  <span className="text-[11px] font-medium text-red-700">Allergens:</span>
                                  {d.allergens.map((allergen) => (
                                    <span
                                      key={allergen}
                                      className="rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-semibold text-red-700"
                                    >
                                      {allergen.replace('_', ' ')}
                                    </span>
                                  ))}
                                </>
                              ) : (
                                <span className="rounded-full bg-stone-100 border border-stone-200/80 px-2 py-0.5 text-[10px] font-medium text-stone-500">
                                  No allergens listed
                                </span>
                              )}
                            </div>

                            {blocked && d.blocked_reasons.length > 0 && (
                              <p className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200/80 px-2 py-1 text-[11px] font-medium text-amber-900">
                                {d.blocked_reasons[0]}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-100">
                            <span className="text-sm sm:text-base font-bold text-stone-900">₹{d.price}</span>
                            <DishQuantityControl
                              dishId={d.id}
                              restaurantId={d.restaurant_id}
                              quantity={cartQtyByDishId.get(d.id) ?? 0}
                              blocked={blocked}
                              busy={Boolean(busyDishIds[d.id])}
                              onAdd={onAddDish}
                              onUpdateQty={onUpdateQty}
                            />
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                }

                // Multi-variant parent card: ONE card per unique base dish, compact selectable rows inside.
                return (
                  <article
                    key={group.key}
                    data-testid="dish-card"
                    data-base-dish={group.displayName}
                    data-grouped="true"
                    data-variant-count={group.variants.length}
                    className={`group rounded-2xl border bg-white p-3 shadow-sm transition hover:shadow-md ${
                      allBlocked
                        ? 'border-stone-200 bg-stone-50/70 opacity-80'
                        : 'border-stone-200/90 hover:border-brand-200'
                    }`}
                  >
                    <div className="flex gap-3">
                      <DishThumbnail
                        dish={primary}
                        cuisine={selectedMenu.restaurant.cuisine}
                        blocked={allBlocked}
                      />

                      <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="font-bold text-sm sm:text-[15px] text-stone-900 leading-snug">{group.displayName}</h4>
                          <span className="rounded-full bg-brand-50 border border-brand-200 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
                            {group.variants.length} variants
                          </span>
                          {group.uniformDiet && (
                            <span className="rounded-full bg-stone-100 border border-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium capitalize text-stone-600">
                              {group.uniformDiet}
                            </span>
                          )}
                          {group.allJainFriendly && (
                            <span className="rounded-full bg-emerald-100 border border-emerald-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Jain
                            </span>
                          )}
                          {group.collapsedIdenticalCount > 0 && (
                            <span
                              title={`Identical listing grouped: keeps lowest ID (also ${group.collapsedDuplicateIds.join(', ')})`}
                              className="rounded-full bg-stone-100 border border-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-500"
                            >
                              {group.collapsedIdenticalCount} identical grouped
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-stone-800">
                          {group.hasPriceRange ? `₹${group.minPrice} – ₹${group.maxPrice}` : `₹${group.minPrice}`}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Select a variant below — each option adds its exact dish ID to cart
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 divide-y divide-stone-100 rounded-xl border border-stone-200/80 bg-stone-50/40 overflow-hidden">
                      {group.variants.map((v) => {
                        const blocked = !v.diet_compatible || !v.allergen_safe || !selectedMenu.restaurant.is_open
                        const spiceLabel = SPICE_LABELS[v.spice_level] ?? `Level ${v.spice_level}`
                        const portionLabel = extractPortionLabel(v.name)
                        return (
                          <div
                            key={v.id}
                            data-testid="dish-variant-row"
                            data-dish-id={v.id}
                            className={`px-2.5 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 transition ${
                              blocked
                                ? 'bg-stone-50/90 opacity-75'
                                : 'bg-white/80 hover:bg-brand-50/35'
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold border ${
                                    portionLabel === 'Base'
                                      ? 'bg-stone-100 text-stone-700 border-stone-200'
                                      : portionLabel === 'Special'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : portionLabel === 'Combo'
                                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                                          : 'bg-sky-50 text-sky-700 border-sky-200'
                                  }`}
                                >
                                  {portionLabel}
                                </span>
                                <span className="font-semibold text-stone-800 truncate">{v.name}</span>
                                <span className="text-[10px] font-mono text-stone-400">{v.id}</span>
                                <span className="rounded-full bg-stone-50 border border-stone-200 px-1.5 py-0.5 text-[10px] font-medium capitalize text-stone-600">
                                  {v.veg_type}
                                </span>
                                {v.jain_friendly && (
                                  <span className="rounded-full bg-emerald-100 border border-emerald-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Jain
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-stone-600">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-stone-400" />
                                  {v.eta_minutes !== null ? `~${v.eta_minutes}m (${v.prep_minutes}m prep)` : `${v.prep_minutes}m prep`}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-0.5 font-medium ${
                                    v.spice_level >= 4
                                      ? 'text-red-600'
                                      : v.spice_level >= 2
                                        ? 'text-brand-600'
                                        : 'text-stone-500'
                                  }`}
                                >
                                  <Flame className="h-3 w-3" />
                                  {spiceLabel} ({v.spice_level}/5)
                                </span>
                                <span className="inline-flex items-center gap-0.5 text-emerald-700 font-medium">
                                  <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                                  {v.rating.toFixed(1)}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1">
                                {v.allergens.length > 0 ? (
                                  <>
                                    <span className="text-[10px] font-medium text-red-700">Allergens:</span>
                                    {v.allergens.map((allergen) => (
                                      <span
                                        key={allergen}
                                        className="rounded-full bg-red-50 border border-red-200 px-1.5 py-0.5 text-[10px] font-semibold text-red-700"
                                      >
                                        {allergen.replace('_', ' ')}
                                      </span>
                                    ))}
                                  </>
                                ) : (
                                  <span className="rounded-full bg-stone-50 border border-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                                    No allergens listed
                                  </span>
                                )}
                              </div>

                              {blocked && v.blocked_reasons.length > 0 && (
                                <p className="rounded-md bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                  {v.blocked_reasons[0]}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-0.5 sm:pt-0">
                              <span className="text-sm font-bold text-stone-900">₹{v.price}</span>
                              <DishQuantityControl
                                dishId={v.id}
                                restaurantId={v.restaurant_id}
                                quantity={cartQtyByDishId.get(v.id) ?? 0}
                                blocked={blocked}
                                busy={Boolean(busyDishIds[v.id])}
                                compact
                                onAdd={onAddDish}
                                onUpdateQty={onUpdateQty}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </article>
                )
              })}
              <p className="pt-2 pb-1 text-center text-[10px] text-stone-400">
                Dish photographs via Wikimedia Commons (CC BY / CC BY-SA).{' '}
                <a
                  href="/images/dishes/ATTRIBUTION.json"
                  target="_blank"
                  rel="noreferrer"
                  className="underline hover:text-stone-600"
                >
                  View image credits
                </a>
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
