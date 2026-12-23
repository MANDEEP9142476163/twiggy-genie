import type {
  AgentChatResponse,
  AgentStatus,
  Cart,
  DietType,
  MenuResponse,
  Order,
  OrderPreview,
  RestaurantSummary,
  TokenResponse,
  ToolTraceEntry,
  User,
} from '../types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

function buildHeaders(token: string | null, extra: Record<string, string> = {}): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  return headers
}

async function parseError(resp: Response): Promise<string> {
  try {
    const data = await resp.json()
    if (typeof data?.detail === 'string') return data.detail
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      const messages = data.detail.map((item: { loc?: Array<string | number>; msg?: string }) => {
        const field = Array.isArray(item?.loc) ? String(item.loc[item.loc.length - 1] ?? '') : ''
        const rawMsg = (item?.msg || 'Invalid value').replace(/^Value error,\s*/i, '')
        if (!field || field === 'body') return rawMsg
        const label = field.replace(/_/g, ' ')
        return `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${rawMsg}`
      })
      return messages.join(' • ')
    }
    if (typeof data?.detail?.message === 'string') return data.detail.message
    if (typeof data?.message === 'string') return data.message
  } catch {
    // ignore JSON parse failure
  }
  return `Request failed (${resp.status})`
}

async function request<T>(path: string, token: string | null, init: RequestInit = {}): Promise<T> {
  const resp = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: buildHeaders(token, (init.headers as Record<string, string>) || {}),
  })
  if (!resp.ok) {
    throw new Error(await parseError(resp))
  }
  return resp.json() as Promise<T>
}

export const api = {
  getAgentStatus: () => request<AgentStatus>('/api/agent/status', null),

  register: (payload: {
    email: string
    password: string
    name: string
    diet: DietType
    allergens: string[]
    budget?: number | null
    city: string
    address?: string
  }) => request<TokenResponse>('/api/auth/register', null, { method: 'POST', body: JSON.stringify(payload) }),

  login: (email: string, password: string) =>
    request<TokenResponse>('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email, password }) }),

  createEvalToken: (payload: {
    diet: DietType
    allergens: string[]
    city: string
    budget?: number | null
    name?: string
  }) => request<TokenResponse>('/api/eval/token', null, { method: 'POST', body: JSON.stringify(payload) }),

  getProfile: (token: string) => request<User>('/api/profile', token),

  updateProfile: (
    token: string,
    payload: {
      name?: string
      diet?: DietType
      allergens?: string[]
      budget?: number | null
      clear_budget?: boolean
      city?: string
      address?: string
    },
  ) => request<User>('/api/profile', token, { method: 'PUT', body: JSON.stringify(payload) }),

  listRestaurants: (token: string, params: Record<string, string | number | boolean | undefined> = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v))
    })
    return request<RestaurantSummary[]>(`/api/restaurants?${qs.toString()}`, token)
  },

  getMenu: (token: string, restaurantId: string, includeIncompatible = false) =>
    request<MenuResponse>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?include_incompatible=${includeIncompatible}`,
      token,
    ),

  getCart: (token: string) => request<Cart>('/api/cart', token),

  addToCart: (token: string, dishId: string, quantity = 1, replaceCart = false) =>
    request<Cart>('/api/cart/items', token, {
      method: 'POST',
      body: JSON.stringify({ dish_id: dishId, quantity, replace_cart: replaceCart }),
    }),

  updateCartItem: (token: string, dishId: string, quantity: number) =>
    request<Cart>(`/api/cart/items/${encodeURIComponent(dishId)}`, token, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  clearCart: (token: string) => request<Cart>('/api/cart', token, { method: 'DELETE' }),

  previewOrder: (token: string, deliveryAddress?: string) =>
    request<OrderPreview>('/api/cart/preview', token, {
      method: 'POST',
      body: JSON.stringify({ delivery_address: deliveryAddress || undefined }),
    }),

  placeOrder: (token: string, confirmationId: string, userConfirmed: boolean, highValueConfirmed: boolean) =>
    request<Order>('/api/orders', token, {
      method: 'POST',
      body: JSON.stringify({
        confirmation_id: confirmationId,
        user_confirmed: userConfirmed,
        high_value_confirmed: highValueConfirmed,
      }),
    }),

  listOrders: (token: string) => request<Order[]>('/api/orders', token),

  cancelOrder: (token: string, orderId: string, reason = 'Cancelled by user') =>
    request<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, token, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getHistory: (token: string, sessionId = 'default') =>
    request<
      Array<{
        id: string
        role: 'user' | 'assistant'
        content: string
        tool_trace: ToolTraceEntry[]
        provider: string | null
      }>
    >(`/api/agent/history?session_id=${encodeURIComponent(sessionId)}`, token),

  clearHistory: (token: string, sessionId = 'default') =>
    request<{ ok: boolean }>(`/api/agent/history?session_id=${encodeURIComponent(sessionId)}`, token, {
      method: 'DELETE',
    }),

  async streamChat(
    token: string,
    body: {
      message: string
      session_id: string
      confirmed_confirmation_id?: string
      high_value_confirmed?: boolean
    },
    handlers: {
      onToolCall?: (entry: ToolTraceEntry) => void
      onDelta?: (text: string) => void
      onDone?: (resp: AgentChatResponse) => void
    },
  ): Promise<void> {
    const resp = await fetch(`${API_BASE}/api/agent/chat/stream`, {
      method: 'POST',
      headers: buildHeaders(token, { Accept: 'text/event-stream' }),
      body: JSON.stringify(body),
    })
    if (!resp.ok || !resp.body) {
      throw new Error(await parseError(resp))
    }
    const reader = resp.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const blocks = buffer.split('\n\n')
      buffer = blocks.pop() || ''

      for (const block of blocks) {
        let eventName = 'message'
        let dataLine = ''
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim()
          if (line.startsWith('data:')) dataLine += line.slice(5).trim()
        }
        if (!dataLine) continue
        const parsed = JSON.parse(dataLine)
        if (eventName === 'tool_call') handlers.onToolCall?.(parsed as ToolTraceEntry)
        else if (eventName === 'delta') handlers.onDelta?.(parsed.text || '')
        else if (eventName === 'done') handlers.onDone?.(parsed as AgentChatResponse)
      }
    }
  },
}
