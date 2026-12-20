import { useId, useRef } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { addDays, format } from 'date-fns'
import PopChip from './PopChip'
import { VENUE_LABELS } from '../../lib/format'
import { fromLocal, inDays, partOfDay, toLocal } from '../../lib/schedule'
import type { VenueType } from '../../lib/types'

export interface DateCardEvent {
  key: string
  name: string
  local: string
  venue: string
  venue_type: VenueType
  auto?: boolean
}

const VENUE_TYPES: VenueType[] = ['hall', 'home', 'roof', 'street', 'farmhouse', 'other']
const TIMES = [
  { v: '15:00', label: '3 PM' },
  { v: '17:00', label: '5 PM' },
  { v: '19:00', label: '7 PM' },
  { v: '20:00', label: '8 PM' },
  { v: '21:00', label: '9 PM' },
]

/** One animated card per function, sliding in one after another. */
export default function DateCards({ events, onChange }: { events: DateCardEvent[]; onChange: (key: string, patch: Partial<DateCardEvent>) => void }) {
  return (
    <div className="space-y-4">
      {events.map((ev, i) => (
        <DateCard key={ev.key} ev={ev} index={i} onChange={(p) => onChange(ev.key, p)} />
      ))}
    </div>
  )
}

function DateCard({ ev, index, onChange }: { ev: DateCardEvent; index: number; onChange: (p: Partial<DateCardEvent>) => void }) {
  const id = useId()
  const reduce = useReducedMotion()
  const dateRef = useRef<HTMLInputElement>(null)
  const timeRef = useRef<HTMLInputElement>(null)
  const d = fromLocal(ev.local)
  const day = d ? format(d, 'yyyy-MM-dd') : ''
  const time = d ? format(d, 'HH:mm') : '19:00'
  const preview = inDays(ev.local)
  const custom = !TIMES.some((t) => t.v === time)

  // Any change by the user makes this date theirs (no longer a suggestion)
  const setDay = (v: string) => v && onChange({ local: `${v}T${time}`, auto: false })
  const setTime = (v: string) => v && onChange({ local: `${day || format(new Date(), 'yyyy-MM-dd')}T${v}`, auto: false })
  const nudge = (n: number) => d && onChange({ local: toLocal(addDays(d, n)), auto: false })
  const openPicker = (el: HTMLInputElement | null) => {
    try {
      el?.showPicker?.()
    } catch {
      /* not supported: the native control still opens on tap */
    }
  }

  return (
    <motion.section
      initial={reduce ? { opacity: 0 } : { opacity: 0, x: 48, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      transition={{ type: 'spring', bounce: 0.22, duration: 0.55, delay: 0.08 + index * 0.09 }}
      className="rounded-[1.75rem] bg-white p-4 shadow-[0_1px_2px_rgb(42_26_31/0.06),0_8px_24px_rgb(42_26_31/0.07)]"
      aria-labelledby={`${id}-name`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id={`${id}-name`} className="display text-2xl font-semibold text-maroon">
          {ev.name}
        </h3>
        <AnimatePresence>
          {ev.auto && (
            <motion.span
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="rounded-full bg-gold/25 px-2.5 py-1 text-xs font-bold text-[#6B5420] ring-1 ring-gold/50"
            >
              ✨ Suggested
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Date: a big friendly button over the native picker, with ±1 day nudges */}
      <div className="mt-3 flex items-stretch gap-2">
        <button type="button" onClick={() => nudge(-1)} aria-label={`${ev.name}: one day earlier`} className="tap flex w-11 shrink-0 items-center justify-center rounded-2xl bg-ink/5 text-xl text-ink">
          ‹
        </button>
        <div className="relative min-h-14 flex-1 rounded-2xl bg-ivory ring-1 ring-ink/10 focus-within:ring-2 focus-within:ring-maroon">
          <div aria-hidden className="pointer-events-none flex h-full flex-col items-center justify-center px-2 text-center">
            <span className="text-lg font-semibold leading-tight text-ink">{d ? format(d, 'EEE, d MMM yyyy') : 'Pick a date'}</span>
            <span className="text-xs font-semibold text-ink/55">Tap to change</span>
          </div>
          <input
            ref={dateRef}
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
            onClick={(e) => openPicker(e.currentTarget)}
            aria-label={`Date of the ${ev.name}`}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </div>
        <button type="button" onClick={() => nudge(1)} aria-label={`${ev.name}: one day later`} className="tap flex w-11 shrink-0 items-center justify-center rounded-2xl bg-ink/5 text-xl text-ink">
          ›
        </button>
      </div>

      {/* Time: common times as chips, or any other time */}
      <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label={`Time of the ${ev.name}`}>
        {TIMES.map((t) => (
          <PopChip key={t.v} role="radio" on={time === t.v} onClick={() => setTime(t.v)} className="min-h-11 px-3.5 text-sm" onCls="bg-gold text-ink shadow-sm" offCls="bg-ink/5 text-ink/80">
            {t.label}
          </PopChip>
        ))}
        <div className={`relative inline-flex min-h-11 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold focus-within:ring-2 focus-within:ring-maroon ${custom ? 'bg-gold text-ink' : 'bg-ink/5 text-ink/80'}`}>
          <span aria-hidden>{custom && d ? format(d, 'h:mm a') : 'Other time'}</span>
          <input
            ref={timeRef}
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            onClick={(e) => openPicker(e.currentTarget)}
            aria-label={`Other time for the ${ev.name}`}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </div>
      </div>

      {/* Live preview */}
      <div className="mt-2 h-7 overflow-hidden" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={ev.local}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
            transition={{ type: 'spring', bounce: 0.3, duration: 0.35 }}
            className={`tabular text-[0.95rem] font-semibold ${preview.days != null && preview.days < 0 ? 'text-maroon' : 'text-[#2F4A37]'}`}
          >
            {preview.text}
            {preview.days != null && preview.days >= 0 && <span className="font-medium text-ink/60"> · {partOfDay(ev.local)}</span>}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Where */}
      <label className="mt-3 block space-y-1.5">
        <span className="text-sm font-semibold text-ink/75">Venue (optional)</span>
        <input
          value={ev.venue}
          onChange={(e) => onChange({ venue: e.target.value })}
          placeholder="e.g. Royal Palm, Lahore"
          maxLength={160}
          className="field min-h-12 w-full px-4 text-base outline-none placeholder:text-ink/40"
        />
      </label>
      <div className="mt-3 space-y-1.5">
        <span className="text-sm font-semibold text-ink/75">Venue type</span>
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label={`Venue type for the ${ev.name}`}>
          {VENUE_TYPES.map((vt) => (
            <PopChip key={vt} role="radio" on={ev.venue_type === vt} onClick={() => onChange({ venue_type: vt })} className="min-h-11 px-3.5 text-sm" onCls="bg-maroon text-ivory" offCls="bg-ink/5 text-ink/75">
              {VENUE_LABELS[vt]}
            </PopChip>
          ))}
        </div>
      </div>
    </motion.section>
  )
}
