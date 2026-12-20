import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { differenceInCalendarDays, format } from 'date-fns'
import BudgetRing from '../components/BudgetRing'
import { BigCountdown, CompactCountdown } from '../components/Countdown'
import ShaadiCompanion, { type CompanionState } from '../components/ShaadiCompanion'
import { isLateNight } from '../components/Guide'
import { TABS } from '../components/TabBar'
import { countdown } from '../lib/countdown'
import { eventDate, num, pkr, VENUE_LABELS } from '../lib/format'
import { spring } from '../lib/motion'
import { bannerDismissed, dismissBanner, rememberWedding } from '../lib/saved'
import Sheet from '../components/Sheet'
import { coupleName, OUR_SHAADI, splitCouple } from '../lib/names'
import { useBudgetActions } from '../lib/useBudgetActions'
import { useNow } from '../lib/useNow'
import { useWeddingData } from './WeddingShell'

const enter = (i: number) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { ...spring, delay: 0.04 * i },
})

const HEADCOUNT_SPIKE = 10
const MILESTONES = [500, 300, 200, 100, 50, 25]
const milestone = (coming: number) => MILESTONES.find((m) => coming >= m) ?? 0

/** Remembers this device's last visit: first open or returning, and how many more guests are coming since. */
function useVisit(token: string, coming: number) {
  const [visit] = useState(() => {
    try {
      const prev = localStorage.getItem(`shaadi.visit.${token}`)
      const last = prev ? Number(JSON.parse(prev).coming) || 0 : null
      return { returning: prev !== null, spike: last === null ? 0 : coming - last }
    } catch {
      return { returning: false, spike: 0 }
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(`shaadi.visit.${token}`, JSON.stringify({ coming, at: Date.now() }))
    } catch {
      /* ignore */
    }
  }, [token, coming])
  return visit
}

export default function Dashboard() {
  const { token, data, isDemo } = useWeddingData()
  const [params] = useSearchParams()
  const justCreated = params.get('new') === '1'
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
  const overBudget = planned > Number(wedding.total_budget) && Number(wedding.total_budget) > 0

  const dueSoon = loans
    .filter((l) => l.due_on && Number(l.amount) > Number(l.repaid))
    .sort((a, b) => Date.parse(a.due_on!) - Date.parse(b.due_on!))
    .slice(0, 3)
  const urgentLoan = dueSoon.find((l) => differenceInCalendarDays(new Date(l.due_on!), now) <= 14)

  const ms = next?.starts_at ? Math.max(Date.parse(next.starts_at) - now.getTime(), 0) : 0
  const totalDays = Math.floor(ms / 86_400_000)
  const hrs = Math.floor((ms % 86_400_000) / 3_600_000)
  const mins = Math.floor((ms % 3_600_000) / 60_000)

  const visit = useVisit(token, invite_stats.coming)
  const [editNames, setEditNames] = useState(false)
  const late = isLateNight(now)
  // Mubarak on a brand-new plan; sleepy after 11 PM; namaste when coming back; wave the first time
  const pose: CompanionState = justCreated ? 'celebrate' : late ? 'sleepy' : visit.returning ? 'namaste' : 'wave'
  const say = justCreated
    ? 'Mubarak! Your plan is ready.'
    : late
      ? 'Planning this late? Don’t forget to rest!'
      : isDemo
        ? visit.returning ? 'Welcome back! Explore freely.' : 'Salam! Explore freely. Nothing here is real.'
        : visit.returning ? 'Welcome back! Here’s where things stand.' : 'Salam! Here’s where things stand.'

  return (
    <main className="space-y-5 pt-2 lg:space-y-6">
      {!isDemo && <SaveBanner token={token} names={wedding.couple_names} />}

      {/* Greeting */}
      <motion.section {...enter(0)} data-tour="greeting" className="glass relative mt-12 rounded-[2rem] px-5 pb-5 pt-16 md:mt-14 md:px-8 md:pb-7 md:pt-8">
        <ShaadiCompanion
          state={pose}
          say={say}
          size={92}
          bubble="left"
          eager
          className="absolute -top-11 right-3 md:hidden"
        />
        <ShaadiCompanion
          state={pose}
          say={say}
          size={148}
          bubble="left"
          eager
          className="absolute -top-14 right-6 hidden md:flex"
        />
        <p className="text-sm font-semibold text-ink/75">
          {wedding.side === 'bride' ? "Bride's side" : "Groom's side"}
          {wedding.city ? ` · ${wedding.city}` : ''}
        </p>
        <h1 className="display mt-1 text-[clamp(2.1rem,6.5vw,4rem)] font-semibold text-maroon md:max-w-[calc(100%-10rem)]">
          {wedding.couple_names === OUR_SHAADI ? 'Salam! Let’s plan Our Shaadi.' : `Salam, ${wedding.couple_names}!`}
        </h1>
        <button
          type="button"
          onClick={() => setEditNames(true)}
          className={`tap mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full text-sm font-semibold text-maroon ${
            wedding.couple_names === OUR_SHAADI ? 'bg-maroon/10 px-4' : 'px-1 underline underline-offset-4'
          }`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          {wedding.couple_names === OUR_SHAADI ? 'Add the couple’s names' : 'Edit names'}
        </button>
        {next?.starts_at ? (
          <>
            <p className="mt-2 text-[1.05rem] text-ink/80">
              {totalDays} days until the {next.name} · {format(new Date(next.starts_at), 'EEE d MMM yyyy')}
            </p>
            <p className="tabular mt-3 inline-flex flex-wrap items-center gap-x-2 rounded-full bg-gold/30 px-4 py-2 font-semibold text-ink ring-1 ring-gold/50">
              <span>{totalDays} Days</span>
              <span aria-hidden>·</span>
              <span>{hrs} Hrs</span>
              <span aria-hidden>·</span>
              <span>{mins} Mins</span>
            </p>
          </>
        ) : (
          <p className="mt-2 text-ink/80">All the functions are done. Shaadi mubarak!</p>
        )}
      </motion.section>

      {/* Quick actions */}
      <motion.nav {...enter(1)} aria-label="Quick actions" className="no-scrollbar -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <ul className="flex gap-2">
          {TABS.slice(1).map((t) => (
            <li key={t.label} className="shrink-0">
              <Link to={t.to} className="tap glass inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold text-ink">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="text-maroon">
                  <path d={t.icon} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {t.label === 'Guests' ? 'Guests & invites' : t.label === 'Layout' ? 'Seating layout' : t.label}
              </Link>
            </li>
          ))}
        </ul>
      </motion.nav>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12 lg:gap-6">
        {/* Next event hero */}
        {next ? (
          <motion.section {...enter(2)} className="glass-maroon rounded-[2rem] p-5 text-ivory md:col-span-2 md:p-7 lg:col-span-7">
            <p className="eyebrow text-gold-light">Next up</p>
            <h2 className="display mt-1 text-[clamp(2.25rem,6vw,3.5rem)] font-semibold">{next.name}</h2>
            {next.starts_at && <p className="mt-1 text-ivory/90">{eventDate(next.starts_at)}</p>}
            <p className="text-sm text-ivory/80">
              {VENUE_LABELS[next.venue_type]}
              {next.venue ? ` · ${next.venue}` : ''}
            </p>
            <div className="mt-5">
              {(() => {
                const c = countdown(next.starts_at, now)
                return c.kind === 'upcoming' ? (
                  <BigCountdown left={c.left} />
                ) : (
                  <p className="display rounded-3xl bg-ivory/10 py-4 text-center text-2xl font-semibold text-gold">Happening now ✨</p>
                )
              })()}
            </div>
          </motion.section>
        ) : (
          <motion.section {...enter(2)} className="surface flex items-center gap-4 rounded-[2rem] p-6 md:col-span-2 lg:col-span-7">
            <ShaadiCompanion state="celebrating" size={80} />
            <div>
              <h2 className="display text-2xl font-semibold text-maroon">All functions are done</h2>
              <p className="text-ink/75">Shaadi mubarak!</p>
            </div>
          </motion.section>
        )}

        {/* All events */}
        <Card i={3} label="All functions" className="lg:col-span-5">
          {rest.length === 0 ? (
            <p className="mt-2 text-ink/70">Just the one function so far.</p>
          ) : (
            <ul className="mt-1 divide-y divide-ink/5">
              {rest.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0">
                    <p className="display truncate text-xl font-semibold text-ink">{e.name}</p>
                    <p className="truncate text-sm text-ink/70">{e.starts_at ? eventDate(e.starts_at) : 'No date'}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <CompactCountdown state={countdown(e.starts_at, now)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Budget */}
        <Card i={4} label="Budget" to="budget" tour="budget" className="lg:col-span-6">
          <div className="mt-2 flex items-center gap-4">
            <BudgetRing budget={Number(wedding.total_budget)} planned={planned} spent={spent} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="tabular text-2xl font-bold tracking-tight">{pkr(wedding.total_budget)}</p>
              <Legend color="bg-gold" label="Planned" value={pkr(planned)} />
              <Legend color="bg-maroon" label="Spent" value={pkr(spent)} />
            </div>
          </div>
          {overBudget && (
            <ShaadiCompanion
              state="reassuring"
              size={48}
              bubble="right"
              say="Plans are a little over budget. We’ll trim together."
              className="mt-4"
            />
          )}
        </Card>

        {/* Invites */}
        <Card i={5} label="Invites" to="guests" className="lg:col-span-6">
          <div className="mt-3 grid grid-cols-2 gap-2 text-center min-[420px]:grid-cols-4">
            <Stat value={invite_stats.invited} label="Invited" />
            <Stat value={invite_stats.opened} label="Opened" />
            <Stat value={invite_stats.unopened} label="Unopened" />
            <Stat value={invite_stats.coming} label="Coming" accent />
          </div>
          {visit.spike >= HEADCOUNT_SPIKE ? (
            <ShaadiCompanion state="surprised" size={48} bubble="right" say={`${visit.spike} more coming since you last looked!`} className="mt-4" />
          ) : milestone(invite_stats.coming) ? (
            <ShaadiCompanion state="excited" size={48} bubble="right" say={`${milestone(invite_stats.coming)}+ guests are coming!`} className="mt-4" />
          ) : null}
        </Card>

        {/* Loans due soon */}
        <Card i={7} label="Loans due soon" to="budget?view=loans" className="lg:col-span-6">
          {dueSoon.length === 0 ? (
            <p className="mt-2 text-ink/70">No loans due. Shukar!</p>
          ) : (
            <ul className="mt-1 divide-y divide-ink/5">
              {dueSoon.map((l) => {
                const days = differenceInCalendarDays(new Date(l.due_on!), now)
                return (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{l.lender_name}</p>
                      <p className="tabular text-sm text-ink/70">{pkr(Number(l.amount) - Number(l.repaid))} left</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${
                        days < 0 ? 'bg-maroon text-ivory' : days <= 14 ? 'bg-gold/30 text-ink' : 'bg-ink/5 text-ink/75'
                      }`}
                    >
                      {days < 0 ? `${-days} days late` : days === 0 ? 'Due today' : `Due in ${days} days`}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          {urgentLoan && (
            <ShaadiCompanion
              state="reassuring"
              size={48}
              bubble="right"
              say={`${urgentLoan.lender_name}’s loan is due soon. A quick call sorts it.`}
              className="mt-3"
            />
          )}
        </Card>
        {/* Salami + savings */}
        <div className="grid grid-cols-2 gap-5 md:col-span-2 lg:col-span-6 lg:gap-6 lg:self-start">
          <Card i={6} label="Salami" to="salami">
            <p className="tabular mt-2 text-xl font-bold tracking-tight text-maroon md:text-2xl">{pkr(salami_total)}</p>
            <p className="text-sm text-ink/70">{num(data.salami.length)} entries</p>
          </Card>
          <Card i={6} label="Saved" to="budget">
            <p className="tabular mt-2 text-xl font-bold tracking-tight md:text-2xl">{pkr(wedding.saved_so_far)}</p>
            <p className="text-sm text-ink/70">
              {Number(wedding.total_budget) > 0
                ? `${Math.round((Number(wedding.saved_so_far) / Number(wedding.total_budget)) * 100)}% of budget`
                : '—'}
            </p>
          </Card>
          <LayoutCard />
        </div>
      </div>
      <EditNamesSheet open={editNames} onClose={() => setEditNames(false)} />
    </main>
  )
}

function Card({ i, label, to, tour, className = '', children }: { i: number; label: string; to?: string; tour?: string; className?: string; children: ReactNode }) {
  const body = (
    <>
      <p className="eyebrow flex items-center justify-between text-ink/65">
        {label}
        {to && <span aria-hidden className="text-base text-ink/40">›</span>}
      </p>
      {children}
    </>
  )
  const cls = 'surface block h-full rounded-[2rem] p-5 md:p-6'
  return (
    <motion.div {...enter(i)} data-tour={tour} className={className}>
      {to ? (
        <Link to={to} className={`tap ${cls}`}>
          {body}
        </Link>
      ) : (
        <section className={cls}>{body}</section>
      )}
    </motion.div>
  )
}

function Legend({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className={`size-2.5 shrink-0 rounded-full ${color}`} />
      <span className="text-ink/70">{label}</span>
      <span className="tabular ml-auto truncate font-semibold">{value}</span>
    </p>
  )
}

function Stat({ value, label, accent }: { value: number; label: string; accent?: boolean }) {
  return (
    <div className={`rounded-3xl py-3 ${accent ? 'bg-maroon text-ivory' : 'bg-ink/[0.05]'}`}>
      <p className="display tabular text-[1.75rem] font-semibold">{num(value)}</p>
      <p className={`text-[0.72rem] font-semibold uppercase tracking-wide ${accent ? 'text-gold-light' : 'text-ink/65'}`}>{label}</p>
    </div>
  )
}

/** Edit the couple's names (bride and groom in separate boxes, either can stay empty). */
function EditNamesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} label="Edit the couple’s names">
      {open && <EditNamesForm onClose={onClose} />}
    </Sheet>
  )
}

function EditNamesForm({ onClose }: { onClose: () => void }) {
  const { token, data, isDemo } = useWeddingData()
  const actions = useBudgetActions()
  const start = splitCouple(data.wedding.couple_names)
  const [bride, setBride] = useState(start.bride)
  const [groom, setGroom] = useState(start.groom)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const names = coupleName(bride, groom)

  const save = async () => {
    setSaving(true)
    setError(false)
    try {
      await actions.updateWedding({ couple_names: names })
      if (!isDemo) rememberWedding(token, names)
      onClose()
    } catch {
      setError(true)
      setSaving(false)
    }
  }

  return (
    <form
      className="min-h-0 flex-1 overflow-y-auto px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-2 md:pt-6"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <ShaadiCompanion
        state={error ? 'reassuring' : bride.trim() && groom.trim() ? 'blushing' : 'thinking'}
        say={error ? 'That didn’t save. Check your internet and try again.' : 'Who’s the lucky couple?'}
        named
        size={60}
        bubble="right"
      />
      <h2 className="display mt-4 text-3xl font-semibold text-maroon">The couple</h2>
      <div className="mt-5 space-y-4">
        {[
          { label: 'Bride’s name', v: bride, set: setBride, hint: 'e.g. Ayesha' },
          { label: 'Groom’s name', v: groom, set: setGroom, hint: 'e.g. Hamza' },
        ].map((f) => (
          <label key={f.label} className="block space-y-2">
            <span className="block text-sm font-semibold text-ink/75">{f.label}</span>
            <input value={f.v} onChange={(e) => f.set(e.target.value)} placeholder={f.hint} maxLength={60} autoComplete="off" className="field min-h-14 w-full px-4 text-lg outline-none placeholder:text-ink/35" />
          </label>
        ))}
      </div>
      <p className="mt-3 text-sm text-ink/60">
        Shows as <span className="font-semibold text-ink">{names}</span>
      </p>
      <button type="submit" disabled={saving} className="tap btn-primary mt-5 min-h-14 w-full text-lg">
        {saving ? 'Saving…' : 'Save names'}
      </button>
    </form>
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
          className="surface rounded-[2rem] p-5 ring-1 ring-gold/60"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="display text-xl font-semibold text-maroon">Save this link</h2>
              <p className="text-sm text-ink/75">It's the only way back to your plan. Anyone with it can edit, so keep it in the family.</p>
            </div>
            <button onClick={close} aria-label="Dismiss" className="tap -m-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink/60">
              <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
                <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <p className="mt-3 truncate rounded-full bg-white px-4 py-2 font-mono text-xs text-ink/75">{link}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={copy} className="tap min-h-11 rounded-full bg-ink font-semibold text-ivory">
              {copied ? 'Copied ✓' : 'Copy link'}
            </button>
            <a href={wa} target="_blank" rel="noreferrer" className="tap flex min-h-11 items-center justify-center rounded-full bg-[#128C7E] font-semibold text-white">
              WhatsApp to me
            </a>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}

/** Seat counts per planner item, from public/planner/sprites.json (4 KB; Konva itself stays in the planner chunk). */
function useSeatTable() {
  const [seats, setSeats] = useState<Record<string, number> | null>(null)
  useEffect(() => {
    let live = true
    fetch('/planner/sprites.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((list: { id: string; seats: number }[]) => live && setSeats(Object.fromEntries(list.map((d) => [d.id, d.seats]))))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return seats
}

/** The seating layout for the first planned function: seats placed vs RSVP headcount. */
function LayoutCard() {
  const { data } = useWeddingData()
  const seatTable = useSeatTable()
  const layout = [...(data.layouts ?? [])]
    .filter((l) => Array.isArray(l.items) && l.items.length)
    .map((l) => ({ l, ev: data.events.find((e) => e.id === l.event_id) }))
    .filter((x) => x.ev)
    .sort((a, b) => a.ev!.sort - b.ev!.sort)[0]
  if (!layout) {
    return (
      <Card i={7} label="Seating layout" to="layout" className="col-span-2">
        <div className="mt-2 flex items-center gap-4">
          <img src="/planner/round-table-8.webp" alt="" width={84} height={66} loading="lazy" decoding="async" className="shrink-0" />
          <p className="text-ink/75">Plan the roof, courtyard or farmhouse: drag in the stage, tables and fairy lights.</p>
        </div>
      </Card>
    )
  }
  const { l, ev } = layout
  const seats = seatTable ? l.items.reduce((s, i) => s + (seatTable[i.sprite] ?? 0), 0) : null
  const coming = data.invites.filter((i) => i.event_id === ev!.id && i.rsvp_status === 'yes').reduce((s, i) => s + (i.rsvp_count ?? 1), 0)
  const enough = seats !== null && seats >= coming
  return (
    <Card i={7} label={`Seating layout · ${ev!.name}`} to={`layout?event=${ev!.id}`} className="col-span-2">
      <div className="mt-2 flex items-center gap-4">
        <img src="/planner/stage.webp" alt="" width={84} height={82} loading="lazy" decoding="async" className="shrink-0" />
        <div className="min-w-0">
          <p className="tabular text-xl font-bold tracking-tight text-maroon md:text-2xl">
            {seats === null ? '…' : num(seats)} seats <span className="font-semibold text-ink/70">for {num(coming)} coming</span>
          </p>
          <p className="text-sm text-ink/70">
            {seats === null ? `${l.items.length} items placed` : enough ? 'Everyone who said yes has a seat.' : `${num(coming - seats)} more seats needed.`}
          </p>
        </div>
      </div>
    </Card>
  )
}
