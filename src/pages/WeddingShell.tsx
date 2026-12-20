import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation, useOutletContext, useParams } from 'react-router'
import Backdrop from '../components/Backdrop'
import SetupSheet from '../components/SetupSheet'
import Sheet from '../components/Sheet'
import ShaadiCompanion from '../components/ShaadiCompanion'
import { GuideProvider } from '../components/Guide'
import TabBar from '../components/TabBar'
import Wordmark from '../components/Wordmark'
import { getWedding } from '../lib/api'
import { DEMO_TOKEN, getDemo, setDemo } from '../lib/demo'
import { markNudgeShown, nudgeShown, rememberWedding } from '../lib/saved'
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
}

export function useWeddingData() {
  return useOutletContext<WeddingContext>()
}

type State = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } | { status: 'ok'; data: WeddingBundle }

const NUDGE_AFTER_MS = 25_000
const NUDGE_AFTER_TABS = 2

export default function WeddingShell() {
  const { adminToken = '' } = useParams()
  const isDemo = adminToken === DEMO_TOKEN
  const [state, setState] = useState<State>(() => (isDemo ? { status: 'ok', data: getDemo() } : { status: 'loading' }))
  const [setupOpen, setSetupOpen] = useState(false)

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

  const openSetup = useCallback(() => {
    markNudgeShown() // they found it themselves; no need to nudge
    setSetupOpen(true)
  }, [])

  const setData = useCallback((fn: (d: WeddingBundle) => WeddingBundle) => {
    setState((s) => {
      if (s.status !== 'ok') return s
      const data = fn(s.data)
      if (isDemo) setDemo(data)
      return { status: 'ok', data }
    })
  }, [isDemo])

  const nudge = useDemoNudge(isDemo && !setupOpen)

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

  const ctx: WeddingContext = { token: adminToken, data: state.data, refresh: load, isDemo, setData, openSetup }
  return (
    <GuideProvider side={state.data.wedding.side}>
    <Frame
      header={
        <ShellHeader isDemo={isDemo} onStart={openSetup} />
      }
      tabs={<TabBar base={`/w/${adminToken}`} />}
    >
      <Outlet context={ctx} />
      <SetupSheet open={setupOpen} onClose={() => setSetupOpen(false)} />
      <Sheet open={nudge.open} onClose={nudge.close} label="Ready to plan your own shaadi?">
        <div className="flex flex-col items-center px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-4 text-center md:pt-8">
          <ShaadiCompanion state="idle" size={120} />
          <h2 className="display mt-4 text-[clamp(1.9rem,6vw,2.5rem)] font-semibold text-maroon">Ready to plan your own shaadi?</h2>
          <p className="mt-2 max-w-sm text-ink/75">A few quick questions and you’ll have your own countdowns, budget and invites. No login needed.</p>
          <div className="mt-6 flex w-full max-w-sm flex-col gap-3">
            <button type="button" onClick={() => { nudge.close(); openSetup() }} className="tap btn-primary min-h-14 text-lg">
              Start my plan
            </button>
            <button type="button" onClick={nudge.close} className="tap inline-flex min-h-12 items-center justify-center rounded-full font-semibold text-maroon">
              Keep exploring
            </button>
          </div>
        </div>
      </Sheet>
    </Frame>
    </GuideProvider>
  )
}

/** Shows the "Ready to plan?" sheet once per session: after ~25s or 2 tab visits, whichever is first. */
function useDemoNudge(active: boolean) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const tabs = useRef(0)
  const first = useRef(true)

  const show = useCallback(() => {
    if (nudgeShown()) return
    markNudgeShown()
    setOpen(true)
  }, [])

  useEffect(() => {
    if (!active || nudgeShown()) return
    const id = window.setTimeout(show, NUDGE_AFTER_MS)
    return () => clearTimeout(id)
  }, [active, show])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    tabs.current += 1
    if (active && tabs.current >= NUDGE_AFTER_TABS) show()
  }, [location.pathname, active, show])

  return { open, close: useCallback(() => setOpen(false), []) }
}

function ShellHeader({ isDemo, onStart }: { isDemo: boolean; onStart: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="sm:hidden"><Wordmark compact /></span>
      <span className="hidden sm:inline-flex"><Wordmark /></span>
      {isDemo && (
        <span className="glass inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink">
          <span className="size-2 rounded-full bg-gold" aria-hidden />
          Demo wedding
        </span>
      )}
      {isDemo && (
        <button type="button" onClick={onStart} className="tap btn-primary ml-auto min-h-11 px-4 text-[0.95rem]">
          Start my plan
        </button>
      )}
    </div>
  )
}

/** Art backdrop + sticky header + content column that clears the tab bar / side rail. */
function Frame({ header, tabs, children }: { header?: ReactNode; tabs?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-10 lg:pl-[8.5rem]">
      <Backdrop />
      <header
        className="sticky top-0 z-20 px-4 pb-4 pt-[max(env(safe-area-inset-top),0.75rem)] md:px-8"
        style={{ background: 'linear-gradient(180deg, rgb(46 40 52 / 0.55) 0%, rgb(46 40 52 / 0.25) 60%, transparent 100%)' }}
      >
        <div className="mx-auto max-w-[1200px]">{header ?? <Wordmark />}</div>
      </header>
      <div className="mx-auto max-w-[1200px] px-4 md:px-8">{children}</div>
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
