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

// Salami so far: envelopes from relatives and friends who came home for mubarak after the rishta was fixed.
// [name, amount, relation, days ago, hour, note]
const SALAMI: [string, number, string | null, number, number, string | null][] = [
  ['Akbar Nana', 50000, 'Nana', 38, 18, 'Nana ji’s dua and salami'], ['Tariq Mamu', 25000, 'Mamu', 37, 20, null],
  ['Nasreen Khala', 20000, 'Khala', 37, 20, 'Came with mithai'], ['Hamid Taya', 20000, 'Taya', 33, 19, null],
  ['Imran Chacha', 15000, 'Chacha', 33, 19, null], ['Shazia Phuppo', 10000, 'Phuppo', 30, 17, 'Also brought a suit for Ayesha'],
  ['Saima Mumani', 10000, 'Mumani', 28, 18, null], ['Zainab Apa', 7000, 'Cousin', 26, 21, null],
  ['Bilal Bhai', 5000, 'Cousin', 26, 21, null], ['Chaudhry Sahib', 15000, 'Abu’s colleague', 22, 19, null],
  ['Sir Javed', 10000, 'Abu’s colleague', 22, 19, null], ['Rashid Sahib', 5000, 'Neighbour', 19, 18, null],
  ['Butt family', 5000, 'Neighbour', 19, 18, null], ['Mrs. Qureshi', 3000, 'Neighbour', 16, 12, null],
  ['Rubina Aunty', 5000, 'Ammi’s friend', 12, 16, null], ['Kausar Aunty', 5000, 'Ammi’s friend', 12, 16, 'Sent with Rubina Aunty'],
  ['Omer & Maryam', 10000, 'Friend', 8, 22, null], ['Asad', 5000, 'Friend', 8, 22, null],
  ['Danish', 2000, 'Friend', 4, 21, null], ['Talha', 3000, 'Friend', 2, 20, 'Sent from Dubai by bank transfer'],
]

export function makeDemo(): WeddingBundle {
  const created = at(-40, 21)
  const events: WeddingEvent[] = [
    { id: 'demo-ev-dholki', wedding_id: WID, name: 'Dholki', starts_at: iso(at(68, 20)), venue: 'Ghar, Model Town', venue_type: 'home', sort: 0 },
    { id: 'demo-ev-mehndi', wedding_id: WID, name: 'Mehndi', starts_at: iso(at(81, 19, 30)), venue: 'Roof, Model Town house', venue_type: 'roof', sort: 1 },
    { id: 'demo-ev-baraat', wedding_id: WID, name: 'Baraat', starts_at: iso(at(83, 19)), venue: 'Royal Palm, Canal Road', venue_type: 'hall', sort: 2 },
    { id: 'demo-ev-walima', wedding_id: WID, name: 'Walima', starts_at: iso(at(84, 20)), venue: 'Green Acres Farmhouse, Bedian Road', venue_type: 'farmhouse', sort: 3 },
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

  // Newest first, the same order get_wedding returns. Not tied to a function yet ("General").
  const salami: Salami[] = SALAMI.map(([giver_name, amount, relation, ago, hh, note], i) => ({
    id: `demo-s${i + 1}`,
    event_id: null,
    giver_name,
    amount,
    relation,
    received_at: iso(at(-ago, hh, (i * 13) % 60)),
    note,
  })).sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at))

  const layouts: Layout[] = [{ id: 'demo-layout-mehndi', event_id: mehndi.id, shape: { kind: 'L', w: 20, d: 16, cut: { w: 8, d: 6 } }, items: roofLayout(), updated_at: iso(created) }]

  return {
    wedding: {
      id: WID,
      side: 'groom',
      couple_names: 'Ayesha & Hamza',
      city: 'Lahore',
      total_budget: 7500000,
      monthly_income: 600000,
      saved_so_far: 5400000,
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

/**
 * Mehndi on the L-shaped roof (40 x 32 ft, the back-right 16 x 12 ft cut out), laid out like
 * design/reference/planner-mockup.png: stage at the back, DJ beside it, round tables front-left,
 * a carved partition between the men's and women's sides, food along the right, marigold arch at the entrance.
 * Seats: stage sofa 2 + 3 round tables x 8 + 34 chairs = 60. Footprints: see src/planner/geometry.ts.
 */
function roofLayout(): LayoutItem[] {
  const items: LayoutItem[] = []
  let n = 0
  const add = (sprite: string, x: number, y: number, rot: 0 | 90 = 0) => items.push({ id: `li${++n}`, sprite, x, y, rot })
  // Back of the roof
  add('water-tank', 0, 0)
  add('marigold-pot', 2, 0)
  add('stairs', 0, 2)
  add('stage', 3, 0)
  add('palm', 9, 0)
  add('dj-booth', 10, 0)
  add('tree', 11, 4)
  add('flower-pot', 0, 5)
  add('rose-pot', 0, 7)
  // Men's side (left): a short block of chairs facing the stage, the mehndi rug and three round tables
  for (let row = 5; row <= 6; row++) for (let x = 5; x <= 9; x++) add('chair-a', x, row)
  add('rug-b', 5, 8)
  add('round-table-8', 0, 8)
  add('round-table-8', 0, 12)
  add('round-table-8', 4, 12)
  add('flower-pot', 8, 15)
  add('rose-pot', 9, 15)
  // Carved partition down the middle
  ;[7, 10, 13].forEach((y) => add('partition', 10, y))
  // Women's side (right): food along the back wall, 4 rows of 6 chairs, the entrance arch
  add('buffet-table', 12, 6, 90)
  add('food-counter', 16, 6, 90)
  for (let row = 9; row <= 12; row++) for (let x = 12; x <= 17; x++) add('chair-b', x, row)
  add('rug-a', 14, 13)
  add('marigold-pot', 19, 11)
  add('entrance-arch', 19, 12)
  add('marigold-pot', 19, 15)
  add('palm', 18, 15)
  // Fairy lights strung along the edges
  ;[0, 3, 6, 9].forEach((x) => add('fairy-lights', x, 0, 90))
  ;[3, 6, 9, 12].forEach((y) => add('fairy-lights', 0, y))
  ;[12, 15].forEach((x) => add('fairy-lights', x, 6, 90))
  ;[6, 9].forEach((y) => add('fairy-lights', 19, y))
  return items
}
