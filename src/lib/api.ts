import { supabase } from './supabase'
import type { BudgetItem, Guest, Invite, Layout, LayoutItem, LayoutShape, Loan, NewWedding, PublicInvite, RsvpReply, Salami, Template, Wedding, WeddingBundle } from './types'

function fail(error: { message: string }): never {
  throw new Error(error.message)
}

export async function createWedding(payload: NewWedding): Promise<string> {
  const { data, error } = await (await supabase()).rpc('create_wedding', { payload })
  if (error) fail(error)
  return data as string
}

/** Returns null when the token doesn't match a wedding. */
export async function getWedding(adminToken: string): Promise<WeddingBundle | null> {
  const { data, error } = await (await supabase()).rpc('get_wedding', { p_admin_token: adminToken })
  if (error) fail(error)
  return (data as WeddingBundle | null) ?? null
}

// ---------- Guests & invites (planner side, admin token) ----------

export async function addGuests(adminToken: string, names: string[]): Promise<Guest[]> {
  const { data, error } = await (await supabase()).rpc('add_guests', { p_admin_token: adminToken, p_names: names })
  if (error) fail(error)
  return (data as Guest[]) ?? []
}

export async function upsertGuest(adminToken: string, guest: Partial<Guest> & { name: string }): Promise<Guest> {
  const { data, error } = await (await supabase()).rpc('upsert_guest', { p_admin_token: adminToken, payload: guest })
  if (error) fail(error)
  return data as Guest
}

export async function deleteGuest(adminToken: string, id: string): Promise<void> {
  const { error } = await (await supabase()).rpc('delete_guest', { p_admin_token: adminToken, p_id: id })
  if (error) fail(error)
}

/** One invite per (guest, event) pair; pairs that already exist are kept. Returns all invites. */
export async function createInvites(adminToken: string, guestIds: string[], eventIds: string[], template: Template): Promise<Invite[]> {
  const { data, error } = await (await supabase()).rpc('create_invites', {
    p_admin_token: adminToken,
    p_guest_ids: guestIds,
    p_event_ids: eventIds,
    p_template: template,
  })
  if (error) fail(error)
  return (data as Invite[]) ?? []
}

export async function setInviteTemplate(adminToken: string, id: string, template: Template): Promise<Invite> {
  const { data, error } = await (await supabase()).rpc('upsert_invite', { p_admin_token: adminToken, payload: { id, template } })
  if (error) fail(error)
  return data as Invite
}

export async function deleteInvite(adminToken: string, id: string): Promise<void> {
  const { error } = await (await supabase()).rpc('delete_invite', { p_admin_token: adminToken, p_id: id })
  if (error) fail(error)
}

// ---------- Public invitation card (invite token only, no admin data) ----------

export async function getInvite(inviteToken: string): Promise<PublicInvite | null> {
  const { data, error } = await (await supabase()).rpc('get_invite', { p_invite_token: inviteToken })
  if (error) fail(error)
  return (data as PublicInvite | null) ?? null
}

/** Client-side only, after the card has rendered (link-preview crawlers don't run JS). */
export async function markInviteOpened(inviteToken: string): Promise<void> {
  const { error } = await (await supabase()).rpc('mark_invite_opened', { p_invite_token: inviteToken })
  if (error) fail(error)
}

export async function submitRsvp(inviteToken: string, reply: RsvpReply): Promise<RsvpReply & { rsvp_at: string }> {
  const { data, error } = await (await supabase()).rpc('submit_rsvp', {
    p_invite_token: inviteToken,
    p_status: reply.rsvp_status,
    p_count: reply.rsvp_count,
    p_note: reply.rsvp_note,
  })
  if (error) fail(error)
  return data as RsvpReply & { rsvp_at: string }
}

// ---------- Wedding settings, budget and loans (admin token) ----------

export type WeddingPatch = Partial<Pick<Wedding, 'couple_names' | 'city' | 'total_budget' | 'monthly_income' | 'saved_so_far' | 'gold_rate_per_tola'>>

/** Only the keys given are changed. A new gold rate also re-prices gold items on the server. */
export async function updateWedding(adminToken: string, patch: WeddingPatch): Promise<Wedding> {
  const { data, error } = await (await supabase()).rpc('update_wedding', { p_admin_token: adminToken, payload: patch })
  if (error) fail(error)
  return data as Wedding
}

export async function upsertBudgetItem(adminToken: string, item: Partial<BudgetItem>): Promise<BudgetItem> {
  const { data, error } = await (await supabase()).rpc('upsert_budget_item', { p_admin_token: adminToken, payload: item })
  if (error) fail(error)
  return data as BudgetItem
}

export async function deleteBudgetItem(adminToken: string, id: string): Promise<void> {
  const { error } = await (await supabase()).rpc('delete_budget_item', { p_admin_token: adminToken, p_id: id })
  if (error) fail(error)
}

export async function upsertLoan(adminToken: string, loan: Partial<Loan>): Promise<Loan> {
  const { data, error } = await (await supabase()).rpc('upsert_loan', { p_admin_token: adminToken, payload: loan })
  if (error) fail(error)
  return data as Loan
}

export async function deleteLoan(adminToken: string, id: string): Promise<void> {
  const { error } = await (await supabase()).rpc('delete_loan', { p_admin_token: adminToken, p_id: id })
  if (error) fail(error)
}

// ---------- Salami (admin token) ----------

export async function upsertSalami(adminToken: string, entry: Partial<Salami>): Promise<Salami> {
  const { data, error } = await (await supabase()).rpc('upsert_salami', { p_admin_token: adminToken, payload: entry })
  if (error) fail(error)
  return data as Salami
}

export async function deleteSalami(adminToken: string, id: string): Promise<void> {
  const { error } = await (await supabase()).rpc('delete_salami', { p_admin_token: adminToken, p_id: id })
  if (error) fail(error)
}

// ---------- Layout planner (admin token, one layout per event) ----------

export async function upsertLayout(adminToken: string, eventId: string, shape: LayoutShape, items: LayoutItem[]): Promise<Layout> {
  const { data, error } = await (await supabase()).rpc('upsert_layout', {
    p_admin_token: adminToken,
    p_event_id: eventId,
    p_shape: shape,
    p_items: items,
  })
  if (error) fail(error)
  return data as Layout
}
