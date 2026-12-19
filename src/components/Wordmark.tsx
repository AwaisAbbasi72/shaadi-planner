import { Link } from 'react-router'

/** Shaadi Planner logo: two gold rings + serif name. Links to the welcome page. */
export default function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <Link to="/welcome" className="tap inline-flex min-h-11 items-center gap-2 text-ivory" aria-label="Shaadi Planner, welcome page">
      <svg width="30" height="22" viewBox="0 0 30 22" fill="none" aria-hidden>
        <circle cx="11" cy="12" r="8" stroke="#C9A24B" strokeWidth="2.4" />
        <circle cx="19" cy="12" r="8" stroke="#E8C979" strokeWidth="2.4" />
        <path d="M19 1.5l1.4 1.8L19 5l-1.4-1.7z" fill="#E8C979" />
      </svg>
      {!compact && (
        <span className="display text-[1.35rem] font-semibold leading-none [text-shadow:0_1px_8px_rgb(46_58_70/0.6)]">Shaadi Planner</span>
      )}
    </Link>
  )
}
