import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { differenceInCalendarDays } from 'date-fns'
import BudgetRing from '../components/BudgetRing'
import { BigCountdown, CompactCountdown } from '../components/Countdown'
import { countdown } from '../lib/countdown'
import { eventDate, num, pkr, VENUE_LABELS } from '../lib/format'
import { spring } from '../lib/motion'
import { bannerDismissed, dismissBanner } from '../lib/saved'
import { useNow } from '../lib/useNow'
import { useWeddingData } from './WeddingShell'

export default function Dashboard() {
  const { token, data } = useWeddingData()
  const now = useNow()
  const { wedding, events, budget_items, invite_stats, loans, salami_total } = data

  const sorted = [...events].sort(
    (a, b) => (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity),
  )
  const next = sorted.find((e) => {
    const k = countdown(e.starts_at, now).kind
    return k === 'upcoming' || k === 'now'
  })
  const rest = sorted.filter((e) => e !== next)

  const planned = budget_items.reduce((s, b) => s + Number(b.planned || 0), 0)
  const spent = budget_items.reduce((s, b) => s + Number(b.spent || 0), 0)

  const dueSoon = loans
    .filter((l) => l.due_on && Number(l.amount) > Number(l.repaid))
    .sort((a, b) => Date.parse(a.due_on!) - Date.parse(b.due_on!))
    .slice(0, 3)

  return (
    <>
      <header className="material sticky top-0 z-10 px-5 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <div className="mx-auto flex max-w-md items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink/50">
              {wedding.side === 'bride' ? "Bride's side" : "Groom's side"}
              {wedding.city ? ` · ${wedding.city}` : ''}
            </p>
            <h1 className="truncate text-3xl font-bold tracking-[-0.02em] text-maroon">{wedding.couple_names}</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 px-4 pt-3">
        <SaveBanner token={token} names={wedding.couple_names} />

        {/* Next event hero */}
        {next ? (
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={spring}
            className="overflow-hidden rounded-[1.75rem] bg-maroon p-5 text-ivory shadow-xl shadow-maroon/25"
          >
            <p className="text-sm font-semibold uppercase tracking-widest text-gold">Next up</p>
            <h2 className="mt-1 text-[2rem] font-bold leading-tight tracking-[-0.02em]">{next.name}</h2>
            {next.starts_at && <p className="mt-0.5 text-ivory/75">{eventDate(next.starts_at)}</p>}
            <p className="text-sm text-ivory/60">
              {VENUE_LABELS[next.venue_type]}
              {next.venue ? ` · ${next.venue}` : ''}
            </p>
            <div className="mt-5">
              {(() => {
                const c = countdown(next.starts_at, now)
                return c.kind === 'upcoming' ? (
                  <BigCountdown left={c.left} />
                ) : (
                  <p className="rounded-2xl bg-ivory/10 py-4 text-center text-xl font-bold text-gold">Happening now ✨</p>
                )
              })()}
            </div>
          </motion.section>
        ) : (
          <section className="card p-5">
            <h2 className="text-xl font-bold text-maroon">All events are done</h2>
            <p className="text-ink/60">Shaadi mubarak!</p>
          </section>
        )}

        {/* Other events */}
        {rest.length > 0 && (
          <section className="card divide-y divide-ink/5 px-5" aria-label="All events">
            {rest.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold">{e.name}</p>
                  <p className="truncate text-sm text-ink/55">{e.starts_at ? eventDate(e.starts_at) : 'No date'}</p>
                </div>
                <div className="shrink-0 text-right">
                  <CompactCountdown state={countdown(e.starts_at, now)} />
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Budget */}
        <Link to="budget" className="tap card flex items-center gap-4 p-5">
          <BudgetRing budget={Number(wedding.total_budget)} planned={planned} spent={spent} />
          <div className="min-w-0 space-y-1.5">
            <p className="text-sm font-semibold uppercase tracking-widest text-ink/45">Budget</p>
            <p className="tabular text-2xl font-bold tracking-tight">{pkr(wedding.total_budget)}</p>
            <Legend color="bg-gold" label="Planned" value={pkr(planned)} />
            <Legend color="bg-maroon" label="Spent" value={pkr(spent)} />
          </div>
        </Link>

        {/* Invites */}
        <Link to="guests" className="tap card block p-5">
          <p className="text-sm font-semibold uppercase tracking-widest text-ink/45">Invites</p>
          <div className="mt-3 grid grid-cols-4 gap-2 text-center">
            <Stat value={invite_stats.invited} label="Invited" />
            <Stat value={invite_stats.opened} label="Opened" />
            <Stat value={invite_stats.unopened} label="Unopened" />
            <Stat value={invite_stats.coming} label="Coming" accent />
          </div>
        </Link>

        <div className="grid grid-cols-2 gap-4">
          {/* Salami */}
          <Link to="salami" className="tap card block p-5">
            <p className="text-sm font-semibold uppercase tracking-widest text-ink/45">Salami</p>
            <p className="tabular mt-2 text-xl font-bold tracking-tight text-maroon">{pkr(salami_total)}</p>
            <p className="text-sm text-ink/55">{num(data.salami.length)} entries</p>
          </Link>
          {/* Savings */}
          <Link to="budget" className="tap card block p-5">
            <p className="text-sm font-semibold uppercase tracking-widest text-ink/45">Saved</p>
            <p className="tabular mt-2 text-xl font-bold tracking-tight">{pkr(wedding.saved_so_far)}</p>
            <p className="text-sm text-ink/55">
              {Number(wedding.total_budget) > 0
                ? `${Math.round((Number(wedding.saved_so_far) / Number(wedding.total_budget)) * 100)}% of budget`
                : '—'}
            </p>
          </Link>
        </div>

        {/* Loans due soon */}
        <section className="card p-5">
          <p className="text-sm font-semibold uppercase tracking-widest text-ink/45">Loans due soon</p>
          {dueSoon.length === 0 ? (
            <p className="mt-2 text-ink/55">No loans due. Shukar!</p>
          ) : (
            <ul className="mt-2 divide-y divide-ink/5">
              {dueSoon.map((l) => {
                const days = differenceInCalendarDays(new Date(l.due_on!), now)
                return (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{l.lender_name}</p>
                      <p className="tabular text-sm text-ink/55">{pkr(Number(l.amount) - Number(l.repaid))} left</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${
                        days < 0 ? 'bg-maroon text-ivory' : days <= 14 ? 'bg-gold/25 text-ink' : 'bg-ink/5 text-ink/70'
                      }`}
                    >
                      {days < 0 ? `${-days} days late` : days === 0 ? 'Due today' : `Due in ${days} days`}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        <div className="h-2" />
      </main>
    </>
  )
}

function Legend({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className={`size-2.5 shrink-0 rounded-full ${color}`} />
      <span className="text-ink/60">{label}</span>
      <span className="tabular ml-auto truncate font-semibold">{value}</span>
    </p>
  )
}

function Stat({ value, label, accent }: { value: number; label: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl py-3 ${accent ? 'bg-maroon text-ivory' : 'bg-ink/[0.04]'}`}>
      <p className="tabular text-2xl font-bold tracking-tight">{num(value)}</p>
      <p className={`text-[0.7rem] font-semibold uppercase tracking-wide ${accent ? 'text-gold' : 'text-ink/50'}`}>{label}</p>
    </div>
  )
}

function SaveBanner({ token, names }: { token: string; names: string }) {
  const [params] = useSearchParams()
  const [open, setOpen] = useState(() => params.get('new') === '1' || !bannerDismissed(token))
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/w/${token}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link:', link)
    }
  }

  const close = () => {
    dismissBanner(token)
    setOpen(false)
  }

  const wa = `https://wa.me/?text=${encodeURIComponent(`My private shaadi plan for ${names} (don't share): ${link}`)}`

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.section
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={spring}
          className="rounded-[1.5rem] border border-gold/50 bg-gold/15 p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-ink">Save this link</h2>
              <p className="text-sm text-ink/70">
                It's the only way back to your plan. Anyone with it can edit, so keep it in the family.
              </p>
            </div>
            <button onClick={close} aria-label="Dismiss" className="tap -m-2 flex size-11 shrink-0 items-center justify-center text-ink/50">
              <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
                <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <p className="mt-3 truncate rounded-xl bg-white/70 px-3 py-2 font-mono text-xs text-ink/70">{link}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={copy} className="tap min-h-11 rounded-xl bg-ink font-semibold text-ivory">
              {copied ? 'Copied ✓' : 'Copy link'}
            </button>
            <a href={wa} target="_blank" rel="noreferrer" className="tap flex min-h-11 items-center justify-center rounded-xl bg-[#128C7E] font-semibold text-white">
              WhatsApp to me
            </a>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
