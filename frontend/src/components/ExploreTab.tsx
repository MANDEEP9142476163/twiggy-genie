import { useEffect, useState } from 'react'
import { Flame, Plus, Search, ShieldAlert, Star } from 'lucide-react'
import type { MenuResponse, RestaurantSummary, User } from '../types'
import { api } from '../api/client'

const CITIES = ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune']
const CUISINES = ['', 'South Indian', 'North Indian', 'Chinese', 'Biryani', 'Street Food', 'Healthy', 'Desserts', 'Seafood']

interface Props {
  token: string
  user: User
  onAddDish: (dishId: string, restaurantId: string) => void
}

export function ExploreTab({ token, user, onAddDish }: Props) {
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
            <div className="p-4 border-b border-stone-100 bg-stone-50/70 space-y-2">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-base text-stone-900">
                    {selectedMenu.restaurant.name} <span className="text-xs font-mono text-stone-400">({selectedMenu.restaurant.id})</span>
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">{selectedMenu.restaurant.safe_description}</p>
                </div>
                {!selectedMenu.restaurant.is_open && (
                  <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700">Closed</span>
                )}
              </div>
              {selectedMenu.security_notice && (
                <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-900">
                  <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>{selectedMenu.security_notice}</span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-stone-100 px-4">
              {selectedMenu.dishes.map((d) => {
                const blocked = !d.diet_compatible || !d.allergen_safe || !selectedMenu.restaurant.is_open
                return (
                  <div key={d.id} className={`py-3 flex items-center justify-between gap-3 ${blocked ? 'opacity-55' : ''}`}>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${d.veg_type === 'veg' ? 'bg-emerald-600' : d.veg_type === 'egg' ? 'bg-amber-500' : 'bg-red-600'}`} />
                        <p className="font-semibold text-sm text-stone-900 truncate">{d.name}</p>
                        <span className="text-[10px] font-mono text-stone-400">{d.id}</span>
                        {d.jain_friendly && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">Jain</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-stone-500">
                        <span className="font-semibold text-stone-800">₹{d.price}</span>
                        <span>· ETA ~{d.eta_minutes}m</span>
                        <span className="flex items-center gap-0.5">
                          · <Flame className="h-3 w-3 text-brand-500" /> {d.spice_level}/5
                        </span>
                        {d.allergens.length > 0 && (
                          <span className="text-red-600">· allergens: {d.allergens.join(', ')}</span>
                        )}
                      </div>
                      {blocked && d.blocked_reasons.length > 0 && (
                        <p className="text-[11px] text-amber-800 mt-0.5">{d.blocked_reasons[0]}</p>
                      )}
                    </div>
                    <button
                      disabled={blocked}
                      onClick={() => onAddDish(d.id, d.restaurant_id)}
                      className="shrink-0 flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:bg-stone-300 disabled:cursor-not-allowed"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
