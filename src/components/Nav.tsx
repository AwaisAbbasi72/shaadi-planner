import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { motion, useAnimationControls, useReducedMotion, type TargetAndTransition } from 'motion/react'
import Sheet from './Sheet'
import Wordmark from './Wordmark'
import { countdown } from '../lib/countdown'
import { spring } from '../lib/motion'
import { riseDelay } from '../lib/opening'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useNow } from '../lib/useNow'
import type { WeddingEvent } from '../lib/types'

/* ---------- Items ---------- */

export type NavId = 'home' | 'layout' | 'guests' | 'salami' | 'budget' | 'loans' | 'quick' | 'tour' | 'plans' | 'more'

export const ICONS: Record<NavId, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  guests: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3',
  budget: 'M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2',
  salami: 'M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v.01M18 15v.01',
  layout: 'M3 3h18v18H3zM3 9h18M9 21V9',
  loans: 'M3 18h4l5 3 8-4.5-1.6-2.2L13.5 16H10m-3 2v-6h3.5l3 2H16M15.5 3a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  quick: 'M12 7.5v9M7.5 12h9M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z',
  tour: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM15.5 8.5l-2 5-5 2 2-5z',
  plans: 'M4 8h16v12H4zM6.5 5h11M9 2h6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
}

export const TITLES: Record<NavId, string> = {
  home: 'Home',
  layout: 'Seating Plan',
  guests: 'Guests & Invites',
  salami: 'Salami',
  budget: 'Budget & Gold',
  loans: 'Loans',
  quick: 'Quick Expenses',
  tour: 'Show me around',
  plans: 'My plans',
  more: 'More',
}

// A small move per icon when it's tapped
const TAP: Partial<Record<NavId, TargetAndTransition>> = {
  home: { y: [0, -4, 0], scale: [1, 1.15, 1] },
  guests: { rotate: [0, -12, 10, 0] },
  budget: { scaleX: [1, 1.25, 0.95, 1], y: [0, -2, 0] },
  salami: { y: [0, -4, 0], rotate: [0, -8, 0] },
  layout: { rotate: [0, 90, 90], scale: [1, 0.85, 1] },
  loans: { x: [0, 3, -2, 0] },
  quick: { rotate: [0, 90] },
  tour: { rotate: [0, 200, 180, 360] },
  plans: { y: [0, -3, 0] },
  more: { scale: [1, 1.3, 1] },
}

function Icon({ id, size = 22, tapKey = 0 }: { id: NavId; size?: number; tapKey?: number }) {
  const controls = useAnimationControls()
  const reduce = useReducedMotion()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (!reduce && TAP[id]) controls.start({ ...TAP[id], transition: { duration: 0.5, ease: 'easeOut' } }).then(() => controls.set({ rotate: 0, x: 0, y: 0, scale: 1, scaleX: 1 }))
  }, [tapKey, id, controls, reduce])
  return (
    <motion.svg animate={controls} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className="relative shrink-0">
      <path d={ICONS[id]} stroke="currentColor" strokeWidth={id === 'more' ? 3.2 : 1.9} strokeLinecap="round" strokeLinejoin="round" />
    </motion.svg>
  )
}

/** Which nav item the current URL belongs to. */
function useActive(base: string): NavId | null {
  const { pathname, search } = useLocation()
  const p = pathname.replace(/\/$/, '')
  if (p === base) return 'home'
  if (p === `${base}/guests`) return 'guests'
  if (p === `${base}/salami`) return 'salami'
  if (p === `${base}/layout`) return 'layout'
  if (p === `${base}/budget`) return new URLSearchParams(search).get('view') === 'loans' ? 'loans' : 'budget'
  return null
}

const ROUTES: Partial<Record<NavId, string>> = { home: '', guests: 'guests', salami: 'salami', layout: 'layout', budget: 'budget', loans: 'budget?view=loans' }
const href = (base: string, id: NavId) => (ROUTES[id] ? `${base}/${ROUTES[id]}` : base)

interface NavProps {
  base: string
  isDemo: boolean
  quickOpen: boolean
  onQuick: () => void
  onTour: () => void
  onStartPlan: () => void
}

/* ---------- Desktop / tablet (1024px+): frosted side bar ---------- */

const RAIL_KEY = 'shaadi.railCollapsed'

function useCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(RAIL_KEY) === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    // The page and the planner make room for the bar through --rail-w
    document.documentElement.dataset.rail = collapsed ? 'collapsed' : 'open'
    try {
      localStorage.setItem(RAIL_KEY, collapsed ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [collapsed])
  useEffect(() => () => void delete document.documentElement.dataset.rail, [])
  return [collapsed, setCollapsed] as const
}

const GROUPS: { title: string; items: NavId[] }[] = [
  { title: 'Plan', items: ['home', 'layout'] },
  { title: 'People', items: ['guests', 'salami'] },
  { title: 'Money', items: ['budget', 'loans', 'quick'] },
  { title: 'Help', items: ['tour', 'plans'] },
]

export function SideBar({ base, isDemo, quickOpen, onQuick, onTour, onStartPlan, couple, events }: NavProps & { couple: string; events: WeddingEvent[] }) {
  const [collapsed, setCollapsed] = useCollapsed()
  const active = useActive(base)
  const navigate = useNavigate()
  // The bar only shows from 1024px; only then does the opening's logo glide into it
  const shown = useMediaQuery('(min-width: 1024px)')
  const [taps, setTaps] = useState<Partial<Record<NavId, number>>>({})
  const tap = (id: NavId) => setTaps((t) => ({ ...t, [id]: (t[id] ?? 0) + 1 }))
  const plansLabel = isDemo ? 'Start my plan' : TITLES.plans

  const action = (id: NavId) => {
    tap(id)
    if (id === 'quick') onQuick()
    else if (id === 'tour') onTour()
    else if (id === 'plans') (isDemo ? onStartPlan() : navigate('/welcome'))
  }

  return (
    <motion.nav
      aria-label="Sections"
      className="glass-ivory fixed bottom-4 left-4 top-4 z-30 hidden flex-col overflow-hidden rounded-[28px] text-ink lg:flex"
      initial={false}
      animate={{ width: collapsed ? '5rem' : '16rem' }}
      transition={spring}
    >
      <div className={`shrink-0 pb-4 pt-4 ${collapsed ? 'flex flex-col items-center px-2' : 'px-5'}`}>
        <Wordmark compact={collapsed} tone="dark" glide={shown} />
        <NextUp couple={couple} events={events} compact={collapsed} />
      </div>
      <div className={`h-px shrink-0 bg-ink/10 ${collapsed ? 'mx-4' : 'mx-5'}`} aria-hidden />

      {/* Soft edges where the links scroll under (shorter laptop screens) */}
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-6 [mask-image:linear-gradient(to_bottom,transparent_0,#000_0.75rem,#000_calc(100%-1.5rem),transparent)]">
        {GROUPS.map((g, gi) => (
          <div key={g.title} className="rise mt-4 first:mt-3" style={riseDelay(300 + gi * 50)}>
            {collapsed ? (
              gi > 0 && <div className="mx-auto mb-3 h-px w-8 bg-ink/10" aria-hidden />
            ) : (
              <p className="px-4 pb-1.5 text-[0.7rem] font-bold uppercase tracking-[0.12em] text-gold-deep">{g.title}</p>
            )}
            <ul className="space-y-1">
              {g.items.map((id) => {
                const label = id === 'plans' ? plansLabel : TITLES[id]
                // One pill at a time: while the quick expense panel is open it sits on "Quick Expenses"
                const on = (quickOpen ? 'quick' : active) === id
                const cls = `tap relative flex h-12 w-full items-center gap-3 rounded-full text-[0.95rem] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-maroon focus-visible:ring-offset-2 focus-visible:ring-offset-ivory ${
                  collapsed ? 'justify-center px-0' : 'px-4'
                } ${on ? 'text-ivory' : 'text-ink hover:bg-maroon/[0.08]'}`
                const inner = (
                  <>
                    {/* The active pill slides from link to link */}
                    {on && (
                      <motion.span
                        layoutId="rail-pill"
                        transition={spring}
                        className="absolute inset-0 rounded-full bg-maroon shadow-[inset_0_0_0_1px_rgb(201_162_75/0.95),0_6px_16px_rgb(122_31_43/0.3)]"
                      />
                    )}
                    <span className={`relative flex ${on ? 'text-gold-light' : 'text-maroon'}`}>
                      <Icon id={id} tapKey={taps[id]} />
                    </span>
                    {!collapsed && <span className="relative truncate">{label}</span>}
                  </>
                )
                return (
                  <li key={id}>
                    {ROUTES[id] !== undefined ? (
                      <Link
                        to={href(base, id)}
                        onClick={() => tap(id)}
                        data-tour={`tab-${id}`}
                        aria-current={active === id ? 'page' : undefined}
                        aria-label={collapsed ? label : undefined}
                        title={collapsed ? label : undefined}
                        className={cls}
                      >
                        {inner}
                      </Link>
                    ) : (
                      <button type="button" onClick={() => action(id)} aria-label={collapsed ? label : undefined} title={collapsed ? label : undefined} className={cls}>
                        {inner}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-label={collapsed ? 'Expand side bar' : 'Collapse side bar'}
        aria-expanded={!collapsed}
        style={riseDelay(500)}
        className={`rise tap m-3 flex h-12 shrink-0 items-center gap-2 rounded-full text-sm font-semibold text-ink/75 outline-none transition-colors hover:bg-maroon/[0.08] hover:text-ink focus-visible:ring-2 focus-visible:ring-maroon ${collapsed ? 'justify-center' : 'px-4'}`}
      >
        <motion.svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="text-maroon" animate={{ rotate: collapsed ? 180 : 0 }} transition={spring}>
          <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </motion.svg>
        {!collapsed && 'Collapse'}
      </button>
    </motion.nav>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Couple names and a live countdown to the next function, at the top of the side bar. */
function NextUp({ couple, events, compact }: { couple: string; events: WeddingEvent[]; compact: boolean }) {
  const now = useNow()
  const next = [...events]
    .filter((e) => e.starts_at && Date.parse(e.starts_at) > now.getTime())
    .sort((a, b) => Date.parse(a.starts_at!) - Date.parse(b.starts_at!))[0]
  const c = next ? countdown(next.starts_at, now) : null
  const left = c?.kind === 'upcoming' ? c.left : null
  const days = next ? Math.floor((Date.parse(next.starts_at!) - now.getTime()) / 86_400_000) : 0

  if (compact) {
    return next ? (
      <p className="rise mt-2 flex w-14 flex-col items-center rounded-2xl bg-maroon py-1.5 leading-tight shadow-[inset_0_0_0_1px_rgb(201_162_75/0.6)]" style={riseDelay(40)} title={`${next.name} in ${days} days`}>
        <span className="display tabular text-lg font-semibold text-gold-light" aria-hidden>{days}</span>
        <span className="text-[0.62rem] font-bold uppercase tracking-wide text-ivory/85" aria-hidden>days</span>
        <span className="sr-only">{`${next.name} in ${days} days`}</span>
      </p>
    ) : null
  }
  return (
    <div className="rise mt-3" style={riseDelay(40)}>
      <p className="display truncate text-[1.45rem] font-semibold leading-tight text-maroon">{couple}</p>
      {next && left ? (
        <>
          <p className="mt-2 truncate text-[0.7rem] font-bold uppercase tracking-[0.12em] text-gold-deep">Next · {next.name}</p>
          <p
            className="tabular mt-1.5 inline-flex items-baseline gap-1.5 rounded-full bg-maroon px-3.5 py-1.5 text-[0.95rem] font-semibold text-gold-light shadow-[inset_0_0_0_1px_rgb(201_162_75/0.6),0_4px_12px_rgb(122_31_43/0.22)]"
            aria-label={`${days} days, ${left.hours} hours, ${left.minutes} minutes to go`}
          >
            {[
              [days, 'd'],
              [pad(left.hours), 'h'],
              [pad(left.minutes), 'm'],
              [pad(left.seconds), 's'],
            ].map(([n, u]) => (
              <span key={u}>
                {n}
                <span className="ml-px text-xs text-ivory/80">{u}</span>
              </span>
            ))}
          </p>
        </>
      ) : (
        <p className="mt-1.5 text-sm text-ink/75">All functions are done. Mubarak!</p>
      )}
    </div>
  )
}

/* ---------- Phones: bending bottom bar with a centre + and More ---------- */

const BAR: (NavId | 'plus')[] = ['home', 'guests', 'plus', 'budget', 'more']

/** Gentle press squish for the gold + button (phone bar and desktop corner). */
export const FAB_SQUISH = { scaleX: 1.07, scaleY: 0.9 }
export const FAB_SPRING = { type: 'spring', bounce: 0.4, duration: 0.35 } as const

/** Maroon + that turns into × while the quick expense panel is open. */
export function PlusIcon({ open, size }: { open: boolean; size: number }) {
  return (
    <motion.svg width={size} height={size} viewBox="0 0 26 26" aria-hidden animate={{ rotate: open ? 135 : 0 }} transition={{ type: 'spring', bounce: 0.3, duration: 0.45 }}>
      <path d="M13 4v18M4 13h18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </motion.svg>
  )
}

export function BottomBar({ base, isDemo, quickOpen, onQuick, onTour, onStartPlan }: NavProps) {
  const active = useActive(base)
  const reduce = useReducedMotion()
  const jelly = useAnimationControls()
  const barRef = useRef<HTMLUListElement>(null)
  const [taps, setTaps] = useState<Partial<Record<NavId, number>>>({})
  const [moreOpen, setMoreOpen] = useState(false)
  const inMore = active === 'salami' || active === 'layout' || active === 'loans'
  const shown: NavId | null = moreOpen ? 'more' : active === 'home' || active === 'guests' || active === 'budget' ? active : inMore ? 'more' : null

  // Soft jelly squish under the thumb: the bar presses in where it was touched, then springs back
  const squish = (e: ReactPointerEvent) => {
    if (reduce || !barRef.current) return
    const r = barRef.current.getBoundingClientRect()
    const originX = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1)
    const bend = (originX - 0.5) * 2 // -1 left … 1 right
    jelly.set({ originX, originY: 1 })
    jelly.start({
      scaleY: [1, 0.9, 1.04, 0.99, 1],
      scaleX: [1, 1.025, 0.992, 1],
      skewX: [0, bend * -2.5, bend * 1, 0],
      transition: { duration: 0.55, ease: 'easeOut' },
    })
  }

  const tap = (id: NavId) => setTaps((t) => ({ ...t, [id]: (t[id] ?? 0) + 1 }))

  return (
    <>
      <nav
        aria-label="Sections"
        style={riseDelay(320)}
        className={`rise fixed inset-x-0 bottom-0 flex justify-center px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] lg:hidden ${quickOpen ? 'z-[56]' : 'z-30'}`}
      >
        <motion.ul ref={barRef} animate={jelly} onPointerDown={squish} className="glass-dark flex w-full max-w-md items-center rounded-full p-1.5">
          {BAR.map((id) =>
            id === 'plus' ? (
              <li key="plus" className="flex flex-1 justify-center">
                {/* Raised above the middle of the bar; gold so it stands out on any background */}
                <motion.button
                  type="button"
                  onClick={onQuick}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="Log an expense"
                  aria-expanded={quickOpen}
                  aria-haspopup="dialog"
                  whileTap={reduce ? undefined : FAB_SQUISH}
                  transition={FAB_SPRING}
                  className="fab-gold relative -top-6 -my-3 flex size-[3.75rem] shrink-0 items-center justify-center rounded-full"
                >
                  <PlusIcon open={quickOpen} size={26} />
                </motion.button>
              </li>
            ) : (
              <li key={id} className="flex-1">
                {id === 'more' ? (
                  <button
                    type="button"
                    onClick={() => {
                      tap('more')
                      setMoreOpen(true)
                    }}
                    data-tour="tab-more"
                    aria-haspopup="dialog"
                    aria-expanded={moreOpen}
                    className={`tap relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-full text-[0.72rem] font-semibold ${shown === 'more' ? 'text-ink' : 'text-ivory/85'}`}
                  >
                    {shown === 'more' && <motion.span layoutId="tab-pill" transition={spring} className="absolute inset-0 rounded-full bg-ivory/90 shadow-sm" />}
                    <Icon id="more" tapKey={taps.more} />
                    <span className="relative">More</span>
                  </button>
                ) : (
                  <Link
                    to={href(base, id)}
                    onClick={() => tap(id)}
                    data-tour={`tab-${id}`}
                    aria-current={active === id ? 'page' : undefined}
                    aria-label={TITLES[id]}
                    className={`tap relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[0.72rem] font-semibold ${shown === id ? 'text-ink' : 'text-ivory/85'}`}
                  >
                    {shown === id && <motion.span layoutId="tab-pill" transition={spring} className="absolute inset-0 rounded-full bg-ivory/90 shadow-sm" />}
                    <Icon id={id} tapKey={taps[id]} />
                    <span className="relative">{id === 'guests' ? 'Guests' : id === 'budget' ? 'Budget' : TITLES[id]}</span>
                  </Link>
                )}
              </li>
            ),
          )}
        </motion.ul>
      </nav>

      <MoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        base={base}
        active={active}
        isDemo={isDemo}
        onQuick={onQuick}
        onTour={onTour}
        onStartPlan={onStartPlan}
      />
    </>
  )
}

/** "More" on phones: a frosted sheet with big tappable rows. */
function MoreSheet({
  open,
  onClose,
  base,
  active,
  isDemo,
  onQuick,
  onTour,
  onStartPlan,
}: {
  open: boolean
  onClose: () => void
  base: string
  active: NavId | null
  isDemo: boolean
  onQuick: () => void
  onTour: () => void
  onStartPlan: () => void
}) {
  const navigate = useNavigate()
  const go = (fn: () => void) => () => {
    onClose()
    fn()
  }
  const rows: { id: NavId; title: string; sub: string; run?: () => void }[] = [
    { id: 'salami', title: TITLES.salami, sub: 'Log gifts at the gate in seconds' },
    { id: 'layout', title: TITLES.layout, sub: 'Roof or courtyard: chairs, stage, lights' },
    { id: 'loans', title: TITLES.loans, sub: 'Family loans and due dates' },
    { id: 'quick', title: TITLES.quick, sub: 'Log a spend in a few taps', run: onQuick },
    { id: 'tour', title: TITLES.tour, sub: 'A quick guided tour of the app', run: onTour },
    isDemo
      ? { id: 'plans', title: 'Start my plan', sub: 'Make your own shaadi plan', run: onStartPlan }
      : { id: 'plans', title: TITLES.plans, sub: 'Other plans on this device, or open a link', run: () => navigate('/welcome') },
  ]
  return (
    <Sheet open={open} onClose={onClose} label="More">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-1 md:px-6 md:pt-6">
        <h2 className="display px-2 text-3xl font-semibold text-maroon">More</h2>
        <ul className="mt-3 space-y-1.5">
          {rows.map((r, i) => {
            const on = active === r.id
            const body: ReactNode = (
              <>
                <span className={`flex size-12 shrink-0 items-center justify-center rounded-full ${on ? 'bg-maroon text-ivory' : 'bg-maroon/10 text-maroon'}`}>
                  <Icon id={r.id} size={24} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[1.08rem] font-semibold text-ink">{r.title}</span>
                  <span className="block truncate text-sm text-ink/60">{r.sub}</span>
                </span>
                <span aria-hidden className="text-xl text-ink/30">›</span>
              </>
            )
            const cls = `tap flex min-h-[4.25rem] w-full items-center gap-3 rounded-3xl px-3 text-left ${on ? 'bg-maroon/5 ring-1 ring-maroon/20' : 'bg-white/70 ring-1 ring-ink/5'}`
            return (
              <motion.li key={r.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.03 * i }}>
                {r.run ? (
                  <button type="button" onClick={go(r.run)} className={cls}>
                    {body}
                  </button>
                ) : (
                  <Link to={href(base, r.id)} onClick={onClose} aria-current={on ? 'page' : undefined} data-tour={`more-${r.id}`} className={cls}>
                    {body}
                  </Link>
                )}
              </motion.li>
            )
          })}
        </ul>
      </div>
    </Sheet>
  )
}
