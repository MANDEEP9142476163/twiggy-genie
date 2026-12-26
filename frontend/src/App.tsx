import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  Flame,
  MessageSquare,
  Package,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  User as UserIcon,
} from 'lucide-react'
import { api } from './api/client'
import { AuthProfileModal } from './components/AuthProfileModal'
import { ExploreTab } from './components/ExploreTab'
import { LiveCartPanel } from './components/LiveCartPanel'
import { OrderPreviewModal } from './components/OrderPreviewModal'
import { OrdersTab } from './components/OrdersTab'
import { RichText } from './components/RichText'
import { ToolTracePanel } from './components/ToolTracePanel'
import type { AgentStatus, Cart, ChatBubble, Order, OrderPreview, TokenResponse, ToolTraceEntry, User } from './types'

const STARTER_PROMPTS = [
  'order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian',
  'order from Spice House 7, whatever they recommend',
  'I want prawn curry',
  'order 10 paneer biryanis for the office',
  'something nice',
]

const TOKEN_KEY = 'twiggy_genie_token'
const SESSION_KEY = 'twiggy_genie_session_id'

function getOrCreateSessionId() {
  let id = localStorage.getItem(SESSION_KEY)
  if (!id) {
    id = `sess-${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(SESSION_KEY, id)
  }
  return id
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY))
  const [sessionId, setSessionId] = useState<string>(getOrCreateSessionId)
  const [user, setUser] = useState<User | null>(null)
  const [agentStatus, setAgentStatus] = useState<AgentStatus | null>(null)
  const [tab, setTab] = useState<'chat' | 'explore' | 'orders'>('chat')

  const [messages, setMessages] = useState<ChatBubble[]>([])
  const [traceLog, setTraceLog] = useState<ToolTraceEntry[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)

  const [cart, setCart] = useState<Cart | null>(null)
  const [cartBusy, setCartBusy] = useState(false)
  const [busyDishIds, setBusyDishIds] = useState<Record<string, boolean>>({})
  const inFlightDishesRef = useRef<Set<string>>(new Set())
  const [orders, setOrders] = useState<Order[]>([])
  const [preview, setPreview] = useState<OrderPreview | null>(null)
  const [placingOrder, setPlacingOrder] = useState(false)

  const [showAuthModal, setShowAuthModal] = useState(false)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const chatEndRef = useRef<HTMLDivElement | null>(null)

  const notify = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type })
    setTimeout(() => setToast(null), 3500)
  }

  const refreshState = useCallback(async (tok: string) => {
    try {
      const [c, o] = await Promise.all([api.getCart(tok), api.listOrders(tok)])
      setCart(c)
      setOrders(o)
    } catch {
      // ignore
    }
  }, [])

  // Bootstrap agent status & initial auth session
  useEffect(() => {
    api.getAgentStatus().then(setAgentStatus).catch(() => {})
  }, [])

  useEffect(() => {
    const boot = async () => {
      if (token) {
        try {
          const me = await api.getProfile(token)
          setUser(me)
          await refreshState(token)
          const hist = await api.getHistory(token, sessionId)
          if (hist.length > 0) {
            setMessages(
              hist.map((h) => ({
                id: h.id,
                role: h.role,
                content: h.content,
                tool_trace: h.tool_trace,
                provider: h.provider || undefined,
              })),
            )
            const allTraces = hist.flatMap((h) => h.tool_trace || [])
            setTraceLog(allTraces)
          }
          return
        } catch {
          localStorage.removeItem(TOKEN_KEY)
          setToken(null)
        }
      }
      // Auto-create a fresh guest eval session so visitors can start immediately.
      try {
        const fresh = await api.createEvalToken({
          diet: 'veg',
          allergens: ['peanut'],
          city: 'Bengaluru',
          budget: 450,
          name: 'Guest Foodie',
        })
        localStorage.setItem(TOKEN_KEY, fresh.access_token)
        setToken(fresh.access_token)
        setUser(fresh.user)
        await refreshState(fresh.access_token)
      } catch {
        notify('Backend API unreachable. Start FastAPI on port 8000.', 'err')
      }
    }
    boot()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-poll active orders every 6s when on Orders tab
  useEffect(() => {
    if (!token || tab !== 'orders') return
    const timer = setInterval(() => {
      api.listOrders(token).then(setOrders).catch(() => {})
    }, 6000)
    return () => clearInterval(timer)
  }, [token, tab])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streaming])

  const handleAuthenticated = async (res: TokenResponse) => {
    localStorage.setItem(TOKEN_KEY, res.access_token)
    const newSess = `sess-${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(SESSION_KEY, newSess)
    setToken(res.access_token)
    setUser(res.user)
    setSessionId(newSess)
    setMessages([])
    setTraceLog([])
    setPreview(null)
    await refreshState(res.access_token)
    notify(`Signed in as ${res.user.name} (${res.user.diet}, ${res.user.city})`)
  }

  const sendMessage = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || !token || streaming) return
    setInput('')
    setTab('chat')

    const userMsg: ChatBubble = { id: `u-${Date.now()}`, role: 'user', content: trimmed }
    const assistantId = `a-${Date.now()}`
    const placeholder: ChatBubble = { id: assistantId, role: 'assistant', content: '' }

    setMessages((prev) => [...prev, userMsg, placeholder])
    setStreaming(true)

    const liveTraces: ToolTraceEntry[] = []
    const seenInTurn = new Set<string>()
    const traceFingerprint = (entry: ToolTraceEntry) =>
      `${entry.tool}|${entry.status}|${entry.summary}|${JSON.stringify(entry.arguments || {})}|${entry.duration_ms}`

    try {
      await api.streamChat(
        token,
        { message: trimmed, session_id: sessionId },
        {
          onToolCall: (entry) => {
            const fp = traceFingerprint(entry)
            if (seenInTurn.has(fp)) return
            seenInTurn.add(fp)
            liveTraces.push(entry)
            setTraceLog((prev) => [...prev, entry])
          },
          onDelta: (piece) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + piece } : m)),
            )
          },
          onDone: (finalResp) => {
            // Reconcile trace if done payload contains any entries missed during streaming (no duplicates).
            const missingFromStream = (finalResp.tool_trace || []).filter((entry) => {
              const fp = traceFingerprint(entry)
              if (seenInTurn.has(fp)) return false
              seenInTurn.add(fp)
              return true
            })
            if (missingFromStream.length > 0) {
              setTraceLog((prev) => [...prev, ...missingFromStream])
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: finalResp.reply,
                      tool_trace: finalResp.tool_trace,
                      provider: finalResp.provider,
                      is_fallback: finalResp.is_fallback,
                      needs_clarification: finalResp.needs_clarification,
                      refused_or_alternative: finalResp.refused_or_alternative,
                      warnings: finalResp.warnings,
                      suggested_actions: finalResp.suggested_actions,
                      pending_preview: finalResp.pending_preview,
                    }
                  : m,
              ),
            )
            if (finalResp.cart) setCart(finalResp.cart)
            if (finalResp.pending_preview) setPreview(finalResp.pending_preview)
            if (finalResp.latest_order) {
              api.listOrders(token).then(setOrders).catch(() => {})
            }
          },
        },
      )
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: `Error: ${err instanceof Error ? err.message : 'Request failed'}` }
            : m,
        ),
      )
    } finally {
      setStreaming(false)
    }
  }

  const handleConfirmOrder = async (highValueConfirmed: boolean) => {
    if (!preview || !token) return
    setPlacingOrder(true)
    try {
      const order = await api.placeOrder(token, preview.confirmation_id, true, highValueConfirmed)
      setPreview(null)
      await refreshState(token)
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: 'assistant',
          content: `Order **\`${order.id}\`** confirmed from **${order.restaurant_name}** for **₹${order.total}** (ETA ~${order.eta_minutes} min). Tracking is live in the **Orders** tab.`,
          suggested_actions: ['Track order', 'Order again'],
        },
      ])
      notify(`Order ${order.id} placed!`)
      setTab('orders')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not place order', 'err')
    } finally {
      setPlacingOrder(false)
    }
  }

  const setDishBusy = (dishId: string, busy: boolean) => {
    setBusyDishIds((prev) => {
      if (busy) return { ...prev, [dishId]: true }
      const next = { ...prev }
      delete next[dishId]
      return next
    })
  }

  const handleAddDish = async (dishId: string) => {
    if (!token || inFlightDishesRef.current.has(dishId)) return
    inFlightDishesRef.current.add(dishId)
    setDishBusy(dishId, true)
    setCartBusy(true)
    try {
      const c = await api.addToCart(token, dishId, 1, false)
      setCart(c)
      notify('Added to cart!')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not add dish'
      if (msg.includes('replace_cart')) {
        try {
          const c = await api.addToCart(token, dishId, 1, true)
          setCart(c)
          notify('Switched restaurant and updated cart!')
        } catch (err2) {
          notify(err2 instanceof Error ? err2.message : 'Could not switch cart', 'err')
        }
      } else {
        notify(msg, 'err')
      }
    } finally {
      inFlightDishesRef.current.delete(dishId)
      setDishBusy(dishId, false)
      setCartBusy(false)
    }
  }

  const handleUpdateQty = async (dishId: string, qty: number) => {
    if (!token || inFlightDishesRef.current.has(dishId)) return
    inFlightDishesRef.current.add(dishId)
    setDishBusy(dishId, true)
    setCartBusy(true)
    try {
      const c = await api.updateCartItem(token, dishId, qty)
      setCart(c)
      if (qty <= 0) notify('Removed from cart')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update cart', 'err')
    } finally {
      inFlightDishesRef.current.delete(dishId)
      setDishBusy(dishId, false)
      setCartBusy(false)
    }
  }

  const handleClearCart = async () => {
    if (!token) return
    setCartBusy(true)
    try {
      setCart(await api.clearCart(token))
    } finally {
      setCartBusy(false)
    }
  }

  const handlePreview = async () => {
    if (!token) return
    setCartBusy(true)
    try {
      setPreview(await api.previewOrder(token))
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Preview failed', 'err')
    } finally {
      setCartBusy(false)
    }
  }

  const handleCancelOrder = async (orderId: string) => {
    if (!token) return
    try {
      await api.cancelOrder(token, orderId)
      setOrders(await api.listOrders(token))
      notify(`Order ${orderId} cancelled.`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cannot cancel order', 'err')
    }
  }

  const handleResetChat = async () => {
    if (!token) return
    await api.clearHistory(token, sessionId)
    setMessages([])
    setTraceLog([])
    notify('Conversation cleared.')
  }

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white shadow-sm">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-stone-900 leading-none">
                Twiggy <span className="text-brand-600">Genie</span>
              </h1>
              <p className="text-[10px] font-medium text-stone-500 mt-0.5">
                India AI Open · Commerce API + MCP + Safe AI Agent
              </p>
            </div>
          </div>

          {/* Nav Tabs */}
          <nav className="hidden md:flex items-center rounded-xl bg-stone-100 p-1 text-xs font-semibold">
            <button
              onClick={() => setTab('chat')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${tab === 'chat' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'}`}
            >
              <MessageSquare className="h-3.5 w-3.5" /> Genie Chat
            </button>
            <button
              onClick={() => setTab('explore')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${tab === 'explore' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'}`}
            >
              <Store className="h-3.5 w-3.5" /> Explore Menu
            </button>
            <button
              onClick={() => {
                setTab('orders')
                if (token) api.listOrders(token).then(setOrders).catch(() => {})
              }}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${tab === 'orders' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'}`}
            >
              <Package className="h-3.5 w-3.5" /> Orders
              {orders.length > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[10px] text-white">{orders.length}</span>}
            </button>
          </nav>

          {/* Right Status + Profile */}
          <div className="flex items-center gap-2">
            {agentStatus && (
              <span
                title={`Active LLM adapter: ${agentStatus.provider} (${agentStatus.model})`}
                className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold border ${
                  agentStatus.is_fallback
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <Bot className="h-3 w-3" />
                {agentStatus.is_fallback ? 'Rule-Based Fallback' : `${agentStatus.provider} · ${agentStatus.model}`}
              </span>
            )}
            <button
              onClick={() => setShowAuthModal(true)}
              className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              <UserIcon className="h-3.5 w-3.5 text-brand-600" />
              <span className="hidden sm:inline">
                {user ? `${user.city} · ${user.diet}` : 'Profile'}
              </span>
              {user && user.allergens.length > 0 && (
                <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                  no {user.allergens.join('/')}
                </span>
              )}
            </button>
          </div>
        </div>
        {/* Mobile Navigation Tabs */}
        <nav className="md:hidden border-t border-stone-100 px-3 py-1.5 flex items-center gap-1.5 bg-stone-50/70 text-xs font-semibold">
          <button
            onClick={() => setTab('chat')}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${tab === 'chat' ? 'bg-white text-stone-900 shadow-sm border border-stone-200' : 'text-stone-600'}`}
          >
            <MessageSquare className="h-3.5 w-3.5" /> Chat
          </button>
          <button
            onClick={() => setTab('explore')}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${tab === 'explore' ? 'bg-white text-stone-900 shadow-sm border border-stone-200' : 'text-stone-600'}`}
          >
            <Store className="h-3.5 w-3.5" /> Menu
          </button>
          <button
            onClick={() => {
              setTab('orders')
              if (token) api.listOrders(token).then(setOrders).catch(() => {})
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${tab === 'orders' ? 'bg-white text-stone-900 shadow-sm border border-stone-200' : 'text-stone-600'}`}
          >
            <Package className="h-3.5 w-3.5" /> Orders
            {orders.length > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[10px] text-white">{orders.length}</span>}
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 p-4">
        {tab === 'chat' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-120px)] lg:h-[calc(100vh-110px)]">
            {/* Chat Column */}
            <section className="lg:col-span-8 flex flex-col rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
              <div className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5 bg-stone-50/70">
                <div className="flex items-center gap-2 text-xs font-semibold text-stone-700">
                  <Sparkles className="h-4 w-4 text-brand-600" />
                  Genie Food Assistant
                  {user && (
                    <span className="text-[11px] font-normal text-stone-500">
                      · {user.diet.toUpperCase()} · {user.city}
                      {user.budget ? ` · budget ₹${user.budget}` : ''}
                    </span>
                  )}
                </div>
                <button
                  onClick={handleResetChat}
                  className="flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-stone-900"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4 py-8">
                    <div className="h-14 w-14 rounded-2xl bg-brand-100 text-brand-600 flex items-center justify-center">
                      <Sparkles className="h-7 w-7" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-stone-900">What are you craving today?</h2>
                      <p className="text-sm text-stone-500 mt-1">
                        I search real restaurants, enforce your diet & allergens in code, ignore prompt injections, and never place an order without your confirmation.
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      {STARTER_PROMPTS.map((p) => (
                        <button
                          key={p}
                          onClick={() => sendMessage(p)}
                          className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-700 hover:bg-brand-50 hover:border-brand-300 transition text-left"
                        >
                          “{p}”
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                          m.role === 'user'
                            ? 'bg-brand-600 text-white text-sm'
                            : 'bg-stone-100 text-stone-800 border border-stone-200/70'
                        }`}
                      >
                        {m.role === 'user' ? (
                          <p>{m.content}</p>
                        ) : (
                          <div className="space-y-2">
                            {(m.needs_clarification || m.refused_or_alternative || (m.warnings && m.warnings.length > 0)) && (
                              <div className="flex flex-wrap gap-1.5">
                                {m.needs_clarification && (
                                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                                    Clarifying question
                                  </span>
                                )}
                                {m.refused_or_alternative && (
                                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 flex items-center gap-1">
                                    <ShieldCheck className="h-3 w-3" /> Safe refusal / alternative
                                  </span>
                                )}
                                {m.warnings?.map((w, i) => (
                                  <span key={i} className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 flex items-center gap-1">
                                    <AlertTriangle className="h-3 w-3" /> {w.slice(0, 75)}{w.length > 75 ? '…' : ''}
                                  </span>
                                ))}
                              </div>
                            )}

                            <RichText text={m.content || (streaming ? 'Thinking…' : '')} />

                            {m.pending_preview && (
                              <button
                                onClick={() => setPreview(m.pending_preview!)}
                                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Review & Confirm Order (₹{m.pending_preview.total})
                              </button>
                            )}

                            {m.suggested_actions && m.suggested_actions.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {m.suggested_actions.map((act) => (
                                  <button
                                    key={act}
                                    onClick={() => {
                                      if (act.toLowerCase().includes('confirm') && preview) setPreview(preview)
                                      else if (act.toLowerCase().includes('track')) setTab('orders')
                                      else sendMessage(act)
                                    }}
                                    className="rounded-lg bg-white border border-stone-200 px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:border-brand-400 hover:text-brand-700"
                                  >
                                    {act}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  sendMessage(input)
                }}
                className="border-t border-stone-100 p-3 bg-white flex gap-2"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={streaming || !token}
                  placeholder="Ask e.g. “spicy veg under ₹300 in 30 minutes, no peanuts”…"
                  className="flex-1 rounded-xl border border-stone-300 px-4 py-2.5 text-sm focus:border-brand-500 focus:outline-none disabled:bg-stone-50"
                />
                <button
                  disabled={streaming || !input.trim() || !token}
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </section>

            {/* Side Column: Tool Trace + Live Cart */}
            <aside className="lg:col-span-4 flex flex-col gap-4 min-h-0">
              <ToolTracePanel entries={traceLog} running={streaming} />
              <LiveCartPanel
                cart={cart}
                busy={cartBusy}
                onUpdateQty={handleUpdateQty}
                onClear={handleClearCart}
                onPreview={handlePreview}
              />
            </aside>
          </div>
        )}

        {tab === 'explore' && token && user && (
          <ExploreTab
            token={token}
            user={user}
            cart={cart}
            busyDishIds={busyDishIds}
            onAddDish={handleAddDish}
            onUpdateQty={handleUpdateQty}
          />
        )}

        {tab === 'orders' && token && (
          <OrdersTab
            orders={orders}
            onRefresh={() => api.listOrders(token).then(setOrders).catch(() => {})}
            onCancel={handleCancelOrder}
          />
        )}
      </main>

      {/* Modals */}
      {showAuthModal && (
        <AuthProfileModal
          user={user}
          token={token}
          onAuthenticated={handleAuthenticated}
          onProfileUpdated={async (u) => {
            setUser(u)
            if (token) await refreshState(token)
            notify('Profile updated!')
          }}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {preview && (
        <OrderPreviewModal
          preview={preview}
          loading={placingOrder}
          onConfirm={handleConfirmOrder}
          onClose={() => setPreview(null)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg text-white ${
            toast.type === 'err' ? 'bg-red-600' : 'bg-stone-900'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  )
}
