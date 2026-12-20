import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useAnimationControls, useReducedMotion, type TargetAndTransition } from 'motion/react'
import ActionIcon, { type ActionKind } from './ActionIcon'
import ShaadiCompanion from './ShaadiCompanion'
import { useGuide } from './Guide'
import { pkr } from '../lib/format'
import { spring } from '../lib/motion'
import { addQuick, buildReceiptPng, chipCategory, chipLabel, CHIPS, quickLabel, receiptText, type ChipId, type Receipt } from '../lib/quick'
import { useBudgetActions } from '../lib/useBudgetActions'
import { useWeddingData } from '../pages/WeddingShell'

const MAX_DIGITS = 9
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'back']

/**
 * Quick expense panel. Opened by the centre + in the phone tab bar, the side bar's "Quick Expenses",
 * or (on desktop) the floating + in the bottom-right corner, which turns into ×.
 */
export default function QuickExpense({ open, onOpenChange, fab }: { open: boolean; onOpenChange: (open: boolean) => void; fab: boolean }) {
  const [session, setSession] = useState(0) // fresh form each time it opens
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  useEffect(() => {
    if (open) setSession((n) => n + 1)
  }, [open])

  // Escape closes; the page behind doesn't scroll while it's open
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  return createPortal(
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="scrim"
            className="fixed inset-0 z-[54] bg-ink/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={close}
          />
        )}
        {open && <Panel key={`panel-${session}`} onClose={close} />}
      </AnimatePresence>

      {fab && (
        <motion.button
          type="button"
          aria-label={open ? 'Close quick expense' : 'Quick expense'}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => onOpenChange(!open)}
          whileTap={{ scale: 0.9 }}
          transition={spring}
          className={`quick-fab fixed hidden size-14 items-center justify-center rounded-full bg-maroon text-ivory shadow-[0_10px_28px_rgb(122_31_43/0.45),inset_0_0_0_1px_rgb(255_255_255/0.18)] lg:flex ${
            open ? 'z-[56]' : 'z-[45]'
          }`}
        >
          <motion.svg width="26" height="26" viewBox="0 0 26 26" aria-hidden animate={{ rotate: open ? 135 : 0 }} transition={{ type: 'spring', bounce: 0.25, duration: 0.45 }}>
            <path d="M13 4v18M4 13h18" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          </motion.svg>
        </motion.button>
      )}
    </>,
    document.body,
  )
}

type Saved = { receipt: Receipt; id: string }

function Panel({ onClose }: { onClose: () => void }) {
  const { token, data } = useWeddingData()
  const actions = useBudgetActions()
  const who = useGuide()
  const reduce = useReducedMotion()
  const amountRef = useRef<HTMLInputElement>(null)
  const [digits, setDigits] = useState('')
  const [chip, setChip] = useState<ChipId | null>(null)
  const [note, setNote] = useState('')
  const [eventId, setEventId] = useState<string | null>(null)
  const [more, setMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const [saved, setSaved] = useState<Saved | null>(null)

  const amount = digits ? Number(digits) : 0
  const canSave = amount > 0 && chip !== null && !saving
  const events = useMemo(
    () => [...data.events].sort((a, b) => (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity)),
    [data.events],
  )

  useEffect(() => {
    amountRef.current?.focus({ preventScroll: true })
  }, [])

  const press = (k: string) => {
    setError(false)
    setDigits((d) => {
      if (k === 'back') return d.slice(0, -1)
      const next = (d + k).replace(/^0+/, '')
      return next.length > MAX_DIGITS ? d : next
    })
  }

  async function save() {
    if (!canSave || chip === null) return
    setSaving(true)
    setError(false)
    try {
      const item = await actions.saveItem({
        category: chipCategory(chip, data.wedding.side),
        label: quickLabel(chip, note),
        event_id: eventId,
        planned: amount,
        spent: amount,
        gold_tola: null,
      })
      addQuick(token, { id: item.id, chip, at: Date.now() })
      setSaved({
        id: item.id,
        receipt: {
          amount,
          chip,
          note,
          eventName: events.find((e) => e.id === eventId)?.name ?? null,
          couple: data.wedding.couple_names,
          at: new Date(),
          who,
        },
      })
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <motion.section
      role="dialog"
      aria-modal="true"
      aria-label={saved ? 'Expense saved' : 'Log an expense'}
      className="quick-panel glass fixed z-[55] flex flex-col overflow-hidden rounded-[2rem]"
      style={{ transformOrigin: 'bottom right' }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, y: 24 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5, y: 24 }}
      transition={{ type: 'spring', bounce: 0.18, duration: 0.45 }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {saved ? (
          <motion.div key="done" className="flex min-h-0 flex-1 flex-col" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ReceiptView
              saved={saved}
              onAnother={() => {
                setSaved(null)
                setDigits('')
                setChip(null)
                setNote('')
                setEventId(null)
                setMore(false)
                requestAnimationFrame(() => amountRef.current?.focus({ preventScroll: true }))
              }}
              onDone={onClose}
            />
          </motion.div>
        ) : (
          <motion.form
            key="form"
            className="flex min-h-0 flex-1 flex-col"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 pt-4 md:px-5">
              <p className="eyebrow text-maroon">Quick expense</p>

              {/* Amount: typing works on a laptop; phones use the keypad (no system keyboard) */}
              <label className="mt-1 flex items-baseline gap-2 rounded-3xl bg-white/90 px-4 py-2 ring-1 ring-ink/10 focus-within:ring-2 focus-within:ring-maroon">
                <span className="text-xl font-semibold text-ink/55">Rs</span>
                <input
                  ref={amountRef}
                  value={digits ? Number(digits).toLocaleString('en-US') : ''}
                  onChange={(e) => {
                    setError(false)
                    setDigits(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS))
                  }}
                  inputMode="none"
                  autoComplete="off"
                  placeholder="0"
                  aria-label="Amount in rupees"
                  className="tabular min-w-0 flex-1 bg-transparent text-[2.4rem] font-bold leading-tight tracking-tight text-ink outline-none placeholder:text-ink/25"
                />
              </label>

              <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label="Amount keypad">
                {KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    aria-label={k === 'back' ? 'Delete last digit' : k}
                    className="tap flex h-12 items-center justify-center rounded-2xl bg-white/80 text-xl font-semibold text-ink ring-1 ring-ink/5 active:bg-white"
                  >
                    {k === 'back' ? (
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
                        <path d="M9 5h11v14H9l-6-7z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
                        <path d="m12 9 5 6m0-6-5 6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                      </svg>
                    ) : (
                      k
                    )}
                  </button>
                ))}
              </div>

              <p className="mb-1.5 mt-4 text-sm font-semibold text-ink/75">What was it for?</p>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Category">
                {CHIPS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={chip === c.id}
                    onClick={() => {
                      setChip(c.id)
                      setError(false)
                    }}
                    className={`tap flex min-h-[3.75rem] flex-col items-center justify-center gap-0.5 rounded-2xl text-[0.8rem] font-semibold transition-colors ${
                      chip === c.id ? 'bg-maroon text-ivory shadow-md shadow-maroon/25' : 'bg-white/80 text-ink ring-1 ring-ink/5'
                    }`}
                  >
                    <ChipIcon id={c.id} active={chip === c.id} />
                    {c.label}
                  </button>
                ))}
              </div>

              {!more ? (
                <button type="button" onClick={() => setMore(true)} className="tap mt-3 inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-sm font-semibold text-maroon">
                  <span aria-hidden className="text-lg leading-none">+</span> Add a note or function
                </button>
              ) : (
                <div className="mt-3 space-y-3">
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={80}
                    placeholder="Note (optional), e.g. Petrol to Lahore"
                    aria-label="Note"
                    className="field min-h-12 w-full px-4 text-base outline-none placeholder:text-ink/40"
                  />
                  {events.length > 0 && (
                    <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:-mx-5 md:px-5" role="radiogroup" aria-label="Function">
                      {[{ id: null as string | null, name: 'General' }, ...events].map((e) => (
                        <button
                          key={e.id ?? 'general'}
                          type="button"
                          role="radio"
                          aria-checked={eventId === e.id}
                          onClick={() => setEventId(e.id)}
                          className={`tap min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${
                            eventId === e.id ? 'bg-gold text-ink' : 'bg-white/80 text-ink/80 ring-1 ring-ink/5'
                          }`}
                        >
                          {e.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-ink/5 bg-ivory/70 px-4 pb-4 pt-3 md:px-5">
              {error && <p className="mb-2 text-sm font-semibold text-maroon">That didn’t save. Check your internet and try again.</p>}
              <button type="submit" disabled={!canSave} className="tap btn-primary min-h-14 w-full text-lg">
                <ActionIcon kind="save" size={22} />
                {saving ? 'Saving…' : amount > 0 ? `Save ${pkr(amount)}` : 'Save'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.section>
  )
}

/* ---------- After saving: the guide celebrates, receipt + share ---------- */

function ReceiptView({ saved, onAnother, onDone }: { saved: Saved; onAnother: () => void; onDone: () => void }) {
  const { receipt } = saved
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [options, setOptions] = useState(false)
  const [copied, setCopied] = useState(false)
  const plane = useAnimationControls()
  const reduce = useReducedMotion()
  const optsRef = useRef<HTMLDivElement>(null)
  const text = receiptText(receipt)

  // Build the PNG straight away, so tapping Share opens the share sheet instantly
  useEffect(() => {
    let live = true
    let made: string | null = null
    buildReceiptPng(receipt)
      .then((f) => {
        if (!live) return
        made = URL.createObjectURL(f)
        setFile(f)
        setUrl(made)
      })
      .catch(() => {})
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [receipt])

  const fly = async () => {
    if (reduce) return
    await plane.start({ x: 260, y: -320, rotate: -18, scale: 0.6, opacity: 0, transition: { duration: 0.55, ease: [0.4, 0, 0.9, 0.6] } })
    plane.set({ x: -40, y: 30, rotate: 0, scale: 0.6, opacity: 0 })
    await plane.start({ x: 0, y: 0, scale: 1, opacity: 1, transition: { type: 'spring', bounce: 0.2, duration: 0.5 } })
  }

  const share = async () => {
    fly()
    const phone = window.matchMedia('(pointer: coarse)').matches
    if (phone && file && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Shaadi expense', text })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    // Desktop, or no file sharing here: show the other ways to send it
    setOptions(true)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('Copy this:', text)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 pt-4 md:px-5">
        <ShaadiCompanion state="celebrate" burstKey={saved.id} size={60} eager bubble="right" say={`Logged! ${pkr(receipt.amount)} for ${chipLabel(receipt.chip)}.`} />

        {/* Receipt card, same look as the shared image */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.12 }}
          className="receipt relative mt-4 rounded-t-[1.5rem] bg-ivory px-5 pb-6 pt-4 text-center shadow-[0_12px_30px_rgb(46_58_70/0.18)]"
        >
          <p className="eyebrow text-[#9A7A2E]">Expense logged</p>
          <p className="display tabular mt-1 text-[2.6rem] font-semibold text-maroon">{pkr(receipt.amount)}</p>
          <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-gold/25 px-3 py-1 text-sm font-semibold text-ink ring-1 ring-gold/60">
            <ChipIcon id={receipt.chip} active={false} small />
            {chipLabel(receipt.chip)}
          </span>
          <dl className="mt-4 space-y-1.5 border-t-2 border-dashed border-ink/15 pt-3 text-left text-sm">
            <ReceiptRow k="Function" v={receipt.eventName ?? 'General'} />
            {receipt.note.trim() && <ReceiptRow k="Note" v={receipt.note.trim()} />}
            <ReceiptRow k="When" v={receipt.at.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} />
          </dl>
          <p className="display mt-3 truncate text-lg font-semibold italic text-maroon">{receipt.couple}’s shaadi</p>
        </motion.div>

        <AnimatePresence initial={false}>
          {options && (
            <motion.div
              key="opts"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={spring}
              onAnimationComplete={() => optsRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })}
              className="overflow-hidden"
              ref={optsRef}
            >
              <div className="grid grid-cols-2 gap-2 pt-4">
                <ShareLink href={`https://wa.me/?text=${encodeURIComponent(text)}`} label="WhatsApp" icon="whatsapp" tone="bg-[#128C7E] text-white" />
                <ShareLink href={`mailto:?subject=${encodeURIComponent(`Shaadi expense: ${pkr(receipt.amount)}`)}&body=${encodeURIComponent(text)}`} label="Email" icon="share" />
                <button type="button" onClick={copy} className="tap inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-white/90 font-semibold text-ink ring-1 ring-ink/10">
                  <ActionIcon kind="share" size={18} />
                  {copied ? 'Copied ✓' : 'Copy'}
                </button>
                {url ? (
                  <a href={url} download={file?.name} className="tap inline-flex min-h-12 items-center justify-center rounded-full bg-white/90 font-semibold text-ink ring-1 ring-ink/10">
                    Download image
                  </a>
                ) : (
                  <span className="inline-flex min-h-12 items-center justify-center rounded-full bg-white/60 font-semibold text-ink/50">Preparing…</span>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="shrink-0 space-y-2 border-t border-ink/5 bg-ivory/70 px-4 pb-4 pt-3 md:px-5">
        <button type="button" onClick={share} className="tap btn-primary min-h-14 w-full text-lg">
          <motion.svg animate={plane} width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M21.5 2.5 10.5 13.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M21.5 2.5 14.5 21.5l-4-8-8-4z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill="rgb(251 246 238 / 0.15)" />
          </motion.svg>
          Share receipt
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onAnother} className="tap min-h-12 flex-1 rounded-full bg-white/90 font-semibold text-maroon ring-1 ring-maroon/15">
            Log another
          </button>
          <button type="button" onClick={onDone} className="tap min-h-12 flex-1 rounded-full font-semibold text-ink/80">
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

function ReceiptRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-ink/60">{k}</dt>
      <dd className="truncate font-semibold text-ink">{v}</dd>
    </div>
  )
}

function ShareLink({ href, label, icon, tone = 'bg-white/90 text-ink ring-1 ring-ink/10' }: { href: string; label: string; icon: ActionKind; tone?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`tap inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full font-semibold ${tone}`}>
      <ActionIcon kind={icon} size={18} />
      {label}
    </a>
  )
}

/* ---------- Animated category icons ---------- */

const ICONS: Record<ChipId, ReactNode> = {
  fuel: (
    <>
      <path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3.5 20h12M7 8h5" />
      <path d="M14 10h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5L18 6" />
    </>
  ),
  gifts: (
    <>
      <path d="M4 11h16v9H4zM12 11v9" />
      <path className="lid" d="M3 7.5h18V11H3zM12 7.5C10.5 4 7 4 7.5 6.2 8 7.5 12 7.5 12 7.5zm0 0c1.5-3.5 5-3.5 4.5-1.3C16 7.5 12 7.5 12 7.5z" />
    </>
  ),
  food: (
    <>
      <path d="M3 13h18a9 9 0 0 1-18 0zM2 13h20" />
      <path className="steam" d="M9 9c-1-1.2 1-2 0-3.5M13 9c-1-1.2 1-2 0-3.5" />
    </>
  ),
  clothes: <path d="M9 3h6l1.5 2L21 7l-2 4-2.5-1V21h-9V10L5 11 3 7l4.5-2z" />,
  jewellery: (
    <>
      <circle cx="12" cy="15" r="5.5" />
      <path d="m9.5 9.5-1.5-3 2-2.5h4l2 2.5-1.5 3" />
      <path className="spark" d="M19.5 3v3M18 4.5h3" />
    </>
  ),
  decor: (
    <>
      <path d="M2 5c5 5 15 5 20 0" />
      <path className="spark" d="M6 8.5v2M12 10v2M18 8.5v2" />
      <circle cx="6" cy="12.5" r="1.6" />
      <circle cx="12" cy="14" r="1.6" />
      <circle cx="18" cy="12.5" r="1.6" />
    </>
  ),
  transport: (
    <>
      <path d="M3 16v-4l2.2-5h13.6l2.2 5v4zM3 12h18" />
      <circle cx="7" cy="17" r="1.8" />
      <circle cx="17" cy="17" r="1.8" />
    </>
  ),
  venue: (
    <>
      <path d="M3 21h18M5 21V10l7-6 7 6v11" />
      <path d="M10 21v-5a2 2 0 0 1 4 0v5" />
    </>
  ),
  other: (
    <>
      <circle cx="5.5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18.5" cy="12" r="1.4" />
    </>
  ),
}

// Each icon gets its own little move when picked
const POP: Record<ChipId, TargetAndTransition> = {
  fuel: { rotate: [0, -12, 8, 0], scale: [1, 1.2, 1] },
  gifts: { y: [0, -4, 0], scale: [1, 1.18, 1] },
  food: { scale: [1, 1.22, 1], y: [0, -2, 0] },
  clothes: { rotate: [0, 10, -8, 0], scale: [1, 1.15, 1] },
  jewellery: { rotate: [0, 20, 0], scale: [1, 1.25, 1] },
  decor: { scale: [1, 1.2, 1], rotate: [0, -6, 6, 0] },
  transport: { x: [0, 5, -2, 0], scale: [1, 1.12, 1] },
  venue: { y: [0, -5, 0], scale: [1, 1.15, 1] },
  other: { scale: [1, 1.3, 1] },
}

export function ChipIcon({ id, active, small }: { id: ChipId; active: boolean; small?: boolean }) {
  const reduce = useReducedMotion()
  const s = small ? 16 : 24
  return (
    <motion.svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`chip-icon ${active ? 'is-active' : ''} ${active ? '' : 'text-maroon'}`}
      animate={active && !reduce ? POP[id] : { rotate: 0, scale: 1, x: 0, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      {ICONS[id]}
    </motion.svg>
  )
}
