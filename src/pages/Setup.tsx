import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import MoneyInput from '../components/MoneyInput'
import { createWedding } from '../lib/api'
import { eventDate, pkr, VENUE_LABELS } from '../lib/format'
import { sheetSpring, spring } from '../lib/motion'
import { rememberWedding } from '../lib/saved'
import type { Side, VenueType } from '../lib/types'

const PRESETS = ['Dholki', 'Mayun', 'Mehndi', 'Nikkah', 'Baraat', 'Walima']
const VENUE_TYPES: VenueType[] = ['hall', 'home', 'roof', 'street', 'farmhouse', 'other']

interface DraftEvent {
  key: string
  name: string
  local: string // value of <input type="datetime-local">
  venue: string
  venue_type: VenueType
}

interface Draft {
  side: Side | null
  couple_names: string
  city: string
  events: DraftEvent[]
  total_budget: number | null
  monthly_income: number | null
  saved_so_far: number | null
  gold_rate_per_tola: number | null
}

const STEPS = ['side', 'names', 'events', 'budget', 'savings', 'gold', 'review'] as const
type Step = (typeof STEPS)[number]

const TITLES: Record<Step, string> = {
  side: 'Whose side are you planning?',
  names: 'Who is getting married?',
  events: 'Which events?',
  budget: 'Total budget',
  savings: 'Income and savings',
  gold: 'Gold rate',
  review: 'All set?',
}

function newKey() {
  return Math.random().toString(36).slice(2)
}

export default function Setup() {
  const navigate = useNavigate()
  const [stepIndex, setStepIndex] = useState(0)
  const [dir, setDir] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>({
    side: null,
    couple_names: '',
    city: '',
    events: [],
    total_budget: null,
    monthly_income: null,
    saved_so_far: null,
    gold_rate_per_tola: null,
  })

  const step = STEPS[stepIndex]
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  const valid: Record<Step, boolean> = {
    side: draft.side !== null,
    names: draft.couple_names.trim().length > 1,
    events: draft.events.length > 0 && draft.events.every((e) => e.name.trim() && e.local),
    budget: (draft.total_budget ?? 0) > 0,
    savings: true,
    gold: true,
    review: true,
  }

  const go = (delta: number) => {
    setError(null)
    setDir(delta)
    setStepIndex((i) => Math.min(Math.max(i + delta, 0), STEPS.length - 1))
  }

  async function submit() {
    if (!draft.side) return
    setSaving(true)
    setError(null)
    try {
      const token = await createWedding({
        side: draft.side,
        couple_names: draft.couple_names.trim(),
        city: draft.city.trim(),
        total_budget: draft.total_budget ?? 0,
        monthly_income: draft.monthly_income,
        saved_so_far: draft.saved_so_far ?? 0,
        gold_rate_per_tola: draft.gold_rate_per_tola,
        events: draft.events.map((e) => ({
          name: e.name.trim(),
          starts_at: new Date(e.local).toISOString(),
          venue: e.venue.trim(),
          venue_type: e.venue_type,
        })),
      })
      rememberWedding(token, draft.couple_names.trim())
      navigate(`/w/${token}?new=1`, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
      setSaving(false)
    }
  }

  const isLast = step === 'review'
  const optional = step === 'savings' || step === 'gold'
  const filledOptional =
    (step === 'savings' && (draft.monthly_income != null || draft.saved_so_far != null)) ||
    (step === 'gold' && draft.gold_rate_per_tola != null)

  return (
    <div className="flex h-dvh flex-col bg-maroon">
      {/* Top bar over maroon: back, progress, close */}
      <header className="mx-auto flex w-full max-w-md items-center gap-3 px-4 pb-4 pt-[max(env(safe-area-inset-top),1rem)]">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={stepIndex === 0}
          aria-label="Back"
          className="tap flex size-11 items-center justify-center rounded-full text-ivory disabled:opacity-0"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path d="M12.5 4 6.5 10l6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="flex flex-1 gap-1.5" aria-label={`Step ${stepIndex + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <div key={s} className="h-1 flex-1 overflow-hidden rounded-full bg-ivory/20">
              <motion.div
                className="h-full rounded-full bg-gold"
                initial={false}
                animate={{ scaleX: i <= stepIndex ? 1 : 0 }}
                style={{ originX: 0 }}
                transition={spring}
              />
            </div>
          ))}
        </div>
        <Link to="/" aria-label="Close" className="tap flex size-11 items-center justify-center rounded-full text-ivory">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </Link>
      </header>

      {/* The sheet */}
      <motion.section
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        transition={sheetSpring}
        className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col overflow-hidden rounded-t-[2rem] bg-ivory shadow-[0_-12px_40px_rgba(0,0,0,0.25)] md:mb-6 md:rounded-[2rem]"
      >
        <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              variants={{
                enter: (d: number) => ({ x: d * 48, opacity: 0 }),
                center: { x: 0, opacity: 1 },
                exit: (d: number) => ({ x: d * -48, opacity: 0 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={spring}
              className="px-6 pb-6 pt-7"
            >
              <p className="text-sm font-semibold uppercase tracking-widest text-gold">
                Step {stepIndex + 1} of {STEPS.length}
              </p>
              <h1 className="mt-1 text-[1.75rem] font-bold leading-tight tracking-[-0.02em] text-maroon">
                {TITLES[step]}
              </h1>
              <div className="mt-6">
                {step === 'side' && <SideStep value={draft.side} onChange={(side) => set({ side })} />}
                {step === 'names' && <NamesStep draft={draft} set={set} />}
                {step === 'events' && <EventsStep events={draft.events} onChange={(events) => set({ events })} />}
                {step === 'budget' && (
                  <MoneyInput
                    label="How much can you spend in total?"
                    value={draft.total_budget}
                    onChange={(total_budget) => set({ total_budget })}
                    hint="A rough number is fine. You can change it later."
                    autoFocus
                  />
                )}
                {step === 'savings' && (
                  <div className="space-y-6">
                    <p className="text-ink/65">Optional. We use this to build a monthly savings plan.</p>
                    <MoneyInput
                      label="Monthly household income"
                      value={draft.monthly_income}
                      onChange={(monthly_income) => set({ monthly_income })}
                    />
                    <MoneyInput
                      label="Saved so far for the shaadi"
                      value={draft.saved_so_far}
                      onChange={(saved_so_far) => set({ saved_so_far })}
                    />
                  </div>
                )}
                {step === 'gold' && (
                  <div className="space-y-4">
                    <p className="text-ink/65">Optional. Lets you enter jewellery in tola and see the price.</p>
                    <MoneyInput
                      label="Gold rate per tola (24K)"
                      value={draft.gold_rate_per_tola}
                      onChange={(gold_rate_per_tola) => set({ gold_rate_per_tola })}
                    />
                    <a
                      href="https://sarafa.pk/en/"
                      target="_blank"
                      rel="noreferrer"
                      className="tap inline-flex min-h-11 items-center gap-1 font-semibold text-maroon underline underline-offset-4"
                    >
                      Check today's rate on Sarafa.pk ↗
                    </a>
                  </div>
                )}
                {step === 'review' && <Review draft={draft} />}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Pinned action area */}
        <div className="border-t border-ink/5 bg-ivory px-6 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">
          {error && (
            <p role="alert" className="mb-3 rounded-xl bg-maroon/10 px-4 py-3 text-sm font-medium text-maroon">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={!valid[step] || saving}
            onClick={() => (isLast ? submit() : go(1))}
            className="tap flex min-h-14 w-full items-center justify-center rounded-2xl bg-maroon px-6 text-lg font-semibold text-ivory shadow-lg shadow-maroon/20 disabled:opacity-40"
          >
            {isLast ? (saving ? 'Creating…' : 'Create my shaadi plan') : optional && !filledOptional ? 'Skip' : 'Continue'}
          </button>
        </div>
      </motion.section>
    </div>
  )
}

/* ---------- Steps ---------- */

function Choice({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`tap flex min-h-20 w-full items-center gap-4 rounded-2xl border-2 px-5 text-left transition-colors ${
        selected ? 'border-maroon bg-maroon/5' : 'border-ink/10 bg-white'
      }`}
    >
      <span
        className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${
          selected ? 'border-maroon bg-maroon' : 'border-ink/25'
        }`}
      >
        {selected && <span className="size-2 rounded-full bg-ivory" />}
      </span>
      {children}
    </button>
  )
}

function SideStep({ value, onChange }: { value: Side | null; onChange: (s: Side) => void }) {
  return (
    <div role="radiogroup" className="space-y-3">
      <Choice selected={value === 'bride'} onClick={() => onChange('bride')}>
        <span>
          <span className="block text-lg font-semibold">Bride's side</span>
          <span className="block text-sm text-ink/60">Ladki walay</span>
        </span>
      </Choice>
      <Choice selected={value === 'groom'} onClick={() => onChange('groom')}>
        <span>
          <span className="block text-lg font-semibold">Groom's side</span>
          <span className="block text-sm text-ink/60">Larkay walay</span>
        </span>
      </Choice>
    </div>
  )
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoFocus?: boolean
}) {
  return (
    <label className="block space-y-2">
      <span className="block text-sm font-semibold text-ink/70">{label}</span>
      <input
        className="field min-h-14 w-full px-4 text-lg outline-none placeholder:text-ink/30"
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        maxLength={120}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

function NamesStep({ draft, set }: { draft: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className="space-y-5">
      <TextField
        label="Couple names"
        value={draft.couple_names}
        onChange={(couple_names) => set({ couple_names })}
        placeholder="Ayesha & Hamza"
        autoFocus
      />
      <TextField label="City" value={draft.city} onChange={(city) => set({ city })} placeholder="Lahore" />
    </div>
  )
}

function EventsStep({ events, onChange }: { events: DraftEvent[]; onChange: (e: DraftEvent[]) => void }) {
  const [custom, setCustom] = useState('')
  const has = (name: string) => events.some((e) => e.name.toLowerCase() === name.toLowerCase())

  const add = (name: string) => {
    if (!name.trim() || has(name)) return
    const next = [...events, { key: newKey(), name: name.trim(), local: '', venue: '', venue_type: 'hall' as VenueType }]
    // Keep presets in traditional order, custom ones after
    const order = (n: string) => {
      const i = PRESETS.indexOf(n)
      return i === -1 ? 99 : i
    }
    onChange(next.sort((a, b) => order(a.name) - order(b.name)))
  }
  const toggle = (name: string) =>
    has(name) ? onChange(events.filter((e) => e.name.toLowerCase() !== name.toLowerCase())) : add(name)
  const update = (key: string, patch: Partial<DraftEvent>) =>
    onChange(events.map((e) => (e.key === key ? { ...e, ...patch } : e)))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => {
          const on = has(p)
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p)}
              className={`tap min-h-11 rounded-full px-4 text-base font-semibold transition-colors ${
                on ? 'bg-maroon text-ivory' : 'bg-white text-ink ring-1 ring-ink/10'
              }`}
            >
              {on ? '✓ ' : '+ '}
              {p}
            </button>
          )
        })}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          add(custom)
          setCustom('')
        }}
      >
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Other event, e.g. Qawwali night"
          maxLength={60}
          className="field min-h-12 min-w-0 flex-1 px-4 outline-none placeholder:text-ink/35"
        />
        <button
          type="submit"
          disabled={!custom.trim()}
          className="tap min-h-12 rounded-2xl bg-ink px-5 font-semibold text-ivory disabled:opacity-30"
        >
          Add
        </button>
      </form>

      <AnimatePresence initial={false}>
        {events.map((ev) => (
          <motion.div
            key={ev.key}
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={spring}
            className="card space-y-4 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold tracking-tight text-maroon">{ev.name}</h2>
              <button
                type="button"
                onClick={() => onChange(events.filter((e) => e.key !== ev.key))}
                className="tap min-h-11 px-2 text-sm font-semibold text-ink/50"
              >
                Remove
              </button>
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-ink/70">Date and time</span>
              <input
                type="datetime-local"
                value={ev.local}
                onChange={(e) => update(ev.key, { local: e.target.value })}
                className="field min-h-12 w-full px-4 text-base outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-ink/70">Venue (optional)</span>
              <input
                value={ev.venue}
                onChange={(e) => update(ev.key, { venue: e.target.value })}
                placeholder="e.g. Royal Palm, Lahore"
                maxLength={160}
                className="field min-h-12 w-full px-4 text-base outline-none placeholder:text-ink/35"
              />
            </label>
            <div className="space-y-1.5">
              <span className="text-sm font-semibold text-ink/70">Venue type</span>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                {VENUE_TYPES.map((vt) => (
                  <button
                    key={vt}
                    type="button"
                    aria-pressed={ev.venue_type === vt}
                    onClick={() => update(ev.key, { venue_type: vt })}
                    className={`tap min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors ${
                      ev.venue_type === vt ? 'bg-gold text-ink' : 'bg-ink/5 text-ink/70'
                    }`}
                  >
                    {VENUE_LABELS[vt]}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      {events.length > 0 && events.some((e) => !e.local) && (
        <p className="text-sm text-ink/55">Add a date and time to each event to continue.</p>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-ink/60">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  )
}

function Review({ draft }: { draft: Draft }) {
  return (
    <div className="space-y-4">
      <dl className="card divide-y divide-ink/5 px-4">
        <Row label="Side" value={draft.side === 'bride' ? "Bride's side" : "Groom's side"} />
        <Row label="Couple" value={draft.couple_names} />
        {draft.city && <Row label="City" value={draft.city} />}
        <Row label="Budget" value={<span className="tabular-nums">{pkr(draft.total_budget)}</span>} />
        {draft.monthly_income != null && (
          <Row label="Monthly income" value={<span className="tabular-nums">{pkr(draft.monthly_income)}</span>} />
        )}
        {draft.saved_so_far != null && (
          <Row label="Saved so far" value={<span className="tabular-nums">{pkr(draft.saved_so_far)}</span>} />
        )}
        {draft.gold_rate_per_tola != null && (
          <Row label="Gold / tola" value={<span className="tabular-nums">{pkr(draft.gold_rate_per_tola)}</span>} />
        )}
      </dl>
      <ul className="card divide-y divide-ink/5 px-4">
        {draft.events.map((e) => (
          <li key={e.key} className="py-3">
            <p className="font-semibold text-maroon">{e.name}</p>
            <p className="text-sm text-ink/60">
              {eventDate(new Date(e.local).toISOString())} · {VENUE_LABELS[e.venue_type]}
              {e.venue ? ` · ${e.venue}` : ''}
            </p>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink/55">
        No login needed. You'll get a private link to your plan. Keep it safe: anyone with it can edit.
      </p>
    </div>
  )
}
