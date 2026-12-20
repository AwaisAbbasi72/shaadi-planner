import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import Sheet from '../components/Sheet'
import ShaadiCompanion, { type CompanionState } from '../components/ShaadiCompanion'
import { inviteMessage, inviteUrl, waLink } from '../lib/invite'
import { num } from '../lib/format'
import { spring } from '../lib/motion'
import type { Guest, Invite, Template, WeddingEvent } from '../lib/types'
import { useGuestActions } from '../lib/useGuestActions'
import { useWeddingData } from './WeddingShell'

type Filter = 'all' | 'opened' | 'unopened' | 'coming' | 'not_coming'
const FILTERS: { v: Filter; label: string }[] = [
  { v: 'all', label: 'All' },
  { v: 'opened', label: 'Opened' },
  { v: 'unopened', label: 'Unopened' },
  { v: 'coming', label: 'Coming' },
  { v: 'not_coming', label: 'Not coming' },
]

function matches(f: Filter, invs: Invite[]): boolean {
  if (f === 'all') return true
  if (!invs.length) return false
  if (f === 'opened') return invs.some((i) => i.first_opened_at)
  if (f === 'unopened') return invs.some((i) => !i.first_opened_at)
  if (f === 'coming') return invs.some((i) => i.rsvp_status === 'yes')
  return invs.some((i) => i.rsvp_status === 'no')
}

type Toast = { state: CompanionState; text: string } | null

export default function Guests() {
  const { data, isDemo } = useWeddingData()
  const { wedding, events, guests, invites } = data
  const [eventId, setEventId] = useState<string | 'all'>('all')
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [openGuest, setOpenGuest] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast>(null)

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(id)
  }, [toast])
  const sent = (name: string) => setToast({ state: 'celebrate', text: `Card on its way to ${name}!` })

  const eventsById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events])
  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity)),
    [events],
  )
  const byGuest = useMemo(() => {
    const m = new Map<string, Invite[]>()
    for (const i of invites) {
      if (eventId !== 'all' && i.event_id !== eventId) continue
      m.set(i.guest_id, [...(m.get(i.guest_id) ?? []), i])
    }
    for (const list of m.values()) list.sort((a, b) => (eventsById.get(a.event_id)?.sort ?? 0) - (eventsById.get(b.event_id)?.sort ?? 0))
    return m
  }, [invites, eventId, eventsById])

  const scoped = eventId === 'all' ? invites : invites.filter((i) => i.event_id === eventId)
  const stats = {
    invited: scoped.length,
    opened: scoped.filter((i) => i.first_opened_at).length,
    unopened: scoped.filter((i) => !i.first_opened_at).length,
    coming: scoped.filter((i) => i.rsvp_status === 'yes').reduce((s, i) => s + (i.rsvp_count ?? 0), 0),
  }

  const needle = q.trim().toLowerCase()
  const shown = guests.filter((g) => {
    if (needle && !`${g.name} ${g.family_group ?? ''}`.toLowerCase().includes(needle)) return false
    const invs = byGuest.get(g.id) ?? []
    if (eventId !== 'all' && filter === 'all' && !invs.length) return false
    return matches(filter, invs)
  })

  const current = openGuest ? guests.find((g) => g.id === openGuest) ?? null : null

  return (
    <main className="space-y-5 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-gold [text-shadow:0_1px_6px_rgb(46_58_70/0.7)]">{wedding.couple_names}</p>
          <h1 className="display text-[clamp(2.25rem,7vw,3.5rem)] font-semibold text-ivory [text-shadow:0_2px_16px_rgb(46_58_70/0.6)]">Guests & Invites</h1>
        </div>
        <button type="button" onClick={() => setAdding(true)} className="tap btn-primary min-h-12">
          <span aria-hidden className="text-xl leading-none">+</span> Add guests
        </button>
      </div>

      {/* Function picker */}
      <nav aria-label="Function" className="no-scrollbar -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="flex gap-2">
          {[{ id: 'all', name: 'All functions' } as const, ...sortedEvents].map((e) => (
            <Chip key={e.id} on={eventId === e.id} onClick={() => setEventId(e.id)}>
              {e.name}
              <span className={`tabular ml-1.5 ${eventId === e.id ? 'text-ivory/80' : 'text-ink/55'}`}>
                {e.id === 'all' ? invites.length : invites.filter((i) => i.event_id === e.id).length}
              </span>
            </Chip>
          ))}
        </div>
      </nav>

      {/* Stats: tap to filter */}
      <section className="grid grid-cols-2 gap-3 min-[520px]:grid-cols-4 lg:gap-4" aria-label="Invite totals">
        <Stat value={stats.invited} label="Invited" on={filter === 'all'} onClick={() => setFilter('all')} />
        <Stat value={stats.opened} label="Opened" on={filter === 'opened'} onClick={() => setFilter('opened')} />
        <Stat value={stats.unopened} label="Unopened" on={filter === 'unopened'} onClick={() => setFilter('unopened')} />
        <Stat value={stats.coming} label="Coming" accent on={filter === 'coming'} onClick={() => setFilter('coming')} />
      </section>

      <div className="surface rounded-[2rem] p-3 md:p-4">
        <div className="flex flex-col gap-3 px-1 pt-1 md:flex-row md:items-center">
          <label className="field flex min-h-12 flex-1 items-center gap-2 px-4">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-ink/50">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="m20 20-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guests" aria-label="Search guests" className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink/45" />
          </label>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label="Filter">
            {FILTERS.map((f) => (
              <Chip key={f.v} small on={filter === f.v} onClick={() => setFilter(f.v)}>
                {f.label}
              </Chip>
            ))}
          </div>
        </div>

        {guests.length === 0 ? (
          <div className="flex flex-col items-center gap-4 px-4 py-10 text-center">
            <ShaadiCompanion state="curious" size={104} bubble="bottom" say="No guests yet. Paste your list and I’ll make the cards." />
            <button type="button" onClick={() => setAdding(true)} className="tap btn-primary">
              Add guests
            </button>
          </div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <ShaadiCompanion state="curious" size={80} bubble="bottom" say={q.trim() ? `No one called “${q.trim()}” here yet.` : 'Nobody here yet. Try another filter.'} />
          </div>
        ) : (
          <ul className="mt-2 grid grid-cols-1 lg:grid-cols-2 lg:gap-x-4">
            {shown.map((g) => (
              <GuestRow
                key={g.id}
                guest={g}
                invites={byGuest.get(g.id) ?? []}
                events={eventsById}
                couple={wedding.couple_names}
                onOpen={() => setOpenGuest(g.id)}
                onSent={sent}
              />
            ))}
          </ul>
        )}
        <p className="px-2 pb-1 pt-3 text-sm text-ink/65">
          {num(shown.length)} of {num(guests.length)} guests
          {isDemo ? ' · Demo: changes reset when you reload' : ''}
        </p>
      </div>

      <AddGuestsSheet
        open={adding}
        onClose={() => setAdding(false)}
        events={sortedEvents}
        onDone={(n) => setToast({ state: n >= 5 ? 'excited' : 'celebrate', text: `Mubarak! ${n} ${n === 1 ? 'guest' : 'guests'} added, cards ready to send.` })}
        onError={() => setToast({ state: 'reassuring', text: 'That didn’t save. Check your internet and try again.' })}
      />
      <GuestSheet
        guest={current}
        onClose={() => setOpenGuest(null)}
        events={sortedEvents}
        onError={() => setToast({ state: 'reassuring', text: 'That didn’t save. Check your internet and try again.' })}
        onSent={sent}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={spring}
            className="fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[60] flex justify-center px-4"
          >
            <div className="surface flex max-w-md items-center gap-3 rounded-full py-1.5 pl-1.5 pr-5">
              <ShaadiCompanion key={toast.text} state={toast.state} size={44} />
              <span className="font-semibold leading-snug text-ink">{toast.text}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  )
}

/* ---------- Pieces ---------- */

function Chip({ on, onClick, small, children }: { on: boolean; onClick: () => void; small?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`tap inline-flex shrink-0 items-center rounded-full font-semibold transition-colors ${small ? 'min-h-11 px-4 text-sm' : 'min-h-11 px-4'} ${
        on ? 'bg-maroon text-ivory shadow-md shadow-maroon/25' : small ? 'bg-white text-ink ring-1 ring-ink/10' : 'glass text-ink'
      }`}
    >
      {children}
    </button>
  )
}

function Stat({ value, label, accent, on, onClick }: { value: number; label: string; accent?: boolean; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`tap rounded-[1.75rem] px-3 py-4 text-center ${accent ? 'glass-maroon text-ivory' : 'surface text-ink'} ${on ? 'ring-2 ring-gold' : ''}`}
    >
      <p className="display tabular text-[2rem] font-semibold leading-none">{num(value)}</p>
      <p className={`mt-1.5 text-[0.72rem] font-bold uppercase tracking-wide ${accent ? 'text-gold-light' : 'text-ink/65'}`}>{label}</p>
    </button>
  )
}

function statusOf(i: Invite): { label: string; cls: string } {
  if (i.rsvp_status === 'yes') return { label: `Coming · ${i.rsvp_count ?? 1}`, cls: 'bg-sage/25 text-[#2F4A37]' }
  if (i.rsvp_status === 'maybe') return { label: 'Maybe', cls: 'bg-gold/25 text-ink' }
  if (i.rsvp_status === 'no') return { label: 'Not coming', cls: 'bg-rose text-maroon' }
  if (i.first_opened_at) return { label: 'Opened', cls: 'bg-gold/20 text-ink' }
  return { label: 'Not opened', cls: 'bg-ink/[0.06] text-ink/70' }
}

function WhatsAppIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" />
    </svg>
  )
}

function GuestRow({
  guest,
  invites,
  events,
  couple,
  onOpen,
  onSent,
}: {
  guest: Guest
  invites: Invite[]
  events: Map<string, WeddingEvent>
  couple: string
  onOpen: () => void
  onSent: (name: string) => void
}) {
  const items = invites.map((invite) => ({ invite, event: events.get(invite.event_id)! })).filter((x) => x.event)
  return (
    <li className="flex items-center gap-2 border-b border-ink/5 py-1 last:border-b-0 lg:[&:nth-last-child(2)]:border-b-0">
      <button type="button" onClick={onOpen} className="tap flex min-h-16 min-w-0 flex-1 flex-col items-start justify-center rounded-3xl px-3 py-2 text-left hover:bg-ink/[0.03]">
        <span className="w-full truncate text-[1.05rem] font-semibold text-ink">{guest.name}</span>
        {guest.family_group && <span className="w-full truncate text-sm text-ink/60">{guest.family_group}</span>}
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {items.length === 0 ? (
            <span className="rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-xs font-semibold text-ink/70">Not invited yet</span>
          ) : (
            items.map(({ invite, event }) => {
              const s = statusOf(invite)
              return (
                <span key={invite.id} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>
                  {event.name} · {s.label}
                </span>
              )
            })
          )}
        </span>
      </button>
      {items.length > 0 ? (
        <a
          href={waLink(inviteMessage(couple, guest, items), guest.phone)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Send on WhatsApp to ${guest.name}`}
          onClick={() => onSent(guest.name)}
          className="tap flex size-12 shrink-0 items-center justify-center rounded-full bg-[#128C7E] text-white shadow-md shadow-[#128C7E]/30"
        >
          <WhatsAppIcon />
        </a>
      ) : (
        <button type="button" onClick={onOpen} className="tap min-h-11 shrink-0 rounded-full bg-maroon/10 px-4 text-sm font-semibold text-maroon">
          Invite
        </button>
      )}
    </li>
  )
}

/* ---------- Add guests ---------- */

function TemplatePicker({ value, onChange }: { value: Template; onChange: (t: Template) => void }) {
  return (
    <div role="radiogroup" aria-label="Card design" className="grid grid-cols-2 gap-3">
      {(['classic', 'floral'] as Template[]).map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={value === t}
          onClick={() => onChange(t)}
          className={`tap overflow-hidden rounded-3xl bg-white text-left ring-2 ${value === t ? 'ring-maroon' : 'ring-ink/10'}`}
        >
          <span
            aria-hidden
            className={`relative flex h-20 items-center justify-center ${
              t === 'classic' ? 'bg-[radial-gradient(120%_90%_at_50%_0%,#93303D,#5E1621)]' : 'bg-[linear-gradient(160deg,#FFF9F3,#F3D9DE_60%,#E3ECE2)]'
            }`}
          >
            <span className="absolute inset-1.5 rounded-[1.1rem] border border-gold/60" />
            <span className={`display text-xl font-semibold ${t === 'classic' ? 'text-gold' : 'text-[#B0485A]'}`}>Mehndi</span>
          </span>
          <span className="block px-3 py-2 font-semibold">
            {t === 'classic' ? 'Classic' : 'Floral'}
            <span className="block text-xs font-normal text-ink/65">{t === 'classic' ? 'Maroon & gold' : 'Soft pastel flowers'}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

function AddGuestsSheet({
  open,
  onClose,
  events,
  onDone,
  onError,
}: {
  open: boolean
  onClose: () => void
  events: WeddingEvent[]
  onDone: (n: number) => void
  onError: () => void
}) {
  const { data } = useWeddingData()
  const actions = useGuestActions()
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [template, setTemplate] = useState<Template>('classic')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setPicked(events.map((e) => e.id))
  }, [open, events])

  const names = text.split('\n').map((n) => n.trim()).filter(Boolean)
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  async function save() {
    setSaving(true)
    try {
      const n = await actions.addGuests(names, picked, template, data.guests)
      setText('')
      onClose()
      onDone(n)
    } catch {
      onError()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} label="Add guests">
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-2 md:pt-6">
        <ShaadiCompanion state="thinking" size={60} bubble="right" say="One name per line. Families can share one line." />
        <h2 className="display mt-4 text-3xl font-semibold text-maroon">Add guests</h2>
        <label className="mt-4 block space-y-2">
          <span className="block text-sm font-semibold text-ink/75">Paste names, one per line</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder={'Khalid Uncle & family\nNasreen Khala\nBilal Bhai & Sana'}
            className="field w-full resize-y px-4 py-3 text-base leading-relaxed outline-none placeholder:text-ink/40"
          />
        </label>
        <p className="mt-5 text-sm font-semibold text-ink/75">Invite them to</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {events.map((e) => (
            <Chip key={e.id} small on={picked.includes(e.id)} onClick={() => toggle(e.id)}>
              {picked.includes(e.id) ? '✓ ' : '+ '}
              {e.name}
            </Chip>
          ))}
        </div>
        <p className="mt-5 text-sm font-semibold text-ink/75">Card design</p>
        <div className="mt-2">
          <TemplatePicker value={template} onChange={setTemplate} />
        </div>
      </div>
      <div className="shrink-0 border-t border-ink/5 px-6 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">
        <button type="button" onClick={save} disabled={!names.length || saving} className="tap btn-primary min-h-14 w-full text-lg">
          {saving ? 'Adding…' : names.length ? `Add ${names.length} ${names.length === 1 ? 'guest' : 'guests'}` : 'Add guests'}
        </button>
      </div>
    </Sheet>
  )
}

/* ---------- One guest ---------- */

function GuestSheet({ guest, onClose, events, onError, onSent }: { guest: Guest | null; onClose: () => void; events: WeddingEvent[]; onError: () => void; onSent: (name: string) => void }) {
  return (
    <Sheet open={!!guest} onClose={onClose} label={guest?.name ?? 'Guest'}>
      {guest && <GuestDetail key={guest.id} guest={guest} events={events} onClose={onClose} onError={onError} onSent={onSent} />}
    </Sheet>
  )
}

function GuestDetail({ guest, events, onClose, onError, onSent }: { guest: Guest; events: WeddingEvent[]; onClose: () => void; onError: () => void; onSent: (name: string) => void }) {
  const { data, token } = useWeddingData()
  const actions = useGuestActions()
  const [form, setForm] = useState({ name: guest.name, phone: guest.phone ?? '', family_group: guest.family_group ?? '' })
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const mine = data.invites.filter((i) => i.guest_id === guest.id)
  const items = events.map((event) => ({ event, invite: mine.find((i) => i.event_id === event.id) }))
  const invited = items.filter((x): x is { event: WeddingEvent; invite: Invite } => !!x.invite)
  const dirty = form.name.trim() !== guest.name || form.phone.trim() !== (guest.phone ?? '') || form.family_group.trim() !== (guest.family_group ?? '')

  const run = (p: Promise<unknown>) => p.catch(onError)

  async function copy(t: string) {
    const link = inviteUrl(t)
    try {
      await navigator.clipboard.writeText(link)
      setCopied(t)
      setTimeout(() => setCopied(null), 1800)
    } catch {
      window.prompt('Copy this link:', link)
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-2 md:pt-6">
      <h2 className="display text-3xl font-semibold text-maroon">{guest.name}</h2>

      {invited.length > 0 && (
        <a
          href={waLink(inviteMessage(data.wedding.couple_names, guest, invited), guest.phone)}
          target="_blank"
          rel="noreferrer"
          onClick={() => onSent(guest.name)}
          className="tap mt-4 flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#128C7E] text-lg font-semibold text-white shadow-lg shadow-[#128C7E]/25"
        >
          <WhatsAppIcon /> Send on WhatsApp
        </a>
      )}

      <ul className="mt-5 space-y-3">
        {items.map(({ event, invite }) => (
          <li key={event.id} className="rounded-3xl bg-white p-4 ring-1 ring-ink/5">
            <div className="flex items-center justify-between gap-2">
              <p className="display text-xl font-semibold">{event.name}</p>
              {invite && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusOf(invite).cls}`}>{statusOf(invite).label}</span>}
            </div>
            {invite ? (
              <>
                <p className="mt-1 text-sm text-ink/70">
                  {invite.first_opened_at ? `Opened ${invite.open_count} ${invite.open_count === 1 ? 'time' : 'times'}` : 'Not opened yet'}
                </p>
                {invite.rsvp_note && <p className="mt-2 rounded-2xl bg-ivory px-3 py-2 text-sm text-ink/80">“{invite.rsvp_note}”</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={waLink(inviteMessage(data.wedding.couple_names, guest, [{ invite, event }]), guest.phone)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => onSent(guest.name)}
                    className="tap inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#128C7E]/10 px-4 text-sm font-semibold text-[#0E6B60]"
                  >
                    WhatsApp
                  </a>
                  <button type="button" onClick={() => copy(invite.invite_token)} className="tap min-h-11 rounded-full bg-ink/5 px-4 text-sm font-semibold">
                    {copied === invite.invite_token ? 'Copied ✓' : 'Copy link'}
                  </button>
                  <Link to={`/i/${invite.invite_token}?preview=1&back=${encodeURIComponent(`/w/${token}/guests`)}`} className="tap inline-flex min-h-11 items-center rounded-full bg-ink/5 px-4 text-sm font-semibold">
                    Preview card
                  </Link>
                  <button
                    type="button"
                    onClick={() => run(actions.setTemplate(invite.id, invite.template === 'classic' ? 'floral' : 'classic'))}
                    className="tap min-h-11 rounded-full bg-ink/5 px-4 text-sm font-semibold"
                  >
                    Design: {invite.template === 'classic' ? 'Classic' : 'Floral'}
                  </button>
                  <button type="button" onClick={() => run(actions.removeInvite(invite.id))} className="tap min-h-11 rounded-full px-3 text-sm font-semibold text-maroon">
                    Remove
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => run(actions.invite(guest.id, [event.id], mine[0]?.template ?? 'classic'))}
                className="tap mt-2 min-h-11 rounded-full bg-maroon/10 px-4 text-sm font-semibold text-maroon"
              >
                + Invite to {event.name}
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-6 space-y-3 rounded-3xl bg-white p-4 ring-1 ring-ink/5">
        <p className="text-sm font-semibold text-ink/75">Details</p>
        <Input label="Name on the card" value={form.name} onChange={(name) => setForm({ ...form, name })} />
        <Input label="WhatsApp number (optional)" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} placeholder="0300 1234567" inputMode="tel" />
        <Input label="Family group (optional)" value={form.family_group} onChange={(family_group) => setForm({ ...form, family_group })} placeholder="Nanihal, neighbours…" />
        <button
          type="button"
          disabled={!dirty || !form.name.trim()}
          onClick={() =>
            run(actions.saveGuest({ ...guest, name: form.name.trim(), phone: form.phone.trim() || null, family_group: form.family_group.trim() || null }))
          }
          className="tap btn-primary w-full"
        >
          Save details
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          if (!confirmDelete) return setConfirmDelete(true)
          run(actions.removeGuest(guest.id).then(onClose))
        }}
        className={`tap mt-4 min-h-12 w-full rounded-full font-semibold ${confirmDelete ? 'bg-maroon text-ivory' : 'text-maroon'}`}
      >
        {confirmDelete ? `Tap again to delete ${guest.name} and their cards` : 'Delete guest'}
      </button>
    </div>
  )
}

function Input({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  inputMode?: 'tel' | 'text'
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm text-ink/70">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        maxLength={120}
        className="field min-h-12 w-full px-4 text-base outline-none placeholder:text-ink/40"
      />
    </label>
  )
}
