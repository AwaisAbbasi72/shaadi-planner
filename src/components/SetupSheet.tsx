import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import MoneyInput from './MoneyInput'
import Sheet from './Sheet'
import ShaadiCompanion from './ShaadiCompanion'
import Guide, { GUIDE_NAMES, GuideProvider, guideFor } from './Guide'
import { createWedding } from '../lib/api'
import { eventDate, pkr, VENUE_LABELS } from '../lib/format'
import { spring } from '../lib/motion'
import { clearDraft, loadDraft, rememberWedding, saveDraft } from '../lib/saved'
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

const EMPTY: Draft = {
  side: null,
  couple_names: '',
  city: '',
  events: [],
  total_budget: null,
  monthly_income: null,
  saved_so_far: null,
  gold_rate_per_tola: null,
}

const STEPS = ['side', 'names', 'events', 'when', 'budget', 'savings', 'gold', 'review'] as const
type Step = (typeof STEPS)[number]

const TITLES: Record<Step, string> = {
  side: 'Whose side are you planning for?',
  names: 'Who is getting married?',
  events: 'Which functions?',
  when: 'When and where?',
  budget: 'Total budget',
  savings: 'Income and savings',
  gold: 'Gold rate',
  review: 'All set?',
}

const SAY: Record<Step, string> = {
  side: 'Salam! Let’s start simple.',
  names: 'Lovely. Who’s the lucky couple?',
  events: 'What a lovely pair! Now pick every function you’re hosting.',
  when: 'Rough dates are fine. You can change them later.',
  budget: 'Roughly what can the family spend? No judgement!',
  savings: 'Optional. It helps me build a monthly savings plan.',
  gold: 'Optional. Gold in tola is easier with today’s rate.',
  review: 'Looks wonderful. Ready when you are!',
}

interface Stored {
  draft: Draft
  step: number
}

function newKey() {
  return Math.random().toString(36).slice(2)
}

export default function SetupSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [created, setCreated] = useState<string | null>(null)
  // Once the plan exists, closing the sheet (any way) opens it
  const close = () => {
    onClose()
    if (created) {
      navigate(`/w/${created}?new=1`, { replace: true })
      setCreated(null)
    }
  }
  return (
    <Sheet open={open} onClose={close} label="Plan your shaadi" tall>
      <SetupFlow onClose={close} created={created} onCreated={setCreated} />
    </Sheet>
  )
}

function SetupFlow({ onClose, created, onCreated }: { onClose: () => void; created: string | null; onCreated: (token: string) => void }) {
  const [stored] = useState(() => loadDraft<Stored>())
  const [stepIndex, setStepIndex] = useState(() => Math.min(stored?.step ?? 0, STEPS.length - 1))
  const [draft, setDraft] = useState<Draft>(() => ({ ...EMPTY, ...stored?.draft }))
  const [dir, setDir] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Keep a draft so closing the sheet never loses answers
  useEffect(() => saveDraft({ draft, step: stepIndex } satisfies Stored), [draft, stepIndex])

  const step = STEPS[stepIndex]
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  const valid: Record<Step, boolean> = {
    side: draft.side !== null,
    names: draft.couple_names.trim().length > 1,
    events: draft.events.length > 0,
    when: draft.events.every((e) => e.name.trim() && e.local),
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
      clearDraft()
      onCreated(token)
    } catch {
      setError('That didn’t save, but your answers are safe. Check your internet and try once more.')
      setSaving(false)
    }
  }

  const isLast = step === 'review'
  const optional = step === 'savings' || step === 'gold'
  const filledOptional =
    (step === 'savings' && (draft.monthly_income != null || draft.saved_so_far != null)) ||
    (step === 'gold' && draft.gold_rate_per_tola != null)

  if (created) {
    return (
      <GuideProvider side={draft.side}>
        <Done token={created} names={draft.couple_names.trim()} onOpen={onClose} />
      </GuideProvider>
    )
  }

  return (
    <GuideProvider side={draft.side}>
      {/* Back · progress · close */}
      <header className="flex shrink-0 items-center gap-3 px-3 pb-1 md:pt-3">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={stepIndex === 0}
          aria-label="Back"
          className="tap flex size-11 items-center justify-center rounded-full text-ink disabled:opacity-0"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path d="M12.5 4 6.5 10l6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div
          className="flex flex-1 gap-1"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={stepIndex + 1}
          aria-label={`Question ${stepIndex + 1} of ${STEPS.length}`}
        >
          {STEPS.map((s, i) => (
            <div key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10">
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
        <button type="button" onClick={onClose} aria-label="Close, your answers are kept" className="tap flex size-11 items-center justify-center rounded-full text-ink">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {/* Step 1 has both guides on the cards; after that, the chosen guide leads */}
        {step !== 'side' && (
          <div className="px-6 pt-3">
            <ShaadiCompanion
              state={error ? 'reassuring' : step === 'events' && draft.couple_names.trim() ? 'blushing' : step === 'review' ? 'thumbs_up' : 'thinking'}
              say={error ?? SAY[step]}
              named
              size={64}
              bubble="right"
              eager
            />
          </div>
        )}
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
            className="px-6 pb-6 pt-5"
          >
            <p className="eyebrow text-maroon/70">
              Question {stepIndex + 1} of {STEPS.length}
            </p>
            <h2 className="display mt-1 text-[clamp(1.75rem,6vw,2.25rem)] font-semibold text-maroon">{TITLES[step]}</h2>
            <div className="mt-6">
              {step === 'side' && <SideStep value={draft.side} onChange={(side) => set({ side })} />}
              {step === 'names' && <NamesStep draft={draft} set={set} />}
              {step === 'events' && <EventsStep events={draft.events} onChange={(events) => set({ events })} />}
              {step === 'when' && <WhenStep events={draft.events} onChange={(events) => set({ events })} />}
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
                  <MoneyInput label="Monthly household income" value={draft.monthly_income} onChange={(monthly_income) => set({ monthly_income })} />
                  <MoneyInput label="Saved so far for the shaadi" value={draft.saved_so_far} onChange={(saved_so_far) => set({ saved_so_far })} />
                </div>
              )}
              {step === 'gold' && (
                <div className="space-y-4">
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

      {/* Pinned action */}
      <div className="shrink-0 border-t border-ink/5 px-6 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">
        <button
          type="button"
          disabled={!valid[step] || saving}
          onClick={() => (isLast ? submit() : go(1))}
          className="tap btn-primary min-h-14 w-full text-lg"
        >
          {isLast ? (saving ? 'Creating…' : 'Create my shaadi plan') : optional && !filledOptional ? 'Skip' : 'Continue'}
        </button>
      </div>
    </GuideProvider>
  )
}

/* ---------- Steps ---------- */

const SIDES: { side: Side; title: string; urdu: string }[] = [
  { side: 'bride', title: 'Bride’s side', urdu: 'Ladki walay' },
  { side: 'groom', title: 'Groom’s side', urdu: 'Larkay walay' },
]

/** Two big cards: Bride's side with Guddi, Groom's side with Munna. */
function SideStep({ value, onChange }: { value: Side | null; onChange: (s: Side) => void }) {
  return (
    <div role="radiogroup" aria-label="Whose side" className="grid grid-cols-2 gap-3">
      {SIDES.map(({ side, title, urdu }) => {
        const on = value === side
        const who = guideFor(side)
        return (
          <button
            key={side}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(side)}
            className={`tap relative flex min-h-56 flex-col items-center justify-center gap-2 rounded-[1.75rem] border-2 px-3 py-5 text-center transition-colors ${
              on ? 'border-maroon bg-maroon/5' : 'border-ink/10 bg-white'
            }`}
          >
            <Guide who={who} pose={on ? 'celebrate' : 'wave'} size={96} eager burstKey={on ? side : undefined} />
            <span className="mt-1 block text-lg font-semibold leading-tight text-ink">{title}</span>
            <span className="block text-sm text-ink/65">{urdu}</span>
            <span className={`block text-sm font-semibold ${on ? 'text-maroon' : 'text-ink/55'}`}>
              {GUIDE_NAMES[who]} will guide you
            </span>
            <span
              aria-hidden
              className={`absolute right-3 top-3 flex size-6 items-center justify-center rounded-full border-2 ${on ? 'border-maroon bg-maroon' : 'border-ink/25'}`}
            >
              {on && <span className="size-2 rounded-full bg-ivory" />}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Done: the chosen guide celebrates, with the private link to keep. */
function Done({ token, names, onOpen }: { token: string; names: string; onOpen: () => void }) {
  const link = `${location.origin}/w/${token}`
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      window.prompt('Copy your private link:', link)
    }
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-6 text-center md:pt-10">
      <ShaadiCompanion state="celebrate" size={128} eager named bubble="bottom" say={`Mubarak! ${names ? `${names}’s` : 'Your'} plan is ready.`} />
      <h2 className="display mt-5 text-[clamp(1.9rem,6vw,2.5rem)] font-semibold text-maroon">Your shaadi plan is ready</h2>
      <p className="mt-2 max-w-sm text-ink/75">This private link is your key. Save it somewhere safe, like your own WhatsApp chat. Anyone with it can edit.</p>
      <p className="mt-4 w-full max-w-sm break-all rounded-3xl bg-white px-4 py-3 text-left text-sm font-semibold text-ink ring-1 ring-ink/10">{link}</p>
      <div className="mt-4 flex w-full max-w-sm flex-col gap-3">
        <button type="button" onClick={copy} className="tap btn-glass min-h-12 bg-white ring-1 ring-maroon/20">
          {copied ? 'Copied ✓' : 'Copy my private link'}
        </button>
        <button type="button" onClick={onOpen} className="tap btn-primary min-h-14 text-lg">
          Open my plan
        </button>
      </div>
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
      <span className="block text-sm font-semibold text-ink/75">{label}</span>
      <input
        className="field min-h-14 w-full px-4 text-lg outline-none placeholder:text-ink/35"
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
      <TextField label="Couple names" value={draft.couple_names} onChange={(couple_names) => set({ couple_names })} placeholder="Ayesha & Hamza" autoFocus />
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
  const toggle = (name: string) => (has(name) ? onChange(events.filter((e) => e.name.toLowerCase() !== name.toLowerCase())) : add(name))
  const customs = events.filter((e) => !PRESETS.includes(e.name))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {[...PRESETS, ...customs.map((e) => e.name)].map((p) => {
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
          placeholder="Other, e.g. Qawwali night"
          aria-label="Add another function"
          maxLength={60}
          className="field min-h-12 min-w-0 flex-1 px-4 outline-none placeholder:text-ink/40"
        />
        <button type="submit" disabled={!custom.trim()} className="tap min-h-12 rounded-full bg-ink px-5 font-semibold text-ivory disabled:opacity-30">
          Add
        </button>
      </form>
    </div>
  )
}

function WhenStep({ events, onChange }: { events: DraftEvent[]; onChange: (e: DraftEvent[]) => void }) {
  const update = (key: string, patch: Partial<DraftEvent>) => onChange(events.map((e) => (e.key === key ? { ...e, ...patch } : e)))
  return (
    <div className="space-y-4">
      {events.map((ev) => (
        <div key={ev.key} className="space-y-4 rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgb(42_26_31/0.06),0_8px_24px_rgb(42_26_31/0.06)]">
          <h3 className="display text-2xl font-semibold text-maroon">{ev.name}</h3>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-ink/75">Date and time</span>
            <input
              type="datetime-local"
              value={ev.local}
              onChange={(e) => update(ev.key, { local: e.target.value })}
              className="field min-h-12 w-full px-4 text-base outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-ink/75">Venue (optional)</span>
            <input
              value={ev.venue}
              onChange={(e) => update(ev.key, { venue: e.target.value })}
              placeholder="e.g. Royal Palm, Lahore"
              maxLength={160}
              className="field min-h-12 w-full px-4 text-base outline-none placeholder:text-ink/40"
            />
          </label>
          <div className="space-y-1.5">
            <span className="text-sm font-semibold text-ink/75">Venue type</span>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {VENUE_TYPES.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  aria-pressed={ev.venue_type === vt}
                  onClick={() => update(ev.key, { venue_type: vt })}
                  className={`tap min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors ${
                    ev.venue_type === vt ? 'bg-gold text-ink' : 'bg-ink/5 text-ink/75'
                  }`}
                >
                  {VENUE_LABELS[vt]}
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}
      {events.some((e) => !e.local) && <p className="text-sm text-ink/65">Add a date and time to each function to continue.</p>}
    </div>
  )
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-ink/65">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  )
}

function Review({ draft }: { draft: Draft }) {
  return (
    <div className="space-y-4">
      <dl className="divide-y divide-ink/5 rounded-3xl bg-white px-4">
        <Row label="Side" value={draft.side === 'bride' ? "Bride's side" : "Groom's side"} />
        <Row label="Couple" value={draft.couple_names} />
        {draft.city && <Row label="City" value={draft.city} />}
        <Row label="Budget" value={<span className="tabular">{pkr(draft.total_budget)}</span>} />
        {draft.monthly_income != null && <Row label="Monthly income" value={<span className="tabular">{pkr(draft.monthly_income)}</span>} />}
        {draft.saved_so_far != null && <Row label="Saved so far" value={<span className="tabular">{pkr(draft.saved_so_far)}</span>} />}
        {draft.gold_rate_per_tola != null && <Row label="Gold / tola" value={<span className="tabular">{pkr(draft.gold_rate_per_tola)}</span>} />}
      </dl>
      <ul className="divide-y divide-ink/5 rounded-3xl bg-white px-4">
        {draft.events.map((e) => (
          <li key={e.key} className="py-3">
            <p className="font-semibold text-maroon">{e.name}</p>
            <p className="text-sm text-ink/65">
              {e.local ? eventDate(new Date(e.local).toISOString()) : 'No date'} · {VENUE_LABELS[e.venue_type]}
              {e.venue ? ` · ${e.venue}` : ''}
            </p>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink/65">No login needed. You'll get a private link to your plan. Keep it safe: anyone with it can edit.</p>
    </div>
  )
}
