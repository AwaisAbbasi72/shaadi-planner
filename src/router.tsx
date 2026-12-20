import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter } from 'react-router'
import Landing, { HomeRedirect } from './pages/Landing'
import Placeholder from './pages/Placeholder'
import Dashboard from './pages/Dashboard'
import WeddingShell from './pages/WeddingShell'
import { OpeningHold } from './lib/opening'

// Each tab is its own chunk, so the first screen loads less JavaScript.
const loadBudget = () => import('./pages/Budget')
const loadGuests = () => import('./pages/Guests')
const loadSalami = () => import('./pages/Salami')
const Budget = lazy(loadBudget)
const Guests = lazy(loadGuests)
const Salami = lazy(loadSalami)
const InviteCard = lazy(() => import('./pages/InviteCard'))
// The layout planner (Konva + sprites) is loaded only when it is opened
const Planner = lazy(() => import('./pages/Planner'))

// Once the first screen is up, fetch the other tabs quietly so switching tabs stays instant.
if (typeof window !== 'undefined' && !location.pathname.startsWith('/i/')) {
  const warm = () => [loadBudget, loadGuests, loadSalami].forEach((l) => l().catch(() => {}))
  window.addEventListener('load', () => ('requestIdleCallback' in window ? requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 2000)), { once: true })
}

// Each fallback holds the opening animation (on a fresh page load) until its screen has arrived
const tabFallback = (
  <div className="space-y-4 pt-2" aria-busy="true" aria-label="Loading">
    <OpeningHold />
    {[96, 208, 128].map((h) => (
      <div key={h} className="glass animate-pulse rounded-[2rem]" style={{ height: h }} />
    ))}
  </div>
)
const plannerFallback = (
  <div className="fixed inset-0 z-40 lg:left-[var(--rail-w)]" style={{ background: 'linear-gradient(180deg,#4A587A 0%,#8C7FA0 45%,#D9A9A2 80%,#EBC0A6 100%)' }} aria-busy="true" aria-label="Opening the planner">
    <OpeningHold />
  </div>
)
const cardFallback = <div className="min-h-dvh bg-dusk" aria-busy="true" aria-label="Opening your invitation" />

const tab = (el: ReactNode, fallback = tabFallback) => <Suspense fallback={fallback}>{el}</Suspense>

export const router = createBrowserRouter([
  // Explore first: a saved wedding on this device, otherwise the demo wedding
  { path: '/', element: <HomeRedirect /> },
  { path: '/welcome', element: <Landing /> },
  { path: '/new', element: <Landing startOpen /> },
  {
    path: '/w/:adminToken',
    element: <WeddingShell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'budget', element: tab(<Budget />) },
      { path: 'guests', element: tab(<Guests />) },
      { path: 'salami', element: tab(<Salami />) },
      { path: 'layout', element: tab(<Planner />, plannerFallback) },
    ],
  },
  { path: '/i/:inviteToken', element: tab(<InviteCard />, cardFallback) },
  { path: '*', element: <Placeholder title="Page not found" message="This page wandered off. Let’s get you back." /> },
])
