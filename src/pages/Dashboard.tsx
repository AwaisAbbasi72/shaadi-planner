import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { differenceInCalendarDays, format } from 'date-fns'
import BudgetRing from '../components/BudgetRing'
import { BigCountdown, CompactCountdown } from '../components/Countdown'
import ActionIcon from '../components/ActionIcon'
import ShaadiCompanion, { type CompanionState } from '../components/ShaadiCompanion'
import { isLateNight } from '../components/Guide'
import { ICONS as NAV_ICONS, type NavId } from '../components/Nav'
import { ChipIcon } from '../components/QuickExpense'
import { readQuick, subscribeQuick } from '../lib/quick'
import type { WeddingEvent } from '../lib/types'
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
  const { wedding, events, budget_items, invite_stats, loans } = data

  const sorted = [...events].sort(
    (a, b) => (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity),
  )
  const next = sorted.find((e) => {
    const k = countdown(e.starts_at, now).kind
    return k === 'upcoming' || k === 'now'
  })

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

      {/* Row 1: greeting with the guide, and the next function's countdown (the biggest row) */}
      <div className="mt-12 grid grid-cols-1 gap-5 md:mt-14 lg:gap-6 xl:grid-cols-12">
        <motion.section {...enter(0)} className="glass relative flex flex-col justify-center rounded-[2rem] px-5 pb-6 pt-16 md:px-8 md:pb-8 md:pt-10 xl:col-span-7">
          <ShaadiCompanion state={pose} say={say} size={92} bubble="left" eager className="absolute -top-11 right-3 md:hidden" />
          <ShaadiCompanion state={pose} say={say} size={140} bubble="left" eager className="absolute -top-14 right-6 hidden md:flex" />
          <p className="eyebrow text-maroon/80">Home</p>
          <p className="mt-1 text-sm font-semibold text-ink/75">
            {wedding.side === 'bride' ? "Bride's side" : "Groom's side"}
            {wedding.city ? ` · ${wedding.city}` : ''}
          </p>
          <h1 className="display mt-1 text-[clamp(2.1rem,6vw,3.6rem)] font-semibold text-maroon md:max-w-[calc(100%-9rem)] xl:max-w-none">
            {wedding.couple_names === OUR_SHAADI ? 'Salam! Let’s plan Our Shaadi.' : `Salam, ${wedding.couple_names}!`}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            {next?.starts_at ? (
              <p className="text-[1.05rem] text-ink/80">
                <span className="tabular font-semibold text-ink">{totalDays} days</span> until the {next.name} · {format(new Date(next.starts_at), 'EEE d MMM yyyy')}
              </p>
            ) : (
              <p className="text-ink/80">All the functions are done. Shaadi mubarak!</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEditNames(true)}
            className={`tap mt-3 inline-flex min-h-11 items-center gap-1.5 self-start rounded-full text-sm font-semibold text-maroon ${
              wedding.couple_names === OUR_SHAADI ? 'bg-maroon/10 px-4' : 'px-1 underline underline-offset-4'
            }`}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            </svg>
            {wedding.couple_names === OUR_SHAADI ? 'Add the couple’s names' : 'Edit names'}
          </button>
        </motion.section>

        {next ? (
          <motion.section {...enter(1)} data-tour="greeting" className="glass-maroon flex flex-col justify-center rounded-[2rem] p-5 text-ivory md:p-7 xl:col-span-5">
            <p className="eyebrow text-gold-light">Next up</p>
            <h2 className="display mt-1 text-[clamp(2.25rem,5vw,3.25rem)] font-semibold">{next.name}</h2>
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
          <motion.section {...enter(1)} data-tour="greeting" className="surface flex items-center gap-4 rounded-[2rem] p-6 xl:col-span-5">
            <ShaadiCompanion state="celebrating" size={80} />
            <div>
              <h2 className="display text-2xl font-semibold text-maroon">All functions are done</h2>
              <p className="text-ink/75">Shaadi mubarak!</p>
            </div>
          </motion.section>
        )}
      </div>

      {/* Row 2: people next to money */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
        <Panel i={2} title="Guests" icon="guests" to="guests" linkLabel="Guests & Invites">
          <div className="grid grid-cols-2 gap-2 text-center min-[420px]:grid-cols-4">
            <Stat value={invite_stats.invited} label="Invited" />
            <Stat value={invite_stats.opened} label="Opened" />
            <Stat value={invite_stats.unopened} label="Unopened" />
            <Stat value={invite_stats.coming} label="Coming" accent />
          </div>
          <RsvpBar yes={invite_stats.yes} maybe={invite_stats.maybe} no={invite_stats.no} invited={invite_stats.invited} />
          {visit.spike >= HEADCOUNT_SPIKE ? (
            <ShaadiCompanion state="surprised" size={48} bubble="right" say={`${visit.spike} more coming since you last looked!`} className="mt-4" />
          ) : milestone(invite_stats.coming) ? (
            <ShaadiCompanion state="excited" size={48} bubble="right" say={`${milestone(invite_stats.coming)}+ guests are coming!`} className="mt-4" />
          ) : null}
          <SeatingLine />
        </Panel>

        <Panel i={3} title="Money" icon="budget" to="budget" linkLabel="Budget & Gold" tour="budget">
          <div className="flex flex-col items-start gap-4 @[21rem]:flex-row @[21rem]:items-center">
            <BudgetRing budget={Number(wedding.total_budget)} planned={planned} spent={spent} />
            <div className="w-full min-w-0 flex-1 space-y-1.5">
              <p className="tabular text-2xl font-bold tracking-tight">{pkr(wedding.total_budget)}</p>
              <Legend color="bg-gold" label="Planned" value={pkr(planned)} />
              <Legend color="bg-maroon" label="Spent" value={pkr(spent)} />
            </div>
          </div>
          {overBudget && (
            <ShaadiCompanion state="reassuring" size={44} bubble="right" say="Plans are a little over budget. We’ll trim together." className="mt-3" />
          )}
          <SavedBar saved={Number(wedding.saved_so_far)} budget={Number(wedding.total_budget)} />
          <div className="mt-4 border-t border-ink/5 pt-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-ink/70">Loans due soon</p>
              <Link to="budget?view=loans" className="tap inline-flex min-h-11 items-center text-sm font-semibold text-maroon">
                Loans ›
              </Link>
            </div>
            {dueSoon.length === 0 ? (
              <p className="text-ink/70">No loans due. Shukar!</p>
            ) : (
              <ul className="divide-y divide-ink/5">
                {dueSoon.slice(0, 2).map((l) => {
                  const days = differenceInCalendarDays(new Date(l.due_on!), now)
                  return (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-2">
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
              <ShaadiCompanion state="reassuring" size={44} bubble="right" say={`${urgentLoan.lender_name}’s loan is due soon. A quick call sorts it.`} className="mt-2" />
            )}
          </div>
        </Panel>
      </div>

      {/* Row 3: the functions timeline, salami and recent quick expenses */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6 xl:grid-cols-3">
        <Panel i={4} title="Functions" icon="home" className="md:col-span-2 xl:col-span-1">
          <Timeline events={sorted} nextId={next?.id ?? null} now={now} />
        </Panel>
        <Panel i={5} title="Salami" icon="salami" to="salami" linkLabel="Salami">
          <SalamiSummary />
        </Panel>
        <Panel i={6} title="Quick expenses" icon="quick" to="budget" linkLabel="Budget & Gold">
          <QuickSummary />
        </Panel>
      </div>

      <EditNamesSheet open={editNames} onClose={() => setEditNames(false)} />
    </main>
  )
}

/* ---------- Dashboard pieces ---------- */

/** A card with the same heading style everywhere: icon, title, and a link to its screen. */
function Panel({
  i,
  title,
  icon,
  to,
  linkLabel,
  tour,
  className = '',
  children,
}: {
  i: number
  title: string
  icon: NavId
  to?: string
  linkLabel?: string
  tour?: string
  className?: string
  children: ReactNode
}) {
  return (
    <motion.section {...enter(i)} data-tour={tour} aria-label={title} className={`surface @container flex h-full flex-col rounded-[2rem] p-5 md:p-6 ${className}`}>
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-maroon/10 text-maroon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d={NAV_ICONS[icon]} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h2 className="display text-[1.4rem] font-semibold text-ink">{title}</h2>
        {to && (
          <Link to={to} aria-label={`Open ${linkLabel ?? title}`} className="tap ml-auto inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-maroon hover:bg-maroon/5">
            Open <span aria-hidden>›</span>
          </Link>
        )}
      </div>
      <div className="flex flex-1 flex-col">{children}</div>
    </motion.section>
  )
}

/** Yes / maybe / no replies as one bar, plus how many invites were opened. */
function RsvpBar({ yes, maybe, no, invited }: { yes: number; maybe: number; no: number; invited: number }) {
  const replied = yes + maybe + no
  const pct = (n: number) => (replied ? (n / replied) * 100 : 0)
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between text-sm">
        <p className="font-semibold text-ink/70">RSVPs</p>
        <p className="tabular text-ink/60">
          {num(replied)} of {num(invited)} replied
        </p>
      </div>
      <div className="mt-1.5 flex h-3 overflow-hidden rounded-full bg-ink/10" aria-hidden>
        <span className="h-full bg-sage" style={{ width: `${pct(yes)}%` }} />
        <span className="h-full bg-gold" style={{ width: `${pct(maybe)}%` }} />
        <span className="h-full bg-maroon/70" style={{ width: `${pct(no)}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Legend color="bg-sage" label="Yes" value={num(yes)} />
        <Legend color="bg-gold" label="Maybe" value={num(maybe)} />
        <Legend color="bg-maroon/70" label="No" value={num(no)} />
      </div>
    </div>
  )
}

function SavedBar({ saved, budget }: { saved: number; budget: number }) {
  const pct = budget > 0 ? Math.min(100, Math.round((saved / budget) * 100)) : 0
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between text-sm">
        <p className="font-semibold text-ink/70">Saved so far</p>
        <p className="tabular font-semibold text-ink">
          {pkr(saved)} <span className="font-normal text-ink/60">· {pct}%</span>
        </p>
      </div>
      <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-ink/10">
        <motion.span className="block h-full origin-left rounded-full bg-sage" initial={{ scaleX: 0 }} animate={{ scaleX: pct / 100 }} transition={spring} />
      </div>
    </div>
  )
}

/** Every function in order, as a little timeline. */
function Timeline({ events, nextId, now }: { events: WeddingEvent[]; nextId: string | null; now: Date }) {
  if (events.length === 0) return <p className="text-ink/70">No functions yet.</p>
  return (
    <ol className="relative space-y-1 before:absolute before:bottom-4 before:left-[0.4rem] before:top-4 before:w-0.5 before:bg-ink/10">
      {events.map((e) => {
        const state = countdown(e.starts_at, now)
        const isNext = e.id === nextId
        const done = state.kind === 'done'
        return (
          <li key={e.id} className={`relative flex items-start gap-3 rounded-2xl py-2 pl-0 pr-2 ${isNext ? 'bg-gold/15' : ''}`}>
            <span
              aria-hidden
              className={`relative z-10 mt-2 size-3.5 shrink-0 rounded-full ring-4 ring-ivory ${isNext ? 'bg-gold' : done ? 'bg-ink/25' : 'bg-maroon'}`}
            />
            <div className="min-w-0 flex-1">
              <p className={`display truncate text-lg font-semibold ${done ? 'text-ink/50' : 'text-ink'}`}>
                {e.name}
                {isNext && <span className="ml-2 align-middle text-xs font-bold uppercase tracking-wide text-[#6B5420]">Next</span>}
              </p>
              <p className="truncate text-sm text-ink/65">{e.starts_at ? format(new Date(e.starts_at), 'EEE d MMM · h:mm a') : 'No date yet'}</p>
              <div className="text-sm">
                <CompactCountdown state={state} />
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function SalamiSummary() {
  const { data } = useWeddingData()
  const recent = [...data.salami].sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at)).slice(0, 3)
  return (
    <>
      <p className="tabular text-[2rem] font-bold leading-none tracking-tight text-maroon">{pkr(data.salami_total)}</p>
      <p className="mt-1 text-sm text-ink/70">{num(data.salami.length)} gifts logged</p>
      {recent.length > 0 ? (
        <ul className="mt-3 divide-y divide-ink/5">
          {recent.map((g) => (
            <li key={g.id} className="flex items-center justify-between gap-3 py-2">
              <span className="truncate font-semibold">{g.giver_name}</span>
              <span className="tabular shrink-0 text-ink/80">{pkr(g.amount)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-ink/70">When the first envelope arrives, the gate keypad is ready.</p>
      )}
    </>
  )
}

function QuickSummary() {
  const { token, data, openQuick } = useWeddingData()
  const list = useSyncExternalStore(subscribeQuick, () => readQuick(token), () => [])
  const recent = list
    .map((q) => ({ q, item: data.budget_items.find((b) => b.id === q.id) }))
    .filter((x) => x.item)
    .slice(0, 3)
  return (
    <>
      {recent.length > 0 ? (
        <ul className="divide-y divide-ink/5">
          {recent.map(({ q, item }) => (
            <li key={q.id} className="flex items-center gap-3 py-2">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-maroon/10">
                <ChipIcon id={q.chip} active={false} small />
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{item!.label}</span>
              <span className="tabular shrink-0 text-ink/80">{pkr(item!.spent)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink/70">Spent something? Log it in a few taps and it lands in the budget.</p>
      )}
      <div className="mt-auto pt-4">
        <button type="button" onClick={openQuick} className="tap inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-maroon/10 px-5 font-semibold text-maroon">
          <span aria-hidden className="text-lg leading-none">+</span> Log an expense
        </button>
      </div>
    </>
  )
}

/** One line about the seating plan, inside the Guests card. */
function SeatingLine() {
  const { data } = useWeddingData()
  const seatTable = useSeatTable()
  const layout = [...(data.layouts ?? [])]
    .filter((l) => Array.isArray(l.items) && l.items.length)
    .map((l) => ({ l, ev: data.events.find((e) => e.id === l.event_id) }))
    .filter((x) => x.ev)
    .sort((a, b) => a.ev!.sort - b.ev!.sort)[0]
  const cls = 'tap flex min-h-14 items-center gap-3 rounded-3xl bg-ink/[0.04] px-3 py-2'
  if (!layout) {
    return (
      <div className="mt-auto pt-4">
      <Link to="layout" className={cls}>
        <img src="/planner/round-table-8.webp" alt="" width={44} height={35} loading="lazy" decoding="async" className="shrink-0" />
        <span className="min-w-0 flex-1 text-sm text-ink/75">
          <span className="block font-semibold text-ink">Seating Plan</span>
          Plan the roof or courtyard with chairs and a stage.
        </span>
        <span aria-hidden className="text-ink/40">›</span>
      </Link>
      </div>
    )
  }
  const { l, ev } = layout
  const seats = seatTable ? l.items.reduce((s, i) => s + (seatTable[i.sprite] ?? 0), 0) : null
  const coming = data.invites.filter((i) => i.event_id === ev!.id && i.rsvp_status === 'yes').reduce((s, i) => s + (i.rsvp_count ?? 1), 0)
  const enough = seats !== null && seats >= coming
  return (
    <div className="mt-auto pt-4">
    <Link to={`layout?event=${ev!.id}`} className={cls}>
      <img src="/planner/stage.webp" alt="" width={44} height={43} loading="lazy" decoding="async" className="shrink-0" />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-semibold text-ink">Seating Plan · {ev!.name}</span>
        <span className={enough ? 'text-[#2F4A37]' : 'text-maroon'}>
          {seats === null ? `${l.items.length} items placed` : `${num(seats)} seats for ${num(coming)} coming${enough ? ' ✓' : ` · ${num(coming - seats)} short`}`}
        </span>
      </span>
      <span aria-hidden className="text-ink/40">›</span>
    </Link>
    </div>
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
        <ActionIcon kind="save" />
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
            <button onClick={copy} className="tap inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-ink font-semibold text-ivory">
              <ActionIcon kind="share" size={17} />
              {copied ? 'Copied ✓' : 'Copy link'}
            </button>
            <a href={wa} target="_blank" rel="noreferrer" className="tap flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-[#128C7E] font-semibold text-white">
              <ActionIcon kind="whatsapp" size={17} />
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
