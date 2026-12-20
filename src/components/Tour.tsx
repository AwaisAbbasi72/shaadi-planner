import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import Guide, { GUIDE_NAMES, useGuide, type Pose } from './Guide'
import { spring } from '../lib/motion'
import { useMediaQuery } from '../lib/useMediaQuery'

// ---- Shown once per device: finished or skipped both count ----
const DONE_KEY = 'shaadi.tourDone'

export function tourDone(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === '1'
  } catch {
    return true // no storage: don't nag on every visit
  }
}

function markTourDone() {
  try {
    localStorage.setItem(DONE_KEY, '1')
  } catch {
    /* ignore */
  }
}

interface StepDef {
  target: string // value of data-tour
  /** Used when the target isn't on screen (phones: Salami and Seating Plan live under More). */
  fallback?: { target: string; text: string }
  pose: Pose
  text: (name: string) => string
  demoOnly?: boolean
}

const STEPS: StepDef[] = [
  { target: 'greeting', pose: 'wave', text: (n) => `Salam! I’m ${n}. This counts down to every function.` },
  { target: 'budget', pose: 'thinking', text: () => 'Your budget, gold by tola and family loans live here.' },
  { target: 'tab-guests', pose: 'excited', text: () => 'Send WhatsApp invites and see who opened them and who’s coming.' },
  {
    target: 'tab-salami',
    pose: 'surprised',
    text: () => 'At the gate? Log every salami in seconds.',
    fallback: { target: 'tab-more', text: 'At the gate? Salami is under More: log every gift in seconds.' },
  },
  {
    target: 'tab-layout',
    pose: 'curious',
    text: () => 'Plan the roof or courtyard with chairs, stage and fairy lights.',
    fallback: { target: 'tab-more', text: 'The Seating Plan is under More too: chairs, stage and fairy lights.' },
  },
  { target: 'start', pose: 'thumbs_up', text: () => 'Ready? Start your own plan here.', demoOnly: true },
]

const DIM = 'rgba(20,16,24,0.62)'
const PAD = 8 // spotlight padding around the element
const GAP = 14 // space between spotlight and bubble
const EDGE = 12 // keep the bubble this far from the screen edge

/** The visible element for a data-tour key (the tab bar and side rail both have one). */
function findTarget(key: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`)
  for (const el of all) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el
  }
  return null
}

type Rect = { x: number; y: number; w: number; h: number }

interface Props {
  open: boolean
  isDemo: boolean
  onClose: () => void
  /** Demo only: the last step's "Let's plan!" opens the questionnaire. */
  onStartPlan: () => void
}

/** Guided walkthrough: dims the screen, spotlights one real feature at a time, the guide explains it. */
export default function Tour({ open, isDemo, onClose, onStartPlan }: Props) {
  const [steps, setSteps] = useState<StepDef[]>([])
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [ending, setEnding] = useState(false)
  const reduce = useReducedMotion()

  // Work out which steps exist on this screen size once the tour opens
  useEffect(() => {
    if (!open) return
    setI(0)
    setEnding(false)
    setRect(null)
    // Use each step's own target, or its fallback when that isn't on this screen size
    const pick = () =>
      STEPS.filter((s) => !s.demoOnly || isDemo).flatMap((s): StepDef[] => {
        if (findTarget(s.target)) return [s]
        if (s.fallback && findTarget(s.fallback.target)) {
          const fb = s.fallback
          return [{ ...s, target: fb.target, text: () => fb.text }]
        }
        return []
      })
    const found = pick()
    setSteps(found)
    if (found.length) return
    // The dashboard may still be rendering: look once more, then give up quietly
    const id = window.setTimeout(() => {
      const again = pick()
      if (again.length) setSteps(again)
      else onClose()
    }, 500)
    return () => clearTimeout(id)
  }, [open, isDemo, onClose])

  const step = steps[i]

  // Scroll the target into view, then measure it; keep measuring on scroll / resize
  useEffect(() => {
    if (!open || !step) return
    let raf = 0
    const measure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const el = findTarget(step.target)
        if (!el) return
        // Include anything that pokes out of the element (the guide peeking over the greeting card)
        let { left, top, right, bottom } = el.getBoundingClientRect()
        for (const c of el.children) {
          const r = c.getBoundingClientRect()
          if (r.width === 0 || r.height === 0) continue
          left = Math.min(left, r.left)
          top = Math.min(top, r.top)
          right = Math.max(right, r.right)
          bottom = Math.max(bottom, r.bottom)
        }
        setRect({ x: left - PAD, y: top - PAD, w: right - left + PAD * 2, h: bottom - top + PAD * 2 })
      })
    }
    const el = findTarget(step.target)
    if (el && getComputedStyle(el).position !== 'fixed' && !el.closest('nav')) {
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      // Tall elements: line up under the header; small ones: centre them
      const top = r.height > vh * 0.45 ? r.top + window.scrollY - 84 : r.top + window.scrollY - (vh - r.height) / 2
      window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' })
    }
    measure()
    const settle = window.setTimeout(measure, reduce ? 50 : 450)
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(settle)
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [open, step, reduce])

  const finish = useCallback(
    (startPlan: boolean) => {
      markTourDone()
      onClose()
      if (startPlan) onStartPlan()
    },
    [onClose, onStartPlan],
  )

  const last = i === steps.length - 1
  const next = useCallback(() => {
    if (ending) return
    if (!last) return setI((n) => n + 1)
    // The last step ends with a celebration, then hands over
    setEnding(true)
    window.setTimeout(() => finish(isDemo), reduce ? 400 : 1100)
  }, [last, ending, finish, isDemo, reduce])
  const back = useCallback(() => !ending && setI((n) => Math.max(0, n - 1)), [ending])
  const skip = useCallback(() => finish(false), [finish])

  // Escape skips, arrow keys move
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skip()
      else if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') back()
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, next, back, skip])

  return createPortal(
    <AnimatePresence>
      {open && step && rect && (
        <motion.div
          key="tour"
          className="fixed inset-0 z-[70]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          {/* Click catcher: the page stays put while the tour is open */}
          <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
          {/* Dim everything except a rounded spotlight */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute left-0 top-0"
            style={{ boxShadow: `0 0 0 200vmax ${DIM}`, borderRadius: Math.min(28, rect.h / 2) }}
            initial={false}
            animate={{ x: rect.x, y: rect.y, width: rect.w, height: rect.h }}
            transition={reduce ? { duration: 0 } : spring}
          />
          <motion.div
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 ring-2 ring-gold/80"
            style={{ borderRadius: Math.min(28, rect.h / 2) }}
            initial={false}
            animate={{ x: rect.x, y: rect.y, width: rect.w, height: rect.h }}
            transition={reduce ? { duration: 0 } : spring}
          />
          <Bubble
            rect={rect}
            index={i}
            total={steps.length}
            step={step}
            ending={ending}
            isDemo={isDemo}
            onBack={back}
            onNext={next}
            onSkip={skip}
          />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

interface BubbleProps {
  rect: Rect
  index: number
  total: number
  step: StepDef
  ending: boolean
  isDemo: boolean
  onBack: () => void
  onNext: () => void
  onSkip: () => void
}

function Bubble({ rect, index, total, step, ending, isDemo, onBack, onNext, onSkip }: BubbleProps) {
  const who = useGuide()
  const name = GUIDE_NAMES[who]
  const wide = useMediaQuery('(min-width: 768px)')
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const last = index === total - 1

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setSize({ w: el.offsetWidth, h: el.offsetHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Focus the bubble on every step so screen readers read it and keys work
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [index])

  const pos = place(rect, size, wide)
  const title = `${name}, step ${index + 1} of ${total}`

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      aria-describedby="tour-text"
      tabIndex={-1}
      onKeyDown={(e) => trapTab(e, ref.current)}
      className="surface absolute left-0 top-0 w-[min(22rem,calc(100vw-1.5rem))] rounded-[1.75rem] p-4 outline-none md:w-[22rem] md:p-5"
      initial={false}
      animate={{ x: pos.x, y: pos.y, opacity: size.h ? 1 : 0 }}
      transition={reduce ? { duration: 0.2 } : spring}
    >
      <div className="flex items-start gap-3">
        <Guide pose={ending ? 'celebrate' : step.pose} size={64} eager burstKey={ending ? 'end' : undefined} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow flex items-center justify-between gap-2 text-maroon">
            <span>{name}</span>
            <span className="tabular font-semibold normal-case tracking-normal text-ink/60">
              Step {index + 1} of {total}
            </span>
          </p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={ending ? 'end' : index}
              id="tour-text"
              aria-live="polite"
              className="mt-1 text-[1.02rem] font-medium leading-snug text-ink"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              {ending ? (isDemo ? 'Bismillah! Let’s make your plan.' : 'Bismillah! Happy planning.') : step.text(name)}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button type="button" onClick={onSkip} className="tap min-h-11 rounded-full px-3 text-sm font-semibold text-ink/70 underline underline-offset-4">
          Skip tour
        </button>
        <div className="ml-auto flex gap-2">
          {index > 0 && (
            <button type="button" onClick={onBack} disabled={ending} className="tap min-h-11 rounded-full bg-ink/5 px-4 font-semibold text-ink">
              Back
            </button>
          )}
          <button type="button" onClick={onNext} disabled={ending} className="tap btn-primary min-h-11 px-5 disabled:opacity-100">
            {last ? 'Let’s plan!' : 'Next'}
          </button>
        </div>
      </div>
    </motion.div>
  )
}

/** Phones: above or below the spotlight. Desktop: beside it, else above/below. Never over it if it can help it. */
function place(r: Rect, s: { w: number; h: number }, wide: boolean) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const clampX = (x: number) => Math.min(Math.max(EDGE, x), vw - s.w - EDGE)
  const clampY = (y: number) => Math.min(Math.max(EDGE, y), vh - s.h - EDGE)
  const below = vh - (r.y + r.h) - GAP - EDGE
  const above = r.y - GAP - EDGE
  if (wide) {
    const right = vw - (r.x + r.w) - GAP - EDGE
    const left = r.x - GAP - EDGE
    const midY = clampY(r.y + r.h / 2 - s.h / 2)
    if (right >= s.w) return { x: r.x + r.w + GAP, y: midY }
    if (left >= s.w) return { x: r.x - GAP - s.w, y: midY }
  }
  const x = clampX(r.x + r.w / 2 - s.w / 2)
  if (below >= s.h) return { x, y: r.y + r.h + GAP }
  if (above >= s.h) return { x, y: r.y - GAP - s.h }
  // Not enough room either side: sit at whichever edge has more space
  return { x, y: below >= above ? vh - s.h - EDGE : EDGE }
}

/** Keep Tab inside the bubble. */
function trapTab(e: ReactKeyboardEvent, root: HTMLElement | null) {
  if (e.key !== 'Tab' || !root) return
  const items = [...root.querySelectorAll<HTMLElement>('button:not([disabled])')]
  if (items.length === 0) return
  const first = items[0]
  const lastEl = items[items.length - 1]
  const active = document.activeElement
  if (e.shiftKey && (active === first || active === root)) {
    e.preventDefault()
    lastEl.focus()
  } else if (!e.shiftKey && active === lastEl) {
    e.preventDefault()
    first.focus()
  }
}
