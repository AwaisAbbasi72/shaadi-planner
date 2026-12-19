import { Link } from 'react-router'
import { listSaved } from '../lib/saved'

export default function Landing() {
  const saved = listSaved()
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 py-12">
      <div className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-gold">Shaadi Planner</p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight text-maroon">
          Plan the whole shaadi from one phone.
        </h1>
        <p className="text-lg leading-relaxed text-ink/70">
          Countdowns, budget and gold, WhatsApp invites with RSVPs, salami at the gate, and a seating layout.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        {saved.map((w) => (
          <Link
            key={w.token}
            to={`/w/${w.token}`}
            className="tap card flex min-h-14 items-center justify-between gap-3 px-5 font-semibold"
          >
            <span className="min-w-0 truncate">
              <span className="block text-xs font-semibold uppercase tracking-widest text-gold">Continue planning</span>
              <span className="block truncate text-lg text-maroon">{w.names}</span>
            </span>
            <span aria-hidden className="text-ink/40">›</span>
          </Link>
        ))}
        <Link
          to="/new"
          className="tap flex min-h-12 items-center justify-center rounded-2xl bg-maroon px-6 text-lg font-semibold text-ivory shadow-lg shadow-maroon/20"
        >
          Plan your shaadi
        </Link>
        <Link
          to="/w/demo"
          className="tap flex min-h-12 items-center justify-center rounded-2xl border border-gold/60 bg-white/60 px-6 text-lg font-semibold text-maroon"
        >
          See demo wedding
        </Link>
      </div>
    </main>
  )
}
