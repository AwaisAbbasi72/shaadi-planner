import { useEffect, useSyncExternalStore, type CSSProperties } from 'react'
import { listSaved } from './saved'

/*
 * The opening animation that plays once per full page load (never on in-app tab changes).
 *
 *   cover  → the maroon layer is up; the page renders and loads its data underneath
 *   reveal → the layer leaves, the logo glides into the header, the page rises in
 *   done   → normal app
 *
 * It ends once BOTH its minimum animation has played and nothing is holding it (data, lazy tabs),
 * so it covers the loading time instead of adding to it. A tap or Escape ends it at any time.
 */

export type OpeningPhase = 'cover' | 'reveal' | 'done'
/** curtain: welcome page, first visit · full: other pages, first visit · quick: later reloads · reduced: a plain fade */
export type OpeningKind = 'curtain' | 'full' | 'quick' | 'reduced'

const SEEN_KEY = 'shaadi.openingSeen'
const isBrowser = typeof window !== 'undefined'

function pickKind(): OpeningKind | null {
  if (!isBrowser) return null
  const path = location.pathname.replace(/\/+$/, '') || '/'
  // Guests' invitation cards have their own opening
  if (path.startsWith('/i/')) return null
  let first = false
  try {
    first = !sessionStorage.getItem(SEEN_KEY)
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* private mode: treat as a reload */
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'reduced'
  if (!first) return 'quick'
  // `/` shows the welcome page only when this device has no saved plan (otherwise it opens the plan)
  const welcome = path === '/welcome' || (path === '/' && listSaved().length === 0)
  return welcome ? 'curtain' : 'full'
}

/** Decided once, when the app first loads. */
export const OPENING_KIND: OpeningKind | null = pickKind()

/** Spring for the logo gliding from the opening into the header. */
export const GLIDE = { type: 'spring', bounce: 0, duration: OPENING_KIND === 'quick' ? 0.4 : 0.6 } as const

let phase: OpeningPhase = OPENING_KIND ? 'cover' : 'done'
let holds = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((fn) => fn())
const subscribe = (fn: () => void) => {
  subs.add(fn)
  return () => void subs.delete(fn)
}

function mark(p: OpeningPhase) {
  // CSS reads these: page scroll is locked during `cover`, content rises during `reveal`
  document.documentElement.dataset.opening = p
  if (OPENING_KIND) document.documentElement.dataset.openingKind = OPENING_KIND
}
if (isBrowser) mark(phase)

export function setOpeningPhase(next: OpeningPhase) {
  if (next === phase) return
  phase = next
  mark(next)
  emit()
}

export const getOpeningPhase = () => phase
export const getOpeningHolds = () => holds

export function useOpeningPhase(): OpeningPhase {
  return useSyncExternalStore(subscribe, getOpeningPhase, () => 'done' as const)
}

export function useOpeningHolds(): number {
  return useSyncExternalStore(subscribe, getOpeningHolds, () => 0)
}

/** Keep the opening up while `active` (e.g. while the wedding is loading), so it covers the wait. */
export function useHoldOpening(active: boolean) {
  useEffect(() => {
    if (!active || phase !== 'cover') return
    holds += 1
    emit()
    return () => {
      holds -= 1
      emit()
    }
  }, [active])
}

/** Drop into a Suspense fallback: the opening waits for the lazy screen to arrive. */
export function OpeningHold() {
  useHoldOpening(true)
  return null
}

/** Delay for the staggered rise-in after the opening (header first, then cards, then nav). See `.rise` in index.css. */
export const riseDelay = (ms: number) => ({ '--rise-delay': `${ms}ms` }) as CSSProperties
