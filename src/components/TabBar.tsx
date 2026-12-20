import { NavLink } from 'react-router'
import { motion } from 'motion/react'
import { spring } from '../lib/motion'

export const TABS = [
  { to: '', label: 'Home', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { to: 'budget', label: 'Budget', icon: 'M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2' },
  { to: 'guests', label: 'Guests', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3' },
  { to: 'salami', label: 'Salami', icon: 'M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v.01M18 15v.01' },
  { to: 'layout', label: 'Layout', icon: 'M3 3h18v18H3zM3 9h18M9 21V9' },
]

function Icon({ d }: { d: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden className="relative">
      <path d={d} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Floating pill tab bar (phones + tablets) and floating glass side rail (1024px+). */
export default function TabBar({ base }: { base: string }) {
  const link = (to: string) => (to ? `${base}/${to}` : base)

  return (
    <>
      {/* Bottom pill */}
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] lg:hidden"
      >
        <ul className="glass-dark flex w-full max-w-md rounded-full p-1.5">
          {TABS.map((t) => (
            <li key={t.label} className="flex-1">
              <NavLink
                to={link(t.to)}
                end
                data-tour={`tab-${t.label.toLowerCase()}`}
                className={({ isActive }) =>
                  `tap relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[0.72rem] font-semibold ${
                    isActive ? 'text-ink' : 'text-ivory/85'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span layoutId="tab-pill" transition={spring} className="absolute inset-0 rounded-full bg-ivory/90 shadow-sm" />
                    )}
                    <Icon d={t.icon} />
                    <span className="relative">{t.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Side rail */}
      <nav aria-label="Sections" className="fixed left-5 top-1/2 z-30 hidden -translate-y-1/2 lg:block">
        <ul className="glass-dark flex flex-col gap-1 rounded-full p-2">
          {TABS.map((t) => (
            <li key={t.label}>
              <NavLink
                to={link(t.to)}
                end
                data-tour={`tab-${t.label.toLowerCase()}`}
                className={({ isActive }) =>
                  `tap relative flex size-[4.5rem] flex-col items-center justify-center gap-1 rounded-full text-[0.72rem] font-semibold ${
                    isActive ? 'text-ink' : 'text-ivory/85 hover:text-ivory'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span layoutId="rail-pill" transition={spring} className="absolute inset-0 rounded-full bg-ivory/90 shadow-sm" />
                    )}
                    <Icon d={t.icon} />
                    <span className="relative">{t.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
