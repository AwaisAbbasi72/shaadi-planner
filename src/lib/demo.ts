// The "Ayesha & Hamza" demo wedding (groom's side), built in code so it works without the database.
// Dates are relative to today so the countdowns are always live. Edits in demo mode stay in memory.
import type { BudgetItem, Guest, Invite, InviteStats, Layout, LayoutItem, Loan, PublicInvite, RsvpReply, Salami, WeddingBundle, WeddingEvent } from './types'

export const DEMO_TOKEN = 'demo'
export const isDemoInvite = (token: string) => token.startsWith('demo-')

// Opens and RSVPs on demo cards are kept for this browser session, so the planner view reflects them.
const DEMO_INVITES = 'shaadi.demoInvites'
type InvitePatch = Partial<Pick<Invite, 'first_opened_at' | 'open_count' | 'rsvp_status' | 'rsvp_count' | 'rsvp_note' | 'rsvp_at'>>

function readPatches(): Record<string, InvitePatch> {
  try {
    return JSON.parse(sessionStorage.getItem(DEMO_INVITES) || '{}')
  } catch {
    return {}
  }
}
function writePatch(token: string, patch: InvitePatch) {
  try {
    const all = readPatches()
    all[token] = { ...all[token], ...patch }
    sessionStorage.setItem(DEMO_INVITES, JSON.stringify(all))
  } catch {
    /* ignore */
  }
}

// The demo bundle lives in memory for this tab, so edits survive moving between screens (not a reload).
let cache: WeddingBundle | null = null
export function getDemo(): WeddingBundle {
  return (cache ??= makeDemo())
}
export function setDemo(b: WeddingBundle) {
  cache = b
}
function patchCached(token: string, patch: InvitePatch) {
  if (!cache) return
  const invites = cache.invites.map((i) => (i.invite_token === token ? { ...i, ...patch } : i))
  cache = { ...cache, invites, invite_stats: inviteStats(invites) }
}

/** Demo version of get_invite: the same safe fields, nothing else. */
export function demoGetInvite(token: string): PublicInvite | null {
  const d = getDemo()
  const inv = d.invites.find((i) => i.invite_token === token)
  if (!inv) return null
  const ev = d.events.find((e) => e.id === inv.event_id)!
  const g = d.guests.find((x) => x.id === inv.guest_id)!
  return {
    couple_names: d.wedding.couple_names,
    side: d.wedding.side,
    city: d.wedding.city,
    event_name: ev.name,
    starts_at: ev.starts_at,
    venue: ev.venue,
    venue_type: ev.venue_type,
    template: inv.template,
    guest_name: g.name,
    rsvp_status: inv.rsvp_status,
    rsvp_count: inv.rsvp_count,
    rsvp_note: inv.rsvp_note,
    rsvp_at: inv.rsvp_at,
  }
}

export function demoMarkOpened(token: string) {
  const inv = getDemo().invites.find((i) => i.invite_token === token)
  if (!inv) return
  const patch = { first_opened_at: inv.first_opened_at ?? new Date().toISOString(), open_count: inv.open_count + 1 }
  writePatch(token, patch)
  patchCached(token, patch)
}

export function demoSubmitRsvp(token: string, r: RsvpReply) {
  const rsvp_at = new Date().toISOString()
  const rsvp_count = r.rsvp_status === 'no' ? 0 : Math.min(Math.max(r.rsvp_count ?? 1, 0), 50)
  const patch = { rsvp_status: r.rsvp_status, rsvp_count, rsvp_note: r.rsvp_note || null, rsvp_at }
  writePatch(token, patch)
  patchCached(token, patch)
  return { ...r, rsvp_count, rsvp_at }
}
const WID = 'demo-wedding'

/** Local date `days` from today at hh:mm. */
function at(days: number, hh: number, mm = 0): Date {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(hh, mm, 0, 0)
  return d
}
const iso = (d: Date) => d.toISOString()
const day = (d: Date) => iso(d).slice(0, 10)

/** Totals the dashboard shows; same rules as the get_wedding RPC. */
export function inviteStats(invites: Invite[]): InviteStats {
  const opened = invites.filter((i) => i.first_opened_at).length
  return {
    invited: invites.length,
    opened,
    unopened: invites.length - opened,
    coming: invites.filter((i) => i.rsvp_status === 'yes').reduce((s, i) => s + (i.rsvp_count ?? 0), 0),
    yes: invites.filter((i) => i.rsvp_status === 'yes').length,
    no: invites.filter((i) => i.rsvp_status === 'no').length,
    maybe: invites.filter((i) => i.rsvp_status === 'maybe').length,
  }
}

const GUESTS: [string, string][] = [
  ['Khalid Uncle & family', 'Dadhyal'], ['Tariq Mamu & family', 'Nanihal'], ['Nasreen Khala & family', 'Nanihal'],
  ['Imran Chacha & family', 'Dadhyal'], ['Shazia Phuppo & family', 'Dadhyal'], ['Bilal Bhai & Sana', 'Cousins'],
  ['Usman & Hira', 'Cousins'], ['Faisal Bhai & family', 'Cousins'], ['Zainab Apa & family', 'Cousins'],
  ['Rashid Sahib & family', 'Neighbours'], ['Mrs. Qureshi', 'Neighbours'], ['Butt family', 'Neighbours'],
  ['Saleem Uncle', 'Neighbours'], ['Asad (office)', 'Hamza’s friends'], ['Omer & Maryam', 'Hamza’s friends'],
  ['Danish', 'Hamza’s friends'], ['Hassan & family', 'Hamza’s friends'], ['Talha', 'Hamza’s friends'],
  ['Saad & Aleena', 'Hamza’s friends'], ['Ali Raza', 'Hamza’s friends'], ['Sir Javed & family', 'Abu’s colleagues'],
  ['Mr. & Mrs. Malik', 'Abu’s colleagues'], ['Chaudhry Sahib & family', 'Abu’s colleagues'], ['Naveed Sahib', 'Abu’s colleagues'],
  ['Ammi’s school friends', 'Ammi’s friends'], ['Rubina Aunty & family', 'Ammi’s friends'], ['Farzana Aunty', 'Ammi’s friends'],
  ['Kausar Aunty & family', 'Ammi’s friends'], ['Moulvi Sahib', 'Masjid'], ['Akbar Nana & Nani', 'Nanihal'],
  ['Saima Mumani & kids', 'Nanihal'], ['Waqas & family', 'Nanihal'], ['Adeel & Rabia', 'Cousins'],
  ['Hamid Taya & family', 'Dadhyal'], ['Sobia Bhabhi & kids', 'Dadhyal'], ['Kamran Bhai', 'Cousins'],
  ['Nadia & Fahad', 'Cousins'], ['Ahmed Sahib & family', 'Neighbours'], ['Raheel', 'Hamza’s friends'],
  ['Mehwish Aunty & family', 'Ammi’s friends'],
]

const SALAMI: [string, number, string | null][] = [
  ['Tariq Mamu', 25000, 'Mamu'], ['Nasreen Khala', 20000, 'Khala'], ['Imran Chacha', 15000, 'Chacha'],
  ['Shazia Phuppo', 10000, 'Phuppo'], ['Akbar Nana', 50000, 'Nana'], ['Bilal Bhai', 5000, 'Cousin'],
  ['Rashid Sahib', 5000, 'Neighbour'], ['Mrs. Qureshi', 3000, 'Neighbour'], ['Asad', 5000, 'Friend'],
  ['Omer & Maryam', 10000, 'Friend'], ['Sir Javed', 10000, 'Abu’s colleague'], ['Rubina Aunty', 5000, 'Ammi’s friend'],
  ['Hamid Taya', 20000, 'Taya'], ['Danish', 2000, 'Friend'], ['Butt family', 5000, 'Neighbour'],
  ['Zainab Apa', 7000, 'Cousin'], ['Chaudhry Sahib', 15000, 'Abu’s colleague'], ['Saima Mumani', 10000, 'Mumani'],
  ['Talha', 3000, 'Friend'], ['Kausar Aunty', 5000, 'Ammi’s friend'],
]

export function makeDemo(): WeddingBundle {
  const created = at(-40, 21)
  const events: WeddingEvent[] = [
    { id: 'demo-ev-dholki', wedding_id: WID, name: 'Dholki', starts_at: iso(at(16, 20)), venue: 'Ghar, Model Town', venue_type: 'home', sort: 0 },
    { id: 'demo-ev-mehndi', wedding_id: WID, name: 'Mehndi', starts_at: iso(at(29, 19, 30)), venue: 'Roof, Model Town house', venue_type: 'roof', sort: 1 },
    { id: 'demo-ev-baraat', wedding_id: WID, name: 'Baraat', starts_at: iso(at(31, 19)), venue: 'Royal Palm, Canal Road', venue_type: 'hall', sort: 2 },
    { id: 'demo-ev-walima', wedding_id: WID, name: 'Walima', starts_at: iso(at(32, 20)), venue: 'Green Acres Farmhouse, Bedian Road', venue_type: 'farmhouse', sort: 3 },
  ]
  const [dholki, mehndi, baraat, walima] = events
  const goldRate = 468500

  const budget_items: BudgetItem[] = [
    { id: 'demo-b1', event_id: null, category: 'jewellery_gold', label: 'Bride’s gold set (bari)', planned: 5 * goldRate, spent: 3 * goldRate, gold_tola: 5 },
    { id: 'demo-b2', event_id: null, category: 'jewellery_gold', label: 'Rings and bangles', planned: 1.5 * goldRate, spent: 0, gold_tola: 1.5 },
    { id: 'demo-b3', event_id: baraat.id, category: 'clothes_bride', label: 'Baraat lehenga for Ayesha', planned: 450000, spent: 250000, gold_tola: null },
    { id: 'demo-b4', event_id: null, category: 'clothes_bride', label: 'Bari suits (12)', planned: 300000, spent: 180000, gold_tola: null },
    { id: 'demo-b5', event_id: baraat.id, category: 'clothes_groom', label: 'Sherwani and khussa', planned: 180000, spent: 180000, gold_tola: null },
    { id: 'demo-b6', event_id: walima.id, category: 'clothes_groom', label: 'Walima suit', planned: 90000, spent: 0, gold_tola: null },
    { id: 'demo-b7', event_id: walima.id, category: 'food_menu', label: 'Walima menu, 350 guests', planned: 1050000, spent: 300000, gold_tola: null },
    { id: 'demo-b8', event_id: mehndi.id, category: 'food_menu', label: 'Mehndi dinner, 150 guests', planned: 300000, spent: 0, gold_tola: null },
    { id: 'demo-b9', event_id: walima.id, category: 'venue', label: 'Farmhouse booking', planned: 400000, spent: 200000, gold_tola: null },
    { id: 'demo-b10', event_id: mehndi.id, category: 'decor', label: 'Roof lights, stage and gendas', planned: 150000, spent: 40000, gold_tola: null },
    { id: 'demo-b11', event_id: null, category: 'photography', label: 'Photo + video, all events', planned: 350000, spent: 100000, gold_tola: null },
    { id: 'demo-b12', event_id: null, category: 'gifts', label: 'Gifts for in-laws', planned: 200000, spent: 60000, gold_tola: null },
    { id: 'demo-b13', event_id: baraat.id, category: 'transport', label: 'Cars for the baraat', planned: 120000, spent: 0, gold_tola: null },
    { id: 'demo-b14', event_id: mehndi.id, category: 'mehndi_items', label: 'Mehndi thaal, dhol, mithai', planned: 80000, spent: 15000, gold_tola: null },
    { id: 'demo-b15', event_id: dholki.id, category: 'other', label: 'Dholki chai and snacks', planned: 40000, spent: 0, gold_tola: null },
  ]

  const loans: Loan[] = [
    { id: 'demo-l1', lender_name: 'Nasreen Khala', amount: 200000, taken_on: day(at(-30, 12)), due_on: day(at(9, 12)), repaid: 50000, note: 'For the lehenga' },
    { id: 'demo-l2', lender_name: 'Tariq Mamu', amount: 500000, taken_on: day(at(-20, 12)), due_on: day(at(60, 12)), repaid: 0, note: 'Return after walima salami' },
    { id: 'demo-l3', lender_name: 'Imran Chacha', amount: 300000, taken_on: day(at(-45, 12)), due_on: day(at(120, 12)), repaid: 100000, note: null },
  ]

  const guests: Guest[] = GUESTS.map(([name, family_group], i) => ({
    id: `demo-g${i + 1}`,
    name,
    phone: null,
    family_group,
  }))

  // Close family gets Dholki + Mehndi too; everyone gets Baraat + Walima
  const close = new Set(['Dadhyal', 'Nanihal', 'Cousins'])
  const invites: Invite[] = []
  guests.forEach((g, gi) => {
    const evs = close.has(g.family_group ?? '') ? [dholki, mehndi, baraat, walima] : gi % 3 === 0 ? [mehndi, baraat, walima] : [baraat, walima]
    evs.forEach((ev, ei) => {
      const k = (gi * 7 + ei * 3) % 10 // spread of states
      const opened = k < 7
      const status = !opened ? null : k < 4 ? 'yes' : k === 4 ? 'maybe' : k === 5 ? 'no' : null
      invites.push({
        id: `demo-i${gi + 1}-${ei}`,
        guest_id: g.id,
        event_id: ev.id,
        invite_token: `demo-${gi + 1}-${ev.name.toLowerCase()}`,
        template: ev === mehndi ? 'floral' : 'classic',
        first_opened_at: opened ? iso(at(-((gi + ei) % 6) - 1, 10 + (gi % 9))) : null,
        open_count: opened ? 1 + ((gi + ei) % 4) : 0,
        rsvp_status: status,
        rsvp_count: status === 'yes' ? 1 + ((gi + ei) % 5) : status === 'maybe' ? 2 : null,
        rsvp_note: status === 'yes' && gi % 5 === 0 ? 'InshaAllah, we will be there!' : null,
        rsvp_at: status ? iso(at(-((gi + ei) % 5), 18)) : null,
      })
    })
  })

  const patches = readPatches()
  invites.forEach((inv, i) => {
    const p = patches[inv.invite_token]
    if (p) invites[i] = { ...inv, ...p }
  })

  const salami: Salami[] = SALAMI.map(([giver_name, amount, relation], i) => ({
    id: `demo-s${i + 1}`,
    event_id: null,
    giver_name,
    amount,
    relation,
    received_at: iso(at(-(i % 10) - 1, 12 + (i % 8))),
    note: i === 4 ? 'Nana ji’s dua and salami' : null,
  }))

  const layouts: Layout[] = [{ id: 'demo-layout-mehndi', event_id: mehndi.id, shape: { kind: 'L', w: 20, d: 16, cut: { w: 8, d: 6 } }, items: roofLayout(), updated_at: iso(created) }]

  return {
    wedding: {
      id: WID,
      side: 'groom',
      couple_names: 'Ayesha & Hamza',
      city: 'Lahore',
      total_budget: 7500000,
      monthly_income: 450000,
      saved_so_far: 3200000,
      gold_rate_per_tola: goldRate,
      created_at: iso(created),
    },
    events,
    budget_items,
    loans,
    guests,
    invites,
    invite_stats: inviteStats(invites),
    salami,
    salami_total: salami.reduce((s, x) => s + x.amount, 0),
    layouts,
  }
}

/** L-shaped roof (40 x 32 ft, top-right 16 x 12 ft cut out): stage, partition, lights and 60 chairs. */
function roofLayout(): LayoutItem[] {
  const items: LayoutItem[] = []
  let n = 0
  const add = (sprite: string, x: number, y: number, rot: 0 | 90 = 0) => items.push({ id: `li${++n}`, sprite, x, y, rot })
  add('stage', 3, 1)
  add('rug-a', 4, 5)
  // Partition down the middle: men on the left, women on the right
  ;[7, 10, 13].forEach((y) => add('partition', 10, y, 90))
  // 2 sections x 5 rows x 6 chairs = 60
  for (let row = 0; row < 5; row++) {
    for (let c = 0; c < 6; c++) {
      add('chair-a', 2 + c, 8 + row)
      add('chair-a', 12 + c, 8 + row)
    }
  }
  ;[0, 3, 6, 9].forEach((x) => add('fairy-lights', x, 0))
  ;[0, 3, 6, 9, 12, 15].forEach((x) => add('fairy-lights', x, 15))
  add('entrance-arch', 14, 15)
  add('stairs', 18, 12)
  add('marigold-pot', 0, 6)
  add('marigold-pot', 11, 6)
  return items
}
