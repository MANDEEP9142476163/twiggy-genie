export type DietType = 'veg' | 'jain' | 'egg' | 'nonveg'

export interface User {
  id: string
  email: string
  name: string
  diet: DietType
  allergens: string[]
  budget: number | null
  city: string
  address: string
  lat: number
  lng: number
  is_eval: boolean
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  user: User
}

export interface RestaurantSummary {
  id: string
  name: string
  city: string
  cuisine: string
  description: string
  safe_description: string
  injection_detected: boolean
  injection_flags: string[]
  lat: number
  lng: number
  rating: number
  open_hours: string
  is_open: boolean
  price_band: number
  distance_km: number | null
  travel_minutes: number | null
  estimated_min_eta_minutes: number | null
  matching_dish_count: number | null
}

export interface Dish {
  id: string
  restaurant_id: string
  restaurant_name: string | null
  restaurant_city: string | null
  restaurant_is_open: boolean | null
  name: string
  veg_type: 'veg' | 'egg' | 'nonveg'
  jain_friendly: boolean
  spice_level: number
  allergens: string[]
  price: number
  prep_minutes: number
  rating: number
  eta_minutes: number | null
  diet_compatible: boolean
  allergen_safe: boolean
  blocked_reasons: string[]
}

export interface MenuResponse {
  restaurant: RestaurantSummary
  dishes: Dish[]
  filtered_out_count: number
  applied_diet: string | null
  excluded_allergens: string[]
  security_notice: string | null
}

export interface CartItem {
  id: string
  dish_id: string
  dish_name: string
  restaurant_id: string
  restaurant_name: string
  veg_type: string
  jain_friendly: boolean
  spice_level: number
  allergens: string[]
  quantity: number
  unit_price: number
  line_total: number
  prep_minutes: number
}

export interface Cart {
  restaurant_id: string | null
  restaurant_name: string | null
  restaurant_is_open: boolean | null
  items: CartItem[]
  item_count: number
  subtotal: number
  delivery_fee: number
  tax: number
  total: number
  eta_minutes: number | null
  distance_km: number | null
  budget: number | null
  budget_exceeded: boolean
  requires_high_value_confirm: boolean
  warnings: string[]
}

export interface OrderPreview {
  confirmation_id: string
  expires_at: string
  expires_in_seconds: number
  restaurant_id: string
  restaurant_name: string
  items: CartItem[]
  subtotal: number
  delivery_fee: number
  tax: number
  total: number
  delivery_address: string
  eta_minutes: number
  distance_km: number | null
  budget: number | null
  budget_exceeded: boolean
  requires_high_value_confirm: boolean
  high_value_threshold: number
  warnings: string[]
  confirmation_prompt: string
}

export interface OrderEvent {
  status: string
  message: string
  created_at: string
}

export interface Order {
  id: string
  user_id: string
  restaurant_id: string
  restaurant_name: string
  status: 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED'
  items: CartItem[]
  subtotal: number
  delivery_fee: number
  tax: number
  total: number
  delivery_address: string
  eta_minutes: number
  remaining_eta_minutes: number | null
  cancellable: boolean
  notes: string | null
  confirmation_id: string
  cancelled_at: string | null
  created_at: string
  updated_at: string
  events: OrderEvent[]
}

export interface ToolTraceEntry {
  tool: string
  arguments: Record<string, unknown>
  status: 'ok' | 'blocked' | 'error'
  duration_ms: number
  summary: string
  result_preview?: unknown
}

export interface AgentChatResponse {
  session_id: string
  reply: string
  provider: string
  is_fallback: boolean
  tool_trace: ToolTraceEntry[]
  cart: Cart | null
  pending_preview: OrderPreview | null
  latest_order: Order | null
  suggested_actions: string[]
  needs_clarification: boolean
  refused_or_alternative: boolean
  warnings: string[]
}

export interface AgentStatus {
  provider: string
  model: string
  is_fallback: boolean
  gemini_configured: boolean
  openai_compatible_configured: boolean
}

export interface ChatBubble {
  id: string
  role: 'user' | 'assistant'
  content: string
  tool_trace?: ToolTraceEntry[]
  provider?: string
  is_fallback?: boolean
  needs_clarification?: boolean
  refused_or_alternative?: boolean
  warnings?: string[]
  suggested_actions?: string[]
  pending_preview?: OrderPreview | null
}
