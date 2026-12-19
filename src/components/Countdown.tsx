import { AnimatePresence, motion } from 'motion/react'
import type { CountdownState, Remaining } from '../lib/countdown'
import { spring } from '../lib/motion'

/** A digit block that rolls up when its value changes. */
function Tile({ value, label, dark }: { value: number; label: string; dark?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-1 flex-col items-center rounded-3xl py-3 md:py-4 ${dark ? 'bg-ivory/10 ring-1 ring-inset ring-ivory/15' : 'bg-maroon/5'}`}>
      <div className="relative h-10 w-full overflow-hidden text-center md:h-14">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={{ y: '-100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={spring}
            className="display tabular block text-[clamp(1.6rem,7vw,2.1rem)] font-semibold leading-10 md:text-[2.75rem] md:leading-[3.5rem]"
          >
            {String(value).padStart(2, '0')}
          </motion.span>
        </AnimatePresence>
      </div>
      <span className={`mt-1 text-[0.7rem] font-semibold uppercase tracking-wider ${dark ? 'text-gold-light' : 'text-ink/65'}`}>
        {label}
      </span>
    </div>
  )
}

export function BigCountdown({ left }: { left: Remaining }) {
  return (
    <div className="flex gap-1.5 md:gap-2.5" role="timer" aria-label={`${left.months} months, ${left.days} days, ${left.hours} hours, ${left.minutes} minutes to go`}>
      <Tile value={left.months} label="Months" dark />
      <Tile value={left.days} label="Days" dark />
      <Tile value={left.hours} label="Hours" dark />
      <Tile value={left.minutes} label="Mins" dark />
      <Tile value={left.seconds} label="Secs" dark />
    </div>
  )
}

/** One-line countdown for the smaller event cards. */
export function CompactCountdown({ state }: { state: CountdownState }) {
  if (state.kind === 'nodate') return <span className="text-ink/65">No date yet</span>
  if (state.kind === 'now') return <span className="font-semibold text-gold">Happening now</span>
  if (state.kind === 'done') return <span className="text-ink/65">Done · Mubarak!</span>
  const { months, days, hours, minutes } = state.left
  const part = (n: number, u: string) => (
    <span>
      <span className="font-bold text-ink">{n}</span>
      <span className="text-ink/65">{u}</span>
    </span>
  )
  return (
    <span className="tabular inline-flex gap-2 text-base">
      {months > 0 && part(months, 'mo')}
      {part(days, 'd')}
      {part(hours, 'h')}
      {part(minutes, 'm')}
    </span>
  )
}
