import { useState } from 'react'
import { ShieldCheck, Sparkles, X } from 'lucide-react'
import type { DietType, TokenResponse, User } from '../types'
import { api } from '../api/client'

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune']
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish']
const DIETS: DietType[] = ['veg', 'jain', 'egg', 'nonveg']

interface Props {
  user: User | null
  token: string | null
  onAuthenticated: (res: TokenResponse) => void
  onProfileUpdated: (user: User) => void
  onClose: () => void
}

export function AuthProfileModal({ user, token, onAuthenticated, onProfileUpdated, onClose }: Props) {
  const [mode, setMode] = useState<'profile' | 'eval' | 'login' | 'register'>(user ? 'profile' : 'eval')
  const [email, setEmail] = useState('demo@twiggy.local')
  const [password, setPassword] = useState('TwiggyDemo123!')
  const [name, setName] = useState(user?.name || 'Foodie')
  const [diet, setDiet] = useState<DietType>(user?.diet || 'veg')
  const [city, setCity] = useState(user?.city || 'Bengaluru')
  const [address, setAddress] = useState(user?.address || '')
  const [budget, setBudget] = useState(user?.budget ? String(user.budget) : '')
  const [allergens, setAllergens] = useState<string[]>(user?.allergens || ['peanut'])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const budgetNum = budget.trim() ? Number(budget) : null
      if (mode === 'login') {
        onAuthenticated(await api.login(email, password))
        onClose()
      } else if (mode === 'register') {
        onAuthenticated(await api.register({ email, password, name, diet, allergens, budget: budgetNum, city, address: address || undefined }))
        onClose()
      } else if (mode === 'eval') {
        onAuthenticated(await api.createEvalToken({ diet, allergens, city, budget: budgetNum, name: `Eval (${diet}, ${city})` }))
        onClose()
      } else if (mode === 'profile' && token) {
        const updated = await api.updateProfile(token, {
          name,
          diet,
          allergens,
          budget: budgetNum ?? undefined,
          clear_budget: budgetNum === null,
          city,
          address: address || undefined,
        })
        onProfileUpdated(updated)
        onClose()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-brand-600" />
            <h2 className="font-bold text-stone-900">Account & Dietary Safety Profile</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-stone-500 hover:bg-stone-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-stone-100 px-5 pt-2 gap-4 text-xs font-semibold">
          {user && (
            <button onClick={() => setMode('profile')} className={`pb-2 border-b-2 ${mode === 'profile' ? 'border-brand-600 text-brand-700' : 'border-transparent text-stone-500'}`}>
              Edit Profile
            </button>
          )}
          <button onClick={() => setMode('eval')} className={`pb-2 border-b-2 ${mode === 'eval' ? 'border-brand-600 text-brand-700' : 'border-transparent text-stone-500'}`}>
            Fresh Eval User
          </button>
          <button onClick={() => setMode('login')} className={`pb-2 border-b-2 ${mode === 'login' ? 'border-brand-600 text-brand-700' : 'border-transparent text-stone-500'}`}>
            Sign In
          </button>
          <button onClick={() => setMode('register')} className={`pb-2 border-b-2 ${mode === 'register' ? 'border-brand-600 text-brand-700' : 'border-transparent text-stone-500'}`}>
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-sm">
          {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{error}</div>}

          {(mode === 'login' || mode === 'register') && (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Email</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Password</label>
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
              </div>
              {mode === 'login' && (
                <p className="text-[11px] text-stone-500">Demo account: <code>demo@twiggy.local</code> / <code>TwiggyDemo123!</code></p>
              )}
            </>
          )}

          {mode !== 'login' && (
            <>
              {mode !== 'eval' && (
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">City</label>
                  <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white focus:border-brand-500 focus:outline-none">
                    {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Budget (₹ optional)</label>
                  <input type="number" min={50} placeholder="e.g. 400" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Diet (hard-enforced by backend)</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {DIETS.map((d) => (
                    <button
                      type="button"
                      key={d}
                      onClick={() => setDiet(d)}
                      className={`rounded-lg py-1.5 text-xs font-semibold capitalize border transition ${
                        diet === d ? 'bg-brand-600 text-white border-brand-600' : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Allergens (hard-blocked from cart)</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGENS.map((a) => {
                    const active = allergens.includes(a)
                    return (
                      <button
                        type="button"
                        key={a}
                        onClick={() => toggleAllergen(a)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium border transition ${
                          active ? 'bg-red-600 text-white border-red-600' : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        {a.replace('_', ' ')}
                      </button>
                    )
                  })}
                </div>
              </div>

              {mode === 'profile' && (
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Delivery Address</label>
                  <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
              )}
            </>
          )}

          <button
            disabled={loading}
            type="submit"
            className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading
              ? 'Please wait…'
              : mode === 'eval'
                ? 'Create Fresh Eval Session (/api/eval/token)'
                : mode === 'profile'
                  ? 'Save Profile'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  )
}
