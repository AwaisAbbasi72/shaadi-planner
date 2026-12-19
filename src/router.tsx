import { createBrowserRouter } from 'react-router'
import Landing from './pages/Landing'
import Placeholder from './pages/Placeholder'

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/new', element: <Placeholder title="Set up your shaadi" /> },
  { path: '/w/:adminToken', element: <Placeholder title="Dashboard" /> },
  { path: '/i/:inviteToken', element: <Placeholder title="Your invitation" /> },
  { path: '*', element: <Placeholder title="Page not found" /> },
])
