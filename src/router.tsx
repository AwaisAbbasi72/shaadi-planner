import { lazy, Suspense } from 'react'
import { createBrowserRouter } from 'react-router'
import Landing, { HomeRedirect } from './pages/Landing'
import Placeholder from './pages/Placeholder'
import Dashboard from './pages/Dashboard'
import Budget from './pages/Budget'
import Guests from './pages/Guests'
import InviteCard from './pages/InviteCard'
import Salami from './pages/Salami'
import WeddingShell from './pages/WeddingShell'

// The layout planner (Konva + sprites) is loaded only when it is opened
const Planner = lazy(() => import('./pages/Planner'))
const plannerFallback = (
  <div className="fixed inset-0 z-40 lg:left-[8.5rem]" style={{ background: 'linear-gradient(180deg,#4A587A 0%,#8C7FA0 45%,#D9A9A2 80%,#EBC0A6 100%)' }} aria-busy="true" aria-label="Opening the planner" />
)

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
      { path: 'budget', element: <Budget /> },
      { path: 'guests', element: <Guests /> },
      { path: 'salami', element: <Salami /> },
      { path: 'layout', element: <Suspense fallback={plannerFallback}><Planner /></Suspense> },
    ],
  },
  { path: '/i/:inviteToken', element: <InviteCard /> },
  { path: '*', element: <Placeholder title="Page not found" message="This page wandered off. Let’s get you back." /> },
])
