import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { format } from 'date-fns'
import Backdrop from '../components/Backdrop'
import ActionIcon from '../components/ActionIcon'
import ShaadiCompanion, { type CompanionState } from '../components/ShaadiCompanion'
import { GuideProvider } from '../components/Guide'
import { getInvite, markInviteOpened, submitRsvp } from '../lib/api'
import { countdown } from '../lib/countdown'
import { demoGetInvite, demoMarkOpened, demoSubmitRsvp, isDemoInvite } from '../lib/demo'
import { mapsUrl } from '../lib/invite'
import { spring } from '../lib/motion'
import type { PublicInvite, RsvpReply, RsvpStatus } from '../lib/types'
import { useNow } from '../lib/useNow'

type State = { status: 'loading' } | { status: 'missing' } | { status: 'error' } | { status: 'ok'; data: PublicInvite }

const URDU = 'بسم اللہ الرحمن الرحیم'

/** `/i/:inviteToken`: the card a guest opens from WhatsApp. Shows only this guest's own invite. */
export default function InviteCard() {
  const { inviteToken = '' } = useParams()
  const [params] = useSearchParams()
  const preview = params.get('preview') === '1'
  // Only same-site paths, so the back link can't point anywhere else
  const backParam = params.get('back')
  const back = backParam && backParam.startsWith('/w/') ? backParam : null
  const demo = isDemoInvite(inviteToken)
  const [state, setState] = useState<State>({ status: 'loading' })
  const marked = useRef(false)

  useUrduFont()

  useEffect(() => {
    let live = true
    setState({ status: 'loading' })
    ;(async () => {
      try {
        const data = demo ? demoGetInvite(inviteToken) : await getInvite(inviteToken)
        if (live) setState(data ? { status: 'ok', data } : { status: 'missing' })
      } catch {
        if (live) setState({ status: 'error' })
      }
    })()
    return () => {
      live = false
    }
  }, [inviteToken, demo])

  // Opened-tracking: only from client-side JS, after the card has rendered.
  // WhatsApp's link-preview crawler fetches the HTML but never runs this.
  useEffect(() => {
    if (state.status !== 'ok' || preview || marked.current) return
    marked.current = true
    if (demo) demoMarkOpened(inviteToken)
    else markInviteOpened(inviteToken).catch(() => {})
  }, [state.status, preview, demo, inviteToken])

  useEffect(() => {
    if (state.status === 'ok') document.title = `${state.data.event_name} · ${state.data.couple_names}`
  }, [state])

  return (
    <GuideProvider side={state.status === 'ok' ? state.data.side : null}>
    <div className="min-h-dvh">
      <Backdrop />
      <main className="mx-auto w-full max-w-md space-y-5 px-4 pb-[max(env(safe-area-inset-bottom),2rem)] pt-[max(env(safe-area-inset-top),1.25rem)] md:max-w-lg md:pt-10">
        {preview && (
          <div className="flex items-center justify-between gap-2">
            {back && (
              <Link to={back} className="tap glass inline-flex min-h-11 items-center gap-1 rounded-full px-4 font-semibold text-ink">
                <span aria-hidden>‹</span> Back to guests
              </Link>
            )}
            <p className="glass ml-auto rounded-full px-4 py-2 text-sm font-semibold text-ink">Preview · opens aren’t counted</p>
          </div>
        )}
        {state.status === 'loading' && <div className="glass h-[34rem] animate-pulse rounded-[2rem]" aria-busy="true" aria-label="Opening your card" />}
        {(state.status === 'missing' || state.status === 'error') && (
          <section className="surface flex flex-col items-center gap-4 rounded-[2rem] p-8 text-center">
            <ShaadiCompanion
              state="reassuring"
              size={112}
              eager
              bubble="bottom"
              say={state.status === 'missing' ? 'Hmm, this card link looks incomplete.' : 'The internet is being shy. Please try again.'}
            />
            <h1 className="display text-3xl font-semibold text-maroon">
              {state.status === 'missing' ? 'We couldn’t find this invitation' : 'Couldn’t open your card'}
            </h1>
            <p className="text-ink/75">
              {state.status === 'missing' ? 'Please ask the family to send the link again.' : 'Check your connection, then reload this page.'}
            </p>
            {state.status === 'error' && (
              <button type="button" onClick={() => window.location.reload()} className="tap btn-primary w-full">
                Try again
              </button>
            )}
          </section>
        )}
        {state.status === 'ok' && (
          <>
            <Card data={state.data} />
            <Rsvp
              data={state.data}
              preview={preview}
              onSaved={(r) => setState({ status: 'ok', data: { ...state.data, ...r } })}
              send={async (r) => (demo ? demoSubmitRsvp(inviteToken, r) : submitRsvp(inviteToken, r))}
            />
            <p className="pb-2 text-center text-sm font-semibold text-ivory [text-shadow:0_1px_6px_rgb(46_58_70/0.8)]">Made with Shaadi Planner</p>
          </>
        )}
      </main>
    </div>
    </GuideProvider>
  )
}

/** Load the Nastaliq font only on this page, and only the glyphs we use. */
function useUrduFont() {
  useEffect(() => {
    const id = 'urdu-font'
    if (document.getElementById(id)) return
    const link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@500&display=swap&text=${encodeURIComponent(URDU)}`
    document.head.appendChild(link)
  }, [])
}

/* ------------------------------------------------------------------ */
/* The illustrated card                                                 */
/* ------------------------------------------------------------------ */

const rise = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { ...spring, delay: 0.25 + i * 0.07 },
})

function Card({ data }: { data: PublicInvite }) {
  const now = useNow()
  const floral = data.template === 'floral'
  const c = countdown(data.starts_at, now)
  const [a, b] = splitNames(data.couple_names)

  const ink = floral ? 'text-maroon' : 'text-ivory'
  const soft = floral ? 'text-ink/75' : 'text-ivory/85'
  const accent = floral ? 'text-[#5E7F67]' : 'text-gold-light' // AA contrast on maroon

  return (
    <motion.article
      initial={{ opacity: 0, y: 40, scale: 0.96, rotateX: 10 }}
      animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
      transition={{ type: 'spring', bounce: 0, duration: 0.8 }}
      style={{ transformPerspective: 1200 }}
      aria-label={`Invitation to the ${data.event_name} of ${data.couple_names}`}
      className={`relative overflow-hidden rounded-[2rem] px-6 pb-8 pt-16 text-center shadow-[0_24px_60px_rgb(46_30_40/0.45)] md:px-10 ${
        floral ? 'bg-[linear-gradient(170deg,#FFF9F3_0%,#F8E9EA_55%,#EEF2EA_100%)]' : 'bg-[radial-gradient(120%_80%_at_50%_0%,#93303D_0%,#7A1F2B_45%,#4E1119_100%)]'
      }`}
    >
      {/* Double gold frame */}
      <div aria-hidden className={`pointer-events-none absolute inset-3 rounded-[1.6rem] border ${floral ? 'border-gold/60' : 'border-gold/70'}`} />
      <div aria-hidden className={`pointer-events-none absolute inset-[1.1rem] rounded-[1.35rem] border ${floral ? 'border-gold/25' : 'border-gold/30'}`} />

      <Garland floral={floral} />
      {floral ? <FloralCorners /> : <CardSparkles />}

      <div className="relative">
        <motion.div {...rise(0)}>
          <Arch floral={floral} />
          <p lang="ur" dir="rtl" className={`-mt-14 text-lg leading-[2.4] ${accent}`} style={{ fontFamily: '"Noto Nastaliq Urdu", serif' }}>
            {URDU}
          </p>
        </motion.div>

        <motion.p {...rise(1)} className={`display mt-6 text-[1.35rem] italic ${ink}`}>
          Dear {data.guest_name}
        </motion.p>

        <motion.p {...rise(2)} className={`eyebrow mt-5 ${accent}`}>
          Together with their families
        </motion.p>
        <motion.h1 {...rise(3)} className={`display mt-2 text-[clamp(2rem,9.5vw,3.4rem)] font-semibold ${ink}`}>
          {a}
          {b && (
            <>
              <span className={`mx-2 italic ${accent}`}>&amp;</span>
              <span className="whitespace-nowrap">{b}</span>
            </>
          )}
        </motion.h1>
        <motion.p {...rise(4)} className={`mx-auto mt-3 max-w-[18rem] ${soft}`}>
          request the pleasure of your company at the
        </motion.p>

        <motion.h2
          {...rise(5)}
          className={`display mt-2 text-[clamp(3.25rem,16vw,4.75rem)] font-bold ${floral ? 'text-[#B0485A]' : 'text-gold'}`}
          style={{ textShadow: floral ? 'none' : '0 2px 18px rgb(201 162 75 / 0.35)' }}
        >
          {data.event_name}
        </motion.h2>

        <motion.div {...rise(6)}>
          <Divider floral={floral} />
          {data.starts_at ? (
            <>
              <p className={`display text-2xl font-semibold ${ink}`}>{format(new Date(data.starts_at), 'EEEE d MMMM yyyy')}</p>
              <p className={`mt-1 text-lg font-semibold ${soft}`}>{format(new Date(data.starts_at), 'h:mm a')}</p>
            </>
          ) : (
            <p className={`text-lg ${soft}`}>Date to be confirmed</p>
          )}
        </motion.div>

        <motion.div {...rise(7)} className="mt-5">
          {c.kind === 'upcoming' && (
            <div className="mx-auto flex max-w-xs gap-2" role="timer" aria-label={`${totalDays(data.starts_at!, now)} days, ${c.left.hours} hours and ${c.left.minutes} minutes to go`}>
              {[
                [totalDays(data.starts_at!, now), 'Days'],
                [c.left.hours, 'Hrs'],
                [c.left.minutes, 'Mins'],
                [c.left.seconds, 'Secs'],
              ].map(([v, l]) => (
                <div key={l} className={`flex-1 rounded-2xl py-2 ${floral ? 'bg-white/70 ring-1 ring-gold/30' : 'bg-ivory/10 ring-1 ring-inset ring-gold/30'}`}>
                  <p className={`display tabular text-2xl font-semibold leading-tight ${ink}`}>{String(v).padStart(2, '0')}</p>
                  <p className={`text-[0.68rem] font-bold uppercase tracking-wider ${accent}`}>{l}</p>
                </div>
              ))}
            </div>
          )}
          {c.kind === 'now' && <p className={`display text-2xl font-semibold ${accent}`}>Happening now ✨</p>}
          {c.kind === 'done' && <p className={`text-lg ${soft}`}>This function has taken place. Shukriya for being part of it!</p>}
        </motion.div>

        {data.venue && (
          <motion.div {...rise(8)} className="mt-6">
            <p className={`eyebrow ${accent}`}>Venue</p>
            <p className={`mx-auto mt-1 max-w-[20rem] text-lg font-semibold ${ink}`}>{data.venue}</p>
            {data.city && <p className={soft}>{data.city}</p>}
            <a
              href={mapsUrl(data.venue, data.city)}
              target="_blank"
              rel="noreferrer"
              className={`tap mt-4 inline-flex min-h-12 items-center gap-2 rounded-full px-6 font-semibold ${
                floral ? 'bg-maroon text-ivory' : 'bg-gold text-ink'
              }`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" stroke="currentColor" strokeWidth="2" />
                <circle cx="12" cy="9.5" r="2.5" stroke="currentColor" strokeWidth="2" />
              </svg>
              Open in Maps
            </a>
          </motion.div>
        )}
      </div>
    </motion.article>
  )
}

function totalDays(iso: string, now: Date) {
  return Math.max(Math.floor((Date.parse(iso) - now.getTime()) / 86_400_000), 0)
}

function splitNames(names: string): [string, string | null] {
  const m = names.split(/\s*(?:&|\band\b|\+)\s*/i)
  return m.length === 2 && m[0] && m[1] ? [m[0], m[1]] : [names, null]
}

/** Marigold (classic) or jasmine-and-rose (floral) garland swagging across the top. */
function Garland({ floral }: { floral: boolean }) {
  const beads: { x: number; y: number; i: number }[] = []
  for (let i = 0; i <= 44; i++) {
    const t = i / 44
    beads.push({ x: t * 400, y: 6 + 30 * Math.abs(Math.sin(Math.PI * 2 * t)), i })
  }
  const colors = floral ? ['#FFFFFF', '#F4C6CF', '#FFFFFF', '#E89AAA'] : ['#E8892B', '#F2B33D', '#E07A1F', '#F6C453']
  return (
    <svg aria-hidden viewBox="0 0 400 50" className="pointer-events-none absolute inset-x-0 top-0 w-full" preserveAspectRatio="none">
      {beads.map((b) => (
        <motion.circle
          key={b.i}
          cx={b.x}
          cy={b.y}
          r={b.i % 11 === 0 ? 7 : 5.2}
          fill={colors[b.i % colors.length]}
          stroke={floral ? '#D9A9B3' : '#B5651D'}
          strokeWidth="0.6"
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...spring, delay: 0.3 + b.i * 0.012 }}
        />
      ))}
    </svg>
  )
}

/** Mughal arch outline that draws itself in. */
function Arch({ floral }: { floral: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 200 110" className="mx-auto h-24 w-44">
      <motion.path
        d="M20 108V58C20 34 52 18 76 14c12-2 18-10 24-12 6 2 12 10 24 12 24 4 56 20 56 44v50"
        fill="none"
        stroke={floral ? '#C9A24B' : '#C9A24B'}
        strokeWidth="2"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.4, ease: [0.2, 0, 0, 1], delay: 0.3 }}
      />
      <motion.path
        d="M32 108V60c0-20 28-34 50-37 10-1.5 14-8 18-9.5 4 1.5 8 8 18 9.5 22 3 50 17 50 37v48"
        fill="none"
        stroke="#C9A24B"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.4, ease: [0.2, 0, 0, 1], delay: 0.45 }}
      />
      <circle cx="100" cy="2.5" r="2.5" fill="#C9A24B" />
    </svg>
  )
}

function Divider({ floral }: { floral: boolean }) {
  const c = floral ? '#B0485A' : '#C9A24B'
  return (
    <svg aria-hidden viewBox="0 0 220 20" className="mx-auto my-4 h-5 w-52">
      <path d="M0 10h88M132 10h88" stroke={c} strokeWidth="1" strokeOpacity="0.7" />
      <path d="M110 2l8 8-8 8-8-8z" fill={c} />
      <circle cx="94" cy="10" r="2" fill={c} />
      <circle cx="126" cy="10" r="2" fill={c} />
    </svg>
  )
}

function Flower({ x, y, r, petal, center, rot = 0 }: { x: number; y: number; r: number; petal: string; center: string; rot?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy={-r * 0.55} rx={r * 0.42} ry={r * 0.6} fill={petal} transform={`rotate(${a})`} />
      ))}
      <circle r={r * 0.28} fill={center} />
    </g>
  )
}

function Leaf({ x, y, rot, s = 1 }: { x: number; y: number; rot: number; s?: number }) {
  return (
    <path
      d="M0 0C6-10 18-12 26-8 20 0 8 4 0 0z"
      fill="#8FAE96"
      opacity="0.9"
      transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}
    />
  )
}

/** Pastel flower clusters in two corners (floral template). */
function FloralCorners() {
  const cluster = (
    <>
      <Leaf x={10} y={70} rot={-40} s={1.4} />
      <Leaf x={40} y={22} rot={10} s={1.2} />
      <Leaf x={58} y={58} rot={-10} />
      <Flower x={30} y={46} r={22} petal="#F2B8C2" center="#E6A23C" />
      <Flower x={70} y={22} r={14} petal="#FFFFFF" center="#F2C14E" rot={20} />
      <Flower x={14} y={92} r={12} petal="#E89AAA" center="#F2C14E" rot={40} />
    </>
  )
  return (
    <>
      <motion.svg aria-hidden viewBox="0 0 110 110" className="pointer-events-none absolute left-0 top-6 size-28" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: 0.5 }}>
        {cluster}
      </motion.svg>
      <motion.svg aria-hidden viewBox="0 0 110 110" className="pointer-events-none absolute bottom-0 right-0 size-28 rotate-180" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: 0.6 }}>
        {cluster}
      </motion.svg>
    </>
  )
}

/** A few gold sparkles floating inside the classic card. */
function CardSparkles() {
  const spots = [
    ['8%', '22%', '0s'],
    ['88%', '30%', '2s'],
    ['14%', '62%', '4s'],
    ['84%', '72%', '1s'],
    ['50%', '90%', '3s'],
  ]
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {spots.map(([l, t, d]) => (
        <span key={l + t} className="sparkle" style={{ left: l, top: t, ['--delay' as string]: d, ['--dur' as string]: '8s' }} />
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* RSVP                                                                 */
/* ------------------------------------------------------------------ */

const OPTIONS: { v: RsvpStatus; label: string }[] = [
  { v: 'yes', label: 'Yes, InshaAllah' },
  { v: 'maybe', label: 'Maybe' },
  { v: 'no', label: 'Sorry, can’t' },
]

// A big party gets a surprised guide, a kind note makes them blush, otherwise a celebration
const BIG_PARTY = 8
function thanksPose(d: PublicInvite): CompanionState {
  if (d.rsvp_status !== 'no' && (d.rsvp_count ?? 0) >= BIG_PARTY) return 'surprised'
  if (d.rsvp_note && d.rsvp_note.trim().length > 3) return 'blushing'
  return d.rsvp_status === 'no' ? 'reassuring' : 'celebrate'
}

const THANKS: Record<RsvpStatus, string> = {
  yes: 'Shukriya! We can’t wait to see you.',
  maybe: 'Shukriya! Let us know once you’re sure.',
  no: 'We’ll miss you! Thank you for letting us know.',
}

function Rsvp({
  data,
  preview,
  send,
  onSaved,
}: {
  data: PublicInvite
  preview: boolean
  send: (r: RsvpReply) => Promise<RsvpReply & { rsvp_at: string }>
  onSaved: (r: RsvpReply & { rsvp_at: string }) => void
}) {
  const done = countdown(data.starts_at, new Date()).kind === 'done'
  const [editing, setEditing] = useState(!data.rsvp_status)
  const [status, setStatus] = useState<RsvpStatus | null>(data.rsvp_status)
  const [count, setCount] = useState(data.rsvp_count && data.rsvp_count > 0 ? data.rsvp_count : 1)
  const [note, setNote] = useState(data.rsvp_note ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const [justSent, setJustSent] = useState(false)

  if (done && !data.rsvp_status) return null

  async function submit() {
    if (!status || preview) return
    setSaving(true)
    setError(false)
    try {
      const r = await send({ rsvp_status: status, rsvp_count: status === 'no' ? 0 : count, rsvp_note: note.trim() || null })
      onSaved(r)
      setJustSent(true)
      setEditing(false)
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <motion.section {...rise(9)} className="surface rounded-[2rem] p-5 md:p-7" aria-labelledby="rsvp-title">
      <AnimatePresence mode="wait" initial={false}>
        {!editing && data.rsvp_status ? (
          <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center text-center">
            <ShaadiCompanion
              key={justSent ? 'sent' : 'seen'}
              state={justSent ? thanksPose(data) : 'namaste'}
              size={112}
              bubble="bottom"
              say={justSent ? THANKS[data.rsvp_status] : 'Your reply is with the family.'}
            />
            <h2 id="rsvp-title" className="display mt-4 text-2xl font-semibold text-maroon">
              {data.rsvp_status === 'yes' ? 'You’re coming!' : data.rsvp_status === 'maybe' ? 'You said maybe' : 'You can’t make it'}
            </h2>
            {data.rsvp_status !== 'no' && (
              <p className="tabular mt-1 text-lg text-ink/80">
                {data.rsvp_count} {data.rsvp_count === 1 ? 'person' : 'people'}
              </p>
            )}
            {data.rsvp_note && <p className="mt-3 max-w-sm rounded-3xl bg-white px-4 py-3 text-ink/80">“{data.rsvp_note}”</p>}
            {!done && (
              <button type="button" onClick={() => { setEditing(true); setJustSent(false) }} className="tap mt-4 inline-flex min-h-12 items-center rounded-full px-5 font-semibold text-maroon underline underline-offset-4">
                Change my reply
              </button>
            )}
          </motion.div>
        ) : (
          <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ShaadiCompanion
              state={error ? 'reassuring' : 'idle'}
              size={64}
              bubble="right"
              say={error ? 'That didn’t send. Check your internet and try again.' : 'We’d love to see you there!'}
            />
            <h2 id="rsvp-title" className="display mt-4 text-[1.75rem] font-semibold text-maroon">
              Will you be coming?
            </h2>
            <div role="radiogroup" aria-label="Your reply" className="mt-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
              {OPTIONS.map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={status === o.v}
                  onClick={() => setStatus(o.v)}
                  className={`tap min-h-14 rounded-full px-3 text-base font-semibold transition-colors ${
                    status === o.v ? (o.v === 'no' ? 'bg-ink text-ivory' : 'bg-maroon text-ivory') : 'bg-white text-ink ring-1 ring-ink/15'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>

            <AnimatePresence initial={false}>
              {(status === 'yes' || status === 'maybe') && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={spring}
                  className="overflow-hidden"
                >
                  <Field label="How many people, including you?">
                    <div className="flex items-center justify-between rounded-full bg-white p-1.5 ring-1 ring-ink/15">
                      <Step label="One less" onClick={() => setCount((n) => Math.max(1, n - 1))} disabled={count <= 1}>
                        −
                      </Step>
                      <span className="display tabular text-3xl font-semibold" aria-live="polite">
                        {count}
                      </span>
                      <Step label="One more" onClick={() => setCount((n) => Math.min(50, n + 1))} disabled={count >= 50}>
                        +
                      </Step>
                    </div>
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>

            <Field label="A message for the family (optional)">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                rows={2}
                placeholder="Mubarak ho!"
                aria-label="A message for the family (optional)"
                className="field w-full resize-none px-4 py-3 text-base outline-none placeholder:text-ink/40"
              />
            </Field>

            <button type="button" onClick={submit} disabled={!status || saving || preview} className="tap btn-primary mt-5 min-h-14 w-full text-lg">
              <ActionIcon kind="send" />
              {saving ? 'Sending…' : data.rsvp_status ? 'Update my reply' : 'Send my reply'}
            </button>
            {preview && <p className="mt-2 text-center text-sm text-ink/70">This is a preview. Your guests reply here.</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-5 space-y-2">
      <p className="text-sm font-semibold text-ink/75">{label}</p>
      {children}
    </div>
  )
}

function Step({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="tap flex size-12 items-center justify-center rounded-full bg-maroon/10 text-2xl font-bold text-maroon disabled:opacity-30"
    >
      {children}
    </button>
  )
}
