export type Side = 'bride' | 'groom'
export type VenueType = 'hall' | 'home' | 'roof' | 'street' | 'farmhouse' | 'other'

export interface Wedding {
  id: string
  side: Side
  couple_names: string
  city: string | null
  total_budget: number
  monthly_income: number | null
  saved_so_far: number
  gold_rate_per_tola: number | null
  created_at: string
}

export interface WeddingEvent {
  id: string
  wedding_id: string
  name: string
  starts_at: string | null
  venue: string | null
  venue_type: VenueType
  sort: number
}

export interface BudgetItem {
  id: string
  event_id: string | null
  category: string
  label: string
  planned: number
  spent: number
  gold_tola: number | null
}

export interface Loan {
  id: string
  lender_name: string
  amount: number
  taken_on: string | null
  due_on: string | null
  repaid: number
  note: string | null
}

export interface Guest {
  id: string
  name: string
  phone: string | null
  family_group: string | null
}

export interface Invite {
  id: string
  guest_id: string
  event_id: string
  invite_token: string
  template: 'classic' | 'floral'
  first_opened_at: string | null
  open_count: number
  rsvp_status: 'yes' | 'no' | 'maybe' | null
  rsvp_count: number | null
  rsvp_note: string | null
  rsvp_at: string | null
}

export interface Salami {
  id: string
  event_id: string | null
  giver_name: string
  amount: number
  relation: string | null
  received_at: string
  note: string | null
}

export interface InviteStats {
  invited: number
  opened: number
  unopened: number
  coming: number
  yes: number
  no: number
  maybe: number
}

export interface LayoutItem {
  id: string
  sprite: string // id from public/planner/sprites.json
  x: number // tiles
  y: number // tiles
  rot: 0 | 90
}

export interface LayoutShape {
  kind: 'rect' | 'L'
  w: number // tiles (1 tile = 2 ft)
  d: number
  cut?: { w: number; d: number } // L-shape: the top-right corner removed
}

export interface Layout {
  id: string
  event_id: string
  shape: LayoutShape
  items: LayoutItem[]
  updated_at: string | null
}

export interface WeddingBundle {
  wedding: Wedding
  events: WeddingEvent[]
  budget_items: BudgetItem[]
  loans: Loan[]
  guests: Guest[]
  invites: Invite[]
  invite_stats: InviteStats
  salami: Salami[]
  salami_total: number
  layouts?: Layout[]
}

export interface NewEvent {
  name: string
  starts_at: string // ISO
  venue: string
  venue_type: VenueType
}

export interface NewWedding {
  side: Side
  couple_names: string
  city: string
  total_budget: number
  monthly_income: number | null
  saved_so_far: number
  gold_rate_per_tola: number | null
  events: NewEvent[]
}

export type Template = 'classic' | 'floral'
export type RsvpStatus = 'yes' | 'no' | 'maybe'

export interface RsvpReply {
  rsvp_status: RsvpStatus
  rsvp_count: number | null
  rsvp_note: string | null
}

/** What get_invite returns to a guest. Never includes admin data or other guests. */
export interface PublicInvite {
  couple_names: string
  side: Side
  city: string | null
  event_name: string
  starts_at: string | null
  venue: string | null
  venue_type: VenueType
  template: Template
  guest_name: string
  rsvp_status: RsvpStatus | null
  rsvp_count: number | null
  rsvp_note: string | null
  rsvp_at: string | null
}
