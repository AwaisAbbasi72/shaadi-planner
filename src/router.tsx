import { createBrowserRouter } from 'react-router'
import Landing, { HomeRedirect } from './pages/Landing'
import Placeholder from './pages/Placeholder'
import Dashboard from './pages/Dashboard'
import Guests from './pages/Guests'
import InviteCard from './pages/InviteCard'
import WeddingShell, { ComingSoon } from './pages/WeddingShell'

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
      { path: 'budget', element: <ComingSoon title="Budget" blurb="Items by category and event, gold in tola, a monthly savings plan and loans from family." /> },
      { path: 'guests', element: <Guests /> },
      { path: 'salami', element: <ComingSoon title="Salami" blurb="A fast keypad for whoever is at the gate, with a running total and a summary to share." /> },
      { path: 'layout', element: <ComingSoon title="Layout" blurb="A cosy planner for the roof, courtyard or farmhouse: drag in the stage, chairs and fairy lights." /> },
    ],
  },
  { path: '/i/:inviteToken', element: <InviteCard /> },
  { path: '*', element: <Placeholder title="Page not found" message="This page wandered off. Let’s get you back." /> },
])
