import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { MotionConfig } from 'motion/react'
import { router } from './router'
import Opening from './components/Opening'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* reducedMotion="user": springs become simple fades when the OS asks for less motion */}
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
      {/* Opening animation on every full page load (not on in-app tab changes) */}
      <Opening />
    </MotionConfig>
  </StrictMode>,
)
