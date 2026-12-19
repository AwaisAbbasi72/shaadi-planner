import { NavLink } from 'react-router'

const TABS = [
  { to: '', label: 'Home', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { to: 'budget', label: 'Budget', icon: 'M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2' },
  { to: 'guests', label: 'Guests', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3' },
  { to: 'salami', label: 'Salami', icon: 'M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v.01M18 15v.01' },
  { to: 'layout', label: 'Layout', icon: 'M3 3h18v18H3zM3 9h18M9 21V9' },
]

export default function TabBar({ base }: { base: string }) {
  return (
    <nav
      aria-label="Sections"
      className="material fixed inset-x-0 bottom-0 z-20 border-t border-white/50 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_rgb(42_26_31/0.06)]"
    >
      <ul className="mx-auto flex max-w-md">
        {TABS.map((t) => (
          <li key={t.label} className="flex-1">
            <NavLink
              to={t.to ? `${base}/${t.to}` : base}
              end
              className={({ isActive }) =>
                `tap flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold tracking-wide ${
                  isActive ? 'text-maroon' : 'text-ink/45'
                }`
              }
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d={t.icon} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {t.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
