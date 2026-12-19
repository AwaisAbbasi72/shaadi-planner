import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useOutletContext, useParams } from 'react-router'
import TabBar from '../components/TabBar'
import { getWedding } from '../lib/api'
import { rememberWedding } from '../lib/saved'
import type { WeddingBundle } from '../lib/types'

export interface WeddingContext {
  token: string
  data: WeddingBundle
  refresh: () => Promise<void>
}

export function useWeddingData() {
  return useOutletContext<WeddingContext>()
}

type State = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } | { status: 'ok'; data: WeddingBundle }

export default function WeddingShell() {
  const { adminToken = '' } = useParams()
  const [state, setState] = useState<State>({ status: 'loading' })

  const load = useCallback(async () => {
    try {
      const data = await getWedding(adminToken)
      if (!data) return setState({ status: 'missing' })
      rememberWedding(adminToken, data.wedding.couple_names)
      setState({ status: 'ok', data })
    } catch (e) {
      setState((s) =>
        s.status === 'ok' ? s : { status: 'error', message: e instanceof Error ? e.message : 'Could not load.' },
      )
    }
  }, [adminToken])

  useEffect(() => {
    setState({ status: 'loading' })
    load()
    // Refresh when the planner comes back to the tab (e.g. after sending invites)
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  if (state.status === 'loading') return <Skeleton />
  if (state.status !== 'ok') {
    const demo = adminToken === 'demo'
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
        <h1 className="text-3xl font-bold tracking-[-0.02em] text-maroon">
          {demo ? 'Demo wedding coming soon' : state.status === 'missing' ? 'We couldn’t find this plan' : 'Couldn’t connect'}
        </h1>
        <p className="text-ink/70">
          {demo
            ? 'The “Ayesha & Hamza” demo is added in a later build step. Create your own plan to try it now.'
            : state.status === 'missing'
              ? 'Check the link is complete. Each plan has its own private link.'
              : state.status === 'error' && state.message}
        </p>
        <div className="flex flex-col gap-3 pt-2">
          {state.status === 'error' && (
            <button onClick={() => { setState({ status: 'loading' }); load() }} className="tap min-h-12 rounded-2xl bg-maroon font-semibold text-ivory">
              Try again
            </button>
          )}
          <Link to="/new" className="tap flex min-h-12 items-center justify-center rounded-2xl bg-maroon font-semibold text-ivory">
            Plan your shaadi
          </Link>
          <Link to="/" className="tap flex min-h-12 items-center justify-center font-semibold text-maroon">
            Back home
          </Link>
        </div>
      </main>
    )
  }

  const ctx: WeddingContext = { token: adminToken, data: state.data, refresh: load }
  return (
    <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))]">
      <Outlet context={ctx} />
      <TabBar base={`/w/${adminToken}`} />
    </div>
  )
}

function Skeleton() {
  return (
    <main className="mx-auto max-w-md space-y-4 px-4 pt-20" aria-busy="true" aria-label="Loading">
      {[208, 128, 112].map((h) => (
        <div key={h} className="animate-pulse rounded-3xl bg-ink/5" style={{ height: h }} />
      ))}
    </main>
  )
}

/** Shown for tabs that later build steps will fill in. */
export function ComingSoon({ title }: { title: string }) {
  const { data } = useWeddingData()
  return (
    <>
      <header className="material sticky top-0 z-10 px-5 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <p className="mx-auto max-w-md text-sm font-semibold text-ink/50">{data.wedding.couple_names}</p>
        <h1 className="mx-auto max-w-md text-3xl font-bold tracking-[-0.02em] text-maroon">{title}</h1>
      </header>
      <main className="mx-auto max-w-md px-4 pt-4">
        <div className="card p-6 text-ink/65">Coming in the next build step.</div>
      </main>
    </>
  )
}
