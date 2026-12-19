import { createBrowserRouter } from 'react-router'
import Landing, { HomeRedirect } from './pages/Landing'
import Placeholder from './pages/Placeholder'
import Dashboard from './pages/Dashboard'
import Budget from './pages/Budget'
import Guests from './pages/Guests'
import InviteCard from './pages/InviteCard'
import Salami from './pages/Salami'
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
      { path: 'budget', element: <Budget /> },
      { path: 'guests', element: <Guests /> },
      { path: 'salami', element: <Salami /> },
      { path: 'layout', element: <ComingSoon title="Layout" blurb="A cosy planner for the roof, courtyard or farmhouse: drag in the stage, chairs and fairy lights." /> },
    ],
  },
  { path: '/i/:inviteToken', element: <InviteCard /> },
  { path: '*', element: <Placeholder title="Page not found" message="This page wandered off. Let’s get you back." /> },
])
