import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import Backdrop from '../components/Backdrop'
import ShaadiCompanion from '../components/ShaadiCompanion'
import SetupSheet from '../components/SetupSheet'
import Wordmark from '../components/Wordmark'
import { DEMO_TOKEN } from '../lib/demo'
import { spring } from '../lib/motion'
import { listSaved } from '../lib/saved'

/** `/`: explore first. A saved wedding on this device opens straight away; otherwise the demo does. */
export function HomeRedirect() {
  const saved = listSaved()
  return <Navigate to={`/w/${saved[0]?.token ?? DEMO_TOKEN}`} replace />
}

const FEATURES = ['Live countdowns', 'Budget & gold by tola', 'WhatsApp invites + RSVP', 'Salami ledger', 'Seating layout']

/** `/welcome` (and `/new` with the questionnaire open). */
export default function Landing({ startOpen = false }: { startOpen?: boolean }) {
  const navigate = useNavigate()
  const saved = listSaved()
  const [setup, setSetup] = useState(startOpen)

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

      <main className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-6 px-4 pb-10 pt-6 md:px-8 lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-[1.15fr_1fr] lg:gap-12">
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring}
          className="glass relative rounded-[2rem] p-6 pt-24 md:p-10 md:pt-10"
        >
          {/* Companion peeks over the card on phones; sits beside it on desktop */}
          <ShaadiCompanion
            state="idle"
            size={112}
            eager
            say="Salam! Have a look around first. No sign-up."
            bubble="right"
            className="absolute -top-10 left-5 md:static md:mb-6"
          />
          <p className="eyebrow text-maroon">Shaadi Planner</p>
          <h1 className="display mt-2 text-[clamp(2.4rem,7vw,4.25rem)] font-semibold text-maroon">
            Plan the whole shaadi from one phone.
          </h1>
          <p className="mt-4 max-w-[36rem] text-lg leading-relaxed text-ink/80">
            Countdowns, budget and gold, WhatsApp invites with RSVPs, salami at the gate, and a seating layout for the roof.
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
              Plan your shaadi
            </button>
            <Link to={`/w/${DEMO_TOKEN}`} className="tap btn-glass min-h-14 bg-white text-lg ring-1 ring-maroon/20">
              See demo wedding
            </Link>
          </div>

          {saved.length > 1 && (
            <ul className="mt-5 space-y-2">
              {saved.slice(1).map((w) => (
                <li key={w.token}>
                  <Link to={`/w/${w.token}`} className="tap inline-flex min-h-11 items-center font-semibold text-maroon underline underline-offset-4">
                    Continue planning {w.names}
                  </Link>
                </li>
              ))}
            </ul>
          )}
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
    </div>
  )
}
