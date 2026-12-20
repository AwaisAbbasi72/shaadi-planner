import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import MoneyInput from './MoneyInput'
import Sheet from './Sheet'
import ShaadiCompanion, { type CompanionState } from './ShaadiCompanion'
import Guide, { GUIDE_NAMES, GuideProvider, guideFor } from './Guide'
import CityPicker from './setup/CityPicker'
import DateCards from './setup/DateCards'
import PopChip from './setup/PopChip'
import { createWedding } from '../lib/api'
import { cityLine } from '../lib/cities'
import { eventDate, pkr, VENUE_LABELS } from '../lib/format'
import { spring } from '../lib/motion'
import { coupleName, OUR_SHAADI, splitCouple } from '../lib/names'
import { clearDraft, loadDraft, rememberWedding, saveDraft } from '../lib/saved'
import { fromLocal, inDays, suggestDates } from '../lib/schedule'
import type { Side, VenueType } from '../lib/types'

const PRESETS = ['Dholki', 'Mayun', 'Mehndi', 'Nikkah', 'Baraat', 'Walima']

interface DraftEvent {
  key: string
  name: string
  local: string // value of <input type="datetime-local">
  venue: string
  venue_type: VenueType
  auto?: boolean // date is still our suggestion
}

interface Draft {
  side: Side | null
  bride_name: string
  groom_name: string
  bride_skip: boolean
  groom_skip: boolean
  city: string
  events: DraftEvent[]
  total_budget: number | null
  saved_so_far: number | null
  gold_rate_per_tola: number | null
}

const EMPTY: Draft = {
  side: null,
  bride_name: '',
  groom_name: '',
  bride_skip: false,
  groom_skip: false,
  city: '',
  events: [],
  total_budget: null,
  saved_so_far: null,
  gold_rate_per_tola: null,
}

const STEPS = ['side', 'names', 'city', 'events', 'when', 'budget', 'savings', 'gold', 'review'] as const
type Step = (typeof STEPS)[number]

const TITLES: Record<Step, string> = {
  side: 'Whose side are you planning for?',
  names: 'Who is getting married?',
  city: 'Which city?',
  events: 'Which functions?',
  when: 'When and where?',
  budget: 'Total budget',
  savings: 'Saved so far',
  gold: 'Gold rate',
  review: 'All set?',
}

// Draft format version: older drafts (one couple-names box, income question) are upgraded
const VERSION = 2

interface Stored {
  v?: number
  draft: Draft & { couple_names?: string }
  step: number
}

function restore(stored: Stored | null): { draft: Draft; step: number } {
  if (!stored) return { draft: EMPTY, step: 0 }
  const old = stored.draft ?? {}
  const names = old.bride_name === undefined && old.couple_names ? splitCouple(old.couple_names) : null
  const draft: Draft = {
    ...EMPTY,
    ...old,
    ...(names ? { bride_name: names.bride, groom_name: names.groom } : {}),
  }
  return { draft, step: stored.v === VERSION ? Math.min(stored.step ?? 0, STEPS.length - 1) : 0 }
}

function newKey() {
  return Math.random().toString(36).slice(2)
}

/** Waits a moment after typing stops, so the guide doesn't chatter on every keystroke. */
function useSettled<T>(value: T, ms = 450): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

/** The guide reacts to each answer. */
function react(step: Step, d: Draft): { pose: CompanionState; say: string } {
  switch (step) {
    case 'names': {
      const b = d.bride_name.trim()
      const g = d.groom_name.trim()
      if (b && g) return { pose: 'blushing', say: `Mashallah! ${b} & ${g}. What a lovely pair.` }
      if (d.bride_skip && d.groom_skip) return { pose: 'reassuring', say: `No problem. I’ll call it “${OUR_SHAADI}” for now.` }
      if (b || g) return { pose: 'thinking', say: `${b || g}, lovely! And the other name?` }
      return { pose: 'thinking', say: 'Lovely. Who’s the lucky couple?' }
    }
    case 'city':
      return d.city ? { pose: 'excited', say: cityLine(d.city) } : { pose: 'curious', say: 'Where’s the shaadi? Tap a city or search.' }
    case 'events': {
      const n = d.events.length
      if (n === 0) return { pose: 'thinking', say: 'Pick every function you’re hosting.' }
      if (n >= 4) return { pose: 'excited', say: `${n} functions! What a celebration.` }
      return { pose: 'thumbs_up', say: `${n} ${n === 1 ? 'function' : 'functions'}. Lovely choice!` }
    }
    case 'when': {
      const soonest = Math.min(...d.events.map((e) => inDays(e.local).days ?? Infinity))
      if (!Number.isFinite(soonest)) return { pose: 'thinking', say: 'Pick the dates. I’ve suggested some to start.' }
      if (soonest < 0) return { pose: 'reassuring', say: 'One date is in the past. Give it another look?' }
      if (soonest < 30) return { pose: 'surprised', say: `Only ${soonest} days to go! We’ll move fast together.` }
      if (soonest < 90) return { pose: 'thinking', say: `${soonest} days to the first function. Plenty to do, plenty of time.` }
      return { pose: 'relieved', say: `${soonest} days away. Lots of time to plan, shukar!` }
    }
    case 'budget': {
      const b = d.total_budget ?? 0
      if (!b) return { pose: 'thinking', say: 'Roughly what can the family spend? No judgement!' }
      if (b >= 5_000_000) return { pose: 'surprised', say: `${pkr(b)}! A grand shaadi. I’ll help it go far.` }
      return { pose: 'thumbs_up', say: `${pkr(b)}, noted. We’ll make every rupee count.` }
    }
    case 'savings':
      return (d.saved_so_far ?? 0) > 0
        ? { pose: 'relieved', say: `${pkr(d.saved_so_far)} saved already. Well done!` }
        : { pose: 'thinking', say: 'Optional. Anything saved already? It shapes the savings plan.' }
    case 'gold':
      return d.gold_rate_per_tola
        ? { pose: 'thinking', say: 'Got it. I’ll price gold by the tola.' }
        : { pose: 'curious', say: 'Optional. Gold in tola is easier with today’s rate.' }
    case 'review':
      return { pose: 'thumbs_up', say: 'Looks wonderful. Ready when you are!' }
    default:
      return { pose: 'wave', say: 'Salam! Let’s start simple.' }
  }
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
  const [initial] = useState(() => restore(loadDraft<Stored>()))
  const [stepIndex, setStepIndex] = useState(initial.step)
  const [draft, setDraft] = useState<Draft>(initial.draft)
  const [dir, setDir] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reduce = useReducedMotion()
  const scroller = useRef<HTMLDivElement>(null)

  // Keep a draft so closing the sheet never loses answers
  useEffect(() => saveDraft({ v: VERSION, draft, step: stepIndex } satisfies Stored), [draft, stepIndex])

  const step = STEPS[stepIndex]
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const names = coupleName(draft.bride_name, draft.groom_name)

  // Fill in suggested dates when the dates step opens (and keep them in step with the user's changes)
  useEffect(() => {
    if (step === 'when') setDraft((d) => ({ ...d, events: suggestDates(d.events) }))
  }, [step])

  const settled = useSettled(draft)
  const mood = error ? { pose: 'reassuring' as CompanionState, say: error } : react(step, settled)

  const valid: Record<Step, boolean> = {
    side: draft.side !== null,
    names: (draft.bride_name.trim().length > 0 || draft.bride_skip) && (draft.groom_name.trim().length > 0 || draft.groom_skip),
    city: true,
    events: draft.events.length > 0,
    when: draft.events.every((e) => e.name.trim() && fromLocal(e.local)),
    budget: (draft.total_budget ?? 0) > 0,
    savings: true,
    gold: true,
    review: true,
  }

  const go = (delta: number) => {
    setError(null)
    setDir(delta)
    setStepIndex((i) => Math.min(Math.max(i + delta, 0), STEPS.length - 1))
    scroller.current?.scrollTo({ top: 0 })
  }

  async function submit() {
    if (!draft.side) return
    setSaving(true)
    setError(null)
    try {
      const token = await createWedding({
        side: draft.side,
        couple_names: names,
        city: draft.city.trim(),
        total_budget: draft.total_budget ?? 0,
        monthly_income: null, // asked later, in Budget's savings plan
        saved_so_far: draft.saved_so_far ?? 0,
        gold_rate_per_tola: draft.gold_rate_per_tola,
        events: draft.events.map((e) => ({
          name: e.name.trim(),
          starts_at: fromLocal(e.local)!.toISOString(),
          venue: e.venue.trim(),
          venue_type: e.venue_type,
        })),
      })
      rememberWedding(token, names)
      clearDraft()
      onCreated(token)
    } catch {
      setError('That didn’t save, but your answers are safe. Check your internet and try once more.')
      setSaving(false)
    }
  }

  const isLast = step === 'review'
  const optional = step === 'city' || step === 'savings' || step === 'gold'
  const filledOptional =
    (step === 'city' && !!draft.city) || (step === 'savings' && draft.saved_so_far != null) || (step === 'gold' && draft.gold_rate_per_tola != null)
  const pct = ((stepIndex + 1) / STEPS.length) * 100

  if (created) {
    return (
      <GuideProvider side={draft.side}>
        <Done token={created} names={names} onOpen={onClose} />
      </GuideProvider>
    )
  }

  return (
    <GuideProvider side={draft.side}>
      {/* Back · progress with a sparkle at its leading edge · close */}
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
          className="relative h-2 flex-1 rounded-full bg-ink/10"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={stepIndex + 1}
          aria-label={`Question ${stepIndex + 1} of ${STEPS.length}`}
        >
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-gold to-[#E8C979]"
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={reduce ? { duration: 0 } : { type: 'spring', bounce: 0.3, duration: 0.6 }}
          >
            <span aria-hidden className="progress-sparkle absolute -right-2 top-1/2 -mt-2 block size-4">
              <svg viewBox="0 0 16 16" className="size-full">
                <path d="M8 0c.6 4.2 3.8 7.4 8 8-4.2.6-7.4 3.8-8 8-.6-4.2-3.8-7.4-8-8 4.2-.6 7.4-3.8 8-8z" fill="#FFE7A8" stroke="#C9A24B" strokeWidth=".8" />
              </svg>
            </span>
          </motion.div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close, your answers are kept" className="tap flex size-11 items-center justify-center rounded-full text-ink">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {/* Step 1 has both guides on the cards; after that, the chosen guide leads and reacts */}
        {step !== 'side' && (
          <div className="px-6 pt-3">
            <ShaadiCompanion state={mood.pose} say={mood.say} named size={64} bubble="right" eager burstKey={`${step}-${mood.pose}`} />
          </div>
        )}
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={step}
            custom={dir}
            variants={{
              enter: (d: number) => ({ x: d * 64, opacity: 0, scale: 0.98 }),
              center: { x: 0, opacity: 1, scale: 1 },
              exit: (d: number) => ({ x: d * -64, opacity: 0, scale: 0.98 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={reduce ? { duration: 0.2 } : { type: 'spring', bounce: 0.2, duration: 0.5 }}
            className="px-6 pb-6 pt-5"
          >
            <p className="eyebrow text-maroon/70">
              Question {stepIndex + 1} of {STEPS.length}
            </p>
            <h2 className="display mt-1 text-[clamp(1.75rem,6vw,2.25rem)] font-semibold text-maroon">{TITLES[step]}</h2>
            <div className="mt-6">
              {step === 'side' && <SideStep value={draft.side} onChange={(side) => set({ side })} />}
              {step === 'names' && <NamesStep draft={draft} set={set} />}
              {step === 'city' && <CityPicker value={draft.city} onChange={(city) => set({ city })} />}
              {step === 'events' && <EventsStep events={draft.events} onChange={(events) => set({ events })} />}
              {step === 'when' && (
                <DateCards
                  events={draft.events}
                  onChange={(key, patch) =>
                    setDraft((d) => ({ ...d, events: suggestDates(d.events.map((e) => (e.key === key ? { ...e, ...patch } : e))) }))
                  }
                />
              )}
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
                <MoneyInput
                  label="Saved so far for the shaadi"
                  value={draft.saved_so_far}
                  onChange={(saved_so_far) => set({ saved_so_far })}
                  hint="Optional. You can add your monthly income later in Budget, for a savings plan."
                />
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
              {step === 'review' && <Review draft={draft} names={names} />}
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


/** One name box with its own "Skip for now". */
function NameBox({
  label,
  hint,
  value,
  skipped,
  onChange,
  onSkip,
  autoFocus,
}: {
  label: string
  hint: string
  value: string
  skipped: boolean
  onChange: (v: string) => void
  onSkip: (skip: boolean) => void
  autoFocus?: boolean
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label className="text-sm font-semibold text-ink/75" htmlFor={`name-${label}`}>
          {label}
        </label>
        {!skipped && !value.trim() && (
          <button type="button" onClick={() => onSkip(true)} className="tap min-h-11 rounded-full px-2 text-sm font-semibold text-maroon underline underline-offset-4">
            Skip for now
          </button>
        )}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {skipped ? (
          <motion.div
            key="skipped"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={spring}
            className="flex min-h-14 items-center justify-between gap-2 rounded-[1.25rem] bg-ink/5 px-4"
          >
            <span className="text-ink/60">Skipped. Add it any time from home.</span>
            <button type="button" onClick={() => onSkip(false)} className="tap min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-maroon ring-1 ring-maroon/15">
              Add name
            </button>
          </motion.div>
        ) : (
          <motion.input
            key="input"
            id={`name-${label}`}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={spring}
            className="field min-h-14 w-full px-4 text-lg outline-none placeholder:text-ink/35"
            value={value}
            placeholder={hint}
            autoFocus={autoFocus}
            autoComplete="off"
            maxLength={60}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function NamesStep({ draft, set }: { draft: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className="space-y-5">
      <NameBox
        label="Bride’s name"
        hint="e.g. Ayesha"
        value={draft.bride_name}
        skipped={draft.bride_skip}
        onChange={(bride_name) => set({ bride_name })}
        onSkip={(bride_skip) => set({ bride_skip, bride_name: '' })}
        autoFocus={!draft.bride_skip}
      />
      <NameBox
        label="Groom’s name"
        hint="e.g. Hamza"
        value={draft.groom_name}
        skipped={draft.groom_skip}
        onChange={(groom_name) => set({ groom_name })}
        onSkip={(groom_skip) => set({ groom_skip, groom_name: '' })}
      />
      <p className="text-sm text-ink/60">
        Shows as <span className="font-semibold text-ink">{coupleName(draft.bride_name, draft.groom_name)}</span>. You can change it later.
      </p>
    </div>
  )
}

function EventsStep({ events, onChange }: { events: DraftEvent[]; onChange: (e: DraftEvent[]) => void }) {
  const [custom, setCustom] = useState('')
  const has = (name: string) => events.some((e) => e.name.toLowerCase() === name.toLowerCase())

  const add = (name: string) => {
    if (!name.trim() || has(name)) return
    const next = [...events, { key: newKey(), name: name.trim(), local: '', venue: '', venue_type: 'hall' as VenueType, auto: true }]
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
            <PopChip key={p} on={on} onClick={() => toggle(p)}>
              <span aria-hidden>{on ? '✓' : '+'}</span>
              {p}
            </PopChip>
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

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-ink/65">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  )
}

function Review({ draft, names }: { draft: Draft; names: string }) {
  return (
    <div className="space-y-4">
      <dl className="divide-y divide-ink/5 rounded-3xl bg-white px-4">
        <Row label="Side" value={draft.side === 'bride' ? "Bride's side" : "Groom's side"} />
        <Row label="Couple" value={names} />
        {draft.city && <Row label="City" value={draft.city} />}
        <Row label="Budget" value={<span className="tabular">{pkr(draft.total_budget)}</span>} />
        {draft.saved_so_far != null && <Row label="Saved so far" value={<span className="tabular">{pkr(draft.saved_so_far)}</span>} />}
        {draft.gold_rate_per_tola != null && <Row label="Gold / tola" value={<span className="tabular">{pkr(draft.gold_rate_per_tola)}</span>} />}
      </dl>
      <ul className="divide-y divide-ink/5 rounded-3xl bg-white px-4">
        {draft.events.map((e) => {
          const d = fromLocal(e.local)
          return (
            <li key={e.key} className="py-3">
              <p className="font-semibold text-maroon">{e.name}</p>
              <p className="text-sm text-ink/65">
                {d ? eventDate(d.toISOString()) : 'No date'} · {VENUE_LABELS[e.venue_type]}
                {e.venue ? ` · ${e.venue}` : ''}
              </p>
            </li>
          )
        })}
      </ul>
      <p className="text-sm text-ink/65">No login needed. You'll get a private link to your plan. Keep it safe: anyone with it can edit.</p>
    </div>
  )
}
