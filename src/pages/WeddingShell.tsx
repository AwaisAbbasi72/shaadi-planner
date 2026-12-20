import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation, useNavigate, useOutletContext, useParams } from 'react-router'
import Backdrop from '../components/Backdrop'
import SetupSheet from '../components/SetupSheet'
import Tour, { tourDone } from '../components/Tour'
import QuickExpense from '../components/QuickExpense'
import ShaadiCompanion from '../components/ShaadiCompanion'
import { GuideProvider } from '../components/Guide'
import { BottomBar, SideBar, TITLES, type NavId } from '../components/Nav'
import Wordmark from '../components/Wordmark'
import { getWedding } from '../lib/api'
import { riseDelay, useHoldOpening, useOpeningPhase } from '../lib/opening'
import { useMediaQuery } from '../lib/useMediaQuery'
import { DEMO_TOKEN, getDemo, setDemo } from '../lib/demo'
import { rememberWedding } from '../lib/saved'
import type { WeddingBundle } from '../lib/types'

export interface WeddingContext {
  token: string
  data: WeddingBundle
  /** Reload from the database (no-op in the demo). */
  refresh: () => Promise<void>
  /** True for the in-code demo wedding: edits stay in memory. */
  isDemo: boolean
  /** Change the data in memory (used by demo edits and optimistic updates). */
  setData: (fn: (d: WeddingBundle) => WeddingBundle) => void
  openSetup: () => void
  /** Open the quick expense panel. */
  openQuick: () => void
}

// Also provided as a plain context, so pieces outside the tab outlet (the quick "+" button) can use it
const WeddingCtx = createContext<WeddingContext | null>(null)

export function useWeddingData() {
  const outlet = useOutletContext<WeddingContext | undefined>()
  const own = useContext(WeddingCtx)
  return (outlet ?? own)!
}

type State = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } | { status: 'ok'; data: WeddingBundle }

export default function WeddingShell() {
  const { adminToken = '' } = useParams()
  const isDemo = adminToken === DEMO_TOKEN
  const [state, setState] = useState<State>(() => (isDemo ? { status: 'ok', data: getDemo() } : { status: 'loading' }))
  const [setupOpen, setSetupOpen] = useState(false)
  // On a fresh page load the opening animation stays up until the plan has loaded
  useHoldOpening(state.status === 'loading')
  const opened = useOpeningPhase() === 'done'

  const load = useCallback(async () => {
    if (isDemo) return
    try {
      const data = await getWedding(adminToken)
      if (!data) return setState({ status: 'missing' })
      rememberWedding(adminToken, data.wedding.couple_names)
      setState({ status: 'ok', data })
    } catch (e) {
      setState((s) => (s.status === 'ok' ? s : { status: 'error', message: e instanceof Error ? e.message : 'Could not load.' }))
    }
  }, [adminToken, isDemo])

  useEffect(() => {
    if (isDemo) {
      setState({ status: 'ok', data: getDemo() })
      return
    }
    setState({ status: 'loading' })
    load()
    // Refresh when the planner comes back to the tab (e.g. after sending invites)
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load, isDemo])

  const openSetup = useCallback(() => setSetupOpen(true), [])
  const [quickOpen, setQuickOpen] = useState(false)
  const openQuick = useCallback(() => setQuickOpen(true), [])
  const toggleQuick = useCallback(() => setQuickOpen((o) => !o), [])

  // Guided walkthrough: starts by itself the first time on this device (demo or a new plan), on the home tab
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const base = `/w/${adminToken}`
  const onHome = pathname.replace(/\/$/, '') === base
  const ready = state.status === 'ok'
  const [tourOpen, setTourOpen] = useState(false)
  // Moving to another screen closes the quick expense panel
  useEffect(() => setQuickOpen(false), [pathname])
  // Clear page titles in the browser tab
  useEffect(() => {
    const p = pathname.replace(/\/$/, '')
    const id: NavId = p.endsWith('/guests') ? 'guests' : p.endsWith('/salami') ? 'salami' : p.endsWith('/layout') ? 'layout' : p.endsWith('/budget') ? (search.includes('view=loans') ? 'loans' : 'budget') : 'home'
    document.title = `${TITLES[id]} · Shaadi Planner`
  }, [pathname, search])
  const closeTour = useCallback(() => setTourOpen(false), [])
  useEffect(() => {
    if (!ready || !opened || !onHome || setupOpen || tourDone()) return
    // A brand-new plan gets a moment to celebrate first
    const id = window.setTimeout(() => setTourOpen(true), search.includes('new=1') ? 2200 : 1100)
    return () => clearTimeout(id)
  }, [ready, opened, onHome, setupOpen, search])
  // "Show me around": from another tab, go home first and start once the dashboard is on screen
  const [tourAsked, setTourAsked] = useState(false)
  const showTour = useCallback(() => {
    if (!onHome) navigate(base)
    setTourAsked(true)
  }, [onHome, navigate, base])
  useEffect(() => {
    if (!tourAsked || !onHome) return
    const id = window.setTimeout(() => {
      setTourAsked(false)
      setTourOpen(true)
    }, 450)
    return () => clearTimeout(id)
  }, [tourAsked, onHome])

  const setData = useCallback((fn: (d: WeddingBundle) => WeddingBundle) => {
    setState((s) => {
      if (s.status !== 'ok') return s
      const data = fn(s.data)
      if (isDemo) setDemo(data)
      return { status: 'ok', data }
    })
  }, [isDemo])

  if (state.status === 'loading') return <Frame><Skeleton /></Frame>
  if (state.status !== 'ok') {
    return (
      <Frame>
        <main className="mx-auto flex min-h-[80dvh] max-w-lg flex-col justify-center px-4">
          <div className="surface rounded-[2rem] p-6">
            <ShaadiCompanion
              state="reassuring"
              size={88}
              eager
              bubble="right"
              say={state.status === 'missing' ? 'Hmm, this link looks incomplete.' : 'The internet is being shy. Let’s try again.'}
            />
            <h1 className="display mt-5 text-3xl font-semibold text-maroon">
              {state.status === 'missing' ? 'We couldn’t find this plan' : 'Couldn’t connect'}
            </h1>
            <p className="mt-2 text-ink/75">
              {state.status === 'missing' ? 'Check the link is complete. Each plan has its own private link.' : 'Your plan is safe. Check your connection and tap Try again.'}
            </p>
            <div className="mt-6 flex flex-col gap-3">
              {state.status === 'error' && (
                <button onClick={() => { setState({ status: 'loading' }); load() }} className="tap btn-primary">
                  Try again
                </button>
              )}
              <Link to={`/w/${DEMO_TOKEN}`} className="tap btn-glass">
                See the demo wedding
              </Link>
              <Link to="/welcome" className="tap inline-flex min-h-11 items-center justify-center font-semibold text-maroon">
                Back to welcome
              </Link>
            </div>
          </div>
        </main>
      </Frame>
    )
  }

  const ctx: WeddingContext = { token: adminToken, data: state.data, refresh: load, isDemo, setData, openSetup, openQuick }
  const nav = { base, isDemo, quickOpen, onQuick: toggleQuick, onTour: showTour, onStartPlan: openSetup }
  return (
    <WeddingCtx.Provider value={ctx}>
    <GuideProvider side={state.data.wedding.side}>
    <Frame
      header={
        <ShellHeader isDemo={isDemo} onStart={openSetup} onTour={showTour} />
      }
      tabs={
        <>
          <SideBar {...nav} couple={state.data.wedding.couple_names} events={state.data.events} />
          <BottomBar {...nav} />
        </>
      }
    >
      <Outlet context={ctx} />
      <SetupSheet open={setupOpen} onClose={() => setSetupOpen(false)} />
      <Tour open={tourOpen} isDemo={isDemo} onClose={closeTour} onStartPlan={openSetup} />
      {/* On the layout planner the floating desktop + would sit on its item dock */}
      <QuickExpense open={quickOpen} onOpenChange={setQuickOpen} fab={!pathname.startsWith(`${base}/layout`)} />
    </Frame>
    </GuideProvider>
    </WeddingCtx.Provider>
  )
}

function ShellHeader({ isDemo, onStart, onTour }: { isDemo: boolean; onStart: () => void; onTour: () => void }) {
  // Only the logo that is actually on screen receives the opening's logo glide
  const sm = useMediaQuery('(min-width: 640px)')
  const lg = useMediaQuery('(min-width: 1024px)')
  return (
    <div className="flex min-h-11 items-center gap-2">
      {/* From 1024px the side bar carries the logo and "Show me around" */}
      <span className="sm:hidden"><Wordmark compact glide={!sm} /></span>
      <span className="hidden sm:inline-flex lg:hidden"><Wordmark glide={sm && !lg} /></span>
      {isDemo && (
        <span className="rise glass inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink">
          <span className="size-2 rounded-full bg-gold" aria-hidden />
          Demo<span className="hidden min-[400px]:inline"> wedding</span>
        </span>
      )}
      <button
        type="button"
        onClick={onTour}
        aria-label="Show me around"
        style={riseDelay(40)}
        className="rise tap glass ml-auto inline-flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-full font-semibold text-ink md:w-auto md:px-4 lg:hidden"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="text-maroon">
          <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" />
          <path d="m15.5 8.5-2 5-5 2 2-5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
        <span className="hidden md:inline">Show me around</span>
      </button>
      {isDemo && (
        <button type="button" onClick={onStart} data-tour="start" style={riseDelay(60)} className="rise tap btn-primary min-h-11 shrink-0 px-4 text-[0.95rem] lg:ml-auto">
          Start my plan
        </button>
      )}
    </div>
  )
}

/** Art backdrop + sticky header + content column that clears the tab bar / side rail. */
function Frame({ header, tabs, children }: { header?: ReactNode; tabs?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh pb-[calc(7.5rem+env(safe-area-inset-bottom))] transition-[padding] duration-300 lg:pb-28 lg:pl-[var(--rail-w)]">
      <Backdrop />
      <header
        className="sticky top-0 z-20 px-4 pb-4 pt-[max(env(safe-area-inset-top),0.75rem)] md:px-8"
        style={{ background: 'linear-gradient(180deg, rgb(46 40 52 / 0.55) 0%, rgb(46 40 52 / 0.25) 60%, transparent 100%)' }}
      >
        <div className="mx-auto max-w-[1200px]">{header ?? <Wordmark />}</div>
      </header>
      {/* rise-page: after the opening, the page's cards rise in one after another */}
      <div className="rise-page mx-auto max-w-[1200px] px-4 md:px-8">{children}</div>
      {tabs}
    </div>
  )
}

function Skeleton() {
  return (
    <main className="space-y-4 pt-2" aria-busy="true" aria-label="Loading">
      {[208, 128, 112].map((h) => (
        <div key={h} className="glass animate-pulse rounded-[2rem]" style={{ height: h }} />
      ))}
    </main>
  )
}

/** Shown for tabs that later build steps will fill in. */
export function ComingSoon({ title, blurb }: { title: string; blurb: string }) {
  const { data } = useWeddingData()
  return (
    <main className="mx-auto max-w-3xl space-y-5 pt-2">
      <div>
        <p className="eyebrow text-gold [text-shadow:0_1px_6px_rgb(46_58_70/0.6)]">{data.wedding.couple_names}</p>
        <h1 className="display text-[clamp(2.25rem,7vw,3.5rem)] font-semibold text-ivory [text-shadow:0_2px_16px_rgb(46_58_70/0.55)]">{title}</h1>
      </div>
      <section className="surface flex flex-col items-center gap-4 rounded-[2rem] p-8 text-center">
        <ShaadiCompanion state="reassuring" size={120} say="This room is still being decorated. Back very soon!" bubble="bottom" />
        <p className="max-w-md text-ink/75">{blurb}</p>
      </section>
    </main>
  )
}
