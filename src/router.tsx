import { createBrowserRouter } from 'react-router'
import Landing from './pages/Landing'
import Placeholder from './pages/Placeholder'
import Setup from './pages/Setup'
import Dashboard from './pages/Dashboard'
import WeddingShell, { ComingSoon } from './pages/WeddingShell'

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/new', element: <Setup /> },
  {
    path: '/w/:adminToken',
    element: <WeddingShell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'budget', element: <ComingSoon title="Budget" /> },
      { path: 'guests', element: <ComingSoon title="Guests & invites" /> },
      { path: 'salami', element: <ComingSoon title="Salami" /> },
      { path: 'layout', element: <ComingSoon title="Layout" /> },
    ],
  },
  { path: '/i/:inviteToken', element: <Placeholder title="Your invitation" /> },
  { path: '*', element: <Placeholder title="Page not found" /> },
])
