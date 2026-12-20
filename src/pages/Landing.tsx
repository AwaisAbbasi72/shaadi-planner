import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import Backdrop from '../components/Backdrop'
import Guide from '../components/Guide'
import SetupSheet from '../components/SetupSheet'
import Sheet from '../components/Sheet'
import Wordmark from '../components/Wordmark'
import { DEMO_TOKEN } from '../lib/demo'
import { spring } from '../lib/motion'
import { listSaved, type SavedWedding } from '../lib/saved'

/** `/`: a saved wedding on this device opens straight away; first-time visitors see the welcome page. */
export function HomeRedirect() {
  const saved = listSaved()
  if (saved[0]) return <Navigate to={`/w/${saved[0].token}`} replace />
  return <Landing />
}

const FEATURES = ['Live countdowns', 'Budget & gold by tola', 'WhatsApp invites + RSVP', 'Salami ledger', 'Seating layout']

/** Welcome / "login" page (`/`, `/welcome`, and `/new` with the questionnaire open). No passwords, no accounts. */
export default function Landing({ startOpen = false }: { startOpen?: boolean }) {
  const navigate = useNavigate()
  const saved = listSaved()
  const [setup, setSetup] = useState(startOpen)
  const [haveOne, setHaveOne] = useState(false)

  const closeSetup = () => {
    setSetup(false)
    if (startOpen) navigate('/welcome', { replace: true })
  }

  return (
    <div className="min-h-dvh">
      <Backdrop />
      <header className="mx-auto flex max-w-[1200px] items-center justify-between px-5 pt-[max(env(safe-area-inset-top),1rem)] md:px-8">
        <Wordmark />
      </header>

      <main className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-6 px-4 pb-10 pt-4 md:px-8 lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-[1.15fr_1fr] lg:gap-12">
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring}
          className="glass relative rounded-[2rem] p-5 md:p-10"
          aria-labelledby="welcome-title"
        >
          {/* Munna waving on the left, Guddi waving on the right */}
          <div className="grid grid-cols-2 items-end gap-2 md:gap-6">
            <Guide who="munna" pose="wave" size={92} eager bubble="top" say="Salam! I’m Munna." className="md:hidden" />
            <Guide who="guddi" pose="wave" size={92} eager bubble="top" say="And I’m Guddi! We’ll guide you." className="md:hidden" />
            <Guide who="munna" pose="wave" size={128} eager bubble="top" say="Salam! I’m Munna." className="hidden md:flex" />
            <Guide who="guddi" pose="wave" size={128} eager bubble="top" say="And I’m Guddi! We’ll guide you." className="hidden md:flex" />
          </div>

          <p className="eyebrow mt-6 text-maroon">Shaadi Planner</p>
          <h1 id="welcome-title" className="display mt-2 text-[clamp(2.2rem,7vw,4.25rem)] font-semibold text-maroon">
            Plan the whole shaadi from one phone.
          </h1>
          <p className="mt-4 max-w-[36rem] text-lg leading-relaxed text-ink/80">
            Countdowns, budget and gold, WhatsApp invites with RSVPs, salami at the gate, and a seating layout for the roof. No sign-up, no password.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {saved.slice(0, 1).map((w) => (
              <Link key={w.token} to={`/w/${w.token}`} className="tap btn-primary min-h-14 text-lg">
                Continue planning · {w.names}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => setSetup(true)}
              className={`tap min-h-14 text-lg ${saved.length ? 'btn-glass bg-white ring-1 ring-maroon/20' : 'btn-primary'}`}
            >
              Start my plan
            </button>
            <Link to={`/w/${DEMO_TOKEN}`} className="tap btn-glass min-h-14 bg-white text-lg ring-1 ring-maroon/20">
              See the demo wedding
            </Link>
            <button type="button" onClick={() => setHaveOne(true)} className="tap btn-glass min-h-14 text-lg ring-1 ring-maroon/20">
              I already have a plan
            </button>
          </div>
        </motion.section>

        <motion.ul
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.08 }}
          className="flex flex-wrap gap-2 lg:flex-col lg:items-start"
          aria-label="What you can do"
        >
          {FEATURES.map((f) => (
            <li key={f} className="glass rounded-full px-4 py-2.5 font-semibold text-ink">
              {f}
            </li>
          ))}
        </motion.ul>
      </main>

      <SetupSheet open={setup} onClose={closeSetup} />
      <Sheet open={haveOne} onClose={() => setHaveOne(false)} label="Open my plan">
        <OpenPlan saved={saved} onStart={() => { setHaveOne(false); setSetup(true) }} />
      </Sheet>
    </div>
  )
}

/** Pull the admin token out of a pasted private link (or a bare token). */
export function tokenFromLink(input: string): string | null {
  const text = input.trim()
  if (!text) return null
  const m = text.match(/\/w\/([A-Za-z0-9-]{4,64})/)
  if (m) return m[1]
  return /^[A-Za-z0-9-]{4,64}$/.test(text) ? text : null
}

/** "I already have a plan": plans saved on this device, or paste the private link. */
function OpenPlan({ saved, onStart }: { saved: SavedWedding[]; onStart: () => void }) {
  const navigate = useNavigate()
  const [link, setLink] = useState('')
  const [error, setError] = useState(false)

  const open = (e: FormEvent) => {
    e.preventDefault()
    const token = tokenFromLink(link)
    if (!token) return setError(true)
    navigate(`/w/${token}`)
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-2 md:pt-7">
      <Guide
        pose={error ? 'reassuring' : saved.length ? 'namaste' : 'curious'}
        who="munna"
        size={64}
        bubble="right"
        eager
        say={
          error
            ? 'Hmm, that doesn’t look like a plan link. It ends in /w/ and a long code.'
            : saved.length
              ? 'Welcome back! Pick your plan.'
              : 'No password needed. Just paste your private link.'
        }
      />
      <h2 className="display mt-4 text-[clamp(1.75rem,6vw,2.25rem)] font-semibold text-maroon">Open my plan</h2>

      {saved.length > 0 && (
        <section className="mt-5" aria-labelledby="saved-title">
          <p id="saved-title" className="eyebrow text-ink/65">
            Saved on this device
          </p>
          <ul className="mt-2 divide-y divide-ink/5 rounded-3xl bg-white px-2 ring-1 ring-ink/5">
            {saved.map((w) => (
              <li key={w.token}>
                <Link to={`/w/${w.token}`} className="tap flex min-h-14 items-center justify-between gap-3 rounded-3xl px-3 font-semibold text-ink">
                  <span className="truncate">{w.names}</span>
                  <span aria-hidden className="text-maroon">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form onSubmit={open} className="mt-6 space-y-3">
        <label className="block space-y-2">
          <span className="block text-sm font-semibold text-ink/75">{saved.length ? 'Or paste your private link' : 'Paste your private link'}</span>
          <input
            value={link}
            onChange={(e) => {
              setLink(e.target.value)
              setError(false)
            }}
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://…/w/your-private-code"
            aria-invalid={error}
            className="field min-h-14 w-full px-4 text-base outline-none placeholder:text-ink/40"
          />
        </label>
        <button type="submit" disabled={!link.trim()} className="tap btn-primary min-h-14 w-full text-lg">
          Open my plan
        </button>
      </form>
      <p className="mt-4 text-sm text-ink/65">Your private link was shown when you made the plan. Check your WhatsApp or notes for it.</p>
      <button type="button" onClick={onStart} className="tap mt-2 inline-flex min-h-11 items-center font-semibold text-maroon underline underline-offset-4">
        Start a new plan instead
      </button>
    </div>
  )
}
