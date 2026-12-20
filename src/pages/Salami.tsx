import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { format } from 'date-fns'
import MoneyInput from '../components/MoneyInput'
import Sheet from '../components/Sheet'
import ShaadiCompanion from '../components/ShaadiCompanion'
import Toast, { useToast, type ToastMsg } from '../components/Toast'
import { num, pkr } from '../lib/format'
import { waLink } from '../lib/invite'
import { spring } from '../lib/motion'
import { byEvent, csvFilename, defaultEventId, downloadCsv, GENERAL, RELATIONS, salamiCsv, salamiSummary } from '../lib/salami'
import type { Salami as SalamiEntry, WeddingEvent } from '../lib/types'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useSalamiActions } from '../lib/useSalamiActions'
import { useWeddingData } from './WeddingShell'

type View = 'gate' | 'ledger'
type SetToast = (t: ToastMsg) => void
const SORRY: ToastMsg = { state: 'reassuring', text: 'That didn’t save. Check your internet and try again.' }
const MAX_DIGITS = 9 // up to Rs 999,999,999
const BIG_GIFT = 25_000 // a gift this big gets a surprised guide
const QUICK = [1000, 2000, 5000, 10000]
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

export default function Salami() {
  const { data } = useWeddingData()
  const wide = useMediaQuery('(min-width: 1024px)')
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'ledger' ? 'ledger' : 'gate'
  const [toast, setToast] = useToast()
  const [editing, setEditing] = useState<SalamiEntry | null>(null)
  const sorted = useMemo(() => [...data.events].sort((a, b) => a.sort - b.sort), [data.events])

  const gate = <GatePanel events={sorted} onEdit={setEditing} keysEnabled={!editing} setToast={setToast} />
  const ledger = <LedgerPanel events={sorted} onEdit={setEditing} />

  return (
    <main className="space-y-5 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-gold [text-shadow:0_1px_6px_rgb(46_58_70/0.7)]">{data.wedding.couple_names}</p>
          <h1 className="display text-[clamp(2.25rem,7vw,3.5rem)] font-semibold text-ivory [text-shadow:0_2px_16px_rgb(46_58_70/0.6)]">Salami</h1>
        </div>
        {!wide && (
          <div role="tablist" aria-label="Gate keypad or ledger" className="glass-dark flex rounded-full p-1">
            {(['gate', 'ledger'] as View[]).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setParams(v === 'ledger' ? { view: 'ledger' } : {}, { replace: true })}
                className={`tap relative min-h-11 rounded-full px-5 font-semibold ${view === v ? 'text-ink' : 'text-ivory/90'}`}
              >
                {view === v && <motion.span layoutId="salami-seg" transition={spring} className="absolute inset-0 rounded-full bg-ivory/95" />}
                <span className="relative">{v === 'gate' ? 'At the gate' : `Ledger · ${data.salami.length}`}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <TotalCard />

      {wide ? (
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-5">{gate}</div>
          <div className="col-span-7">{ledger}</div>
        </div>
      ) : view === 'gate' ? (
        gate
      ) : (
        ledger
      )}

      <EditSheet entry={editing} events={sorted} onClose={() => setEditing(null)} setToast={setToast} />
      <Toast toast={toast} />
    </main>
  )
}

/* ------------------------------------------------------------------ */
/* Running total                                                        */
/* ------------------------------------------------------------------ */

function TotalCard() {
  const { data } = useWeddingData()
  const reduce = useReducedMotion()
  const total = data.salami_total
  const count = data.salami.length
  return (
    <section className="glass-maroon flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[2rem] px-5 py-4 text-ivory md:px-6" aria-label="Salami total">
      <div className="min-w-0">
        <p className="eyebrow text-gold-light">Collected so far</p>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={total}
            aria-live="polite"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={spring}
            className="tabular text-[clamp(1.9rem,8vw,2.75rem)] font-bold leading-tight tracking-tight"
          >
            {pkr(total)}
          </motion.p>
        </AnimatePresence>
      </div>
      <p className="tabular text-ivory/85">
        from <span className="font-semibold text-ivory">{num(count)}</span> {count === 1 ? 'person' : 'people'}
      </p>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Gate: fast entry                                                     */
/* ------------------------------------------------------------------ */

function GatePanel({ events, onEdit, keysEnabled, setToast }: { events: WeddingEvent[]; onEdit: (s: SalamiEntry) => void; keysEnabled: boolean; setToast: SetToast }) {
  const { data } = useWeddingData()
  const actions = useSalamiActions()
  const listId = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const [eventId, setEventId] = useState<string | null>(() => defaultEventId(data.events))
  const [name, setName] = useState('')
  const [digits, setDigits] = useState('')
  const [relation, setRelation] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [mine, setMine] = useState<string[]>([]) // ids saved from this keypad, newest first
  const [cheer, setCheer] = useState<{ n: number; text: string; big: boolean } | null>(null)

  const amount = digits ? Number(digits) : 0
  const canSave = name.trim() !== '' && amount > 0 && !saving

  useEffect(() => {
    if (!cheer) return
    const id = setTimeout(() => setCheer(null), 2800)
    return () => clearTimeout(id)
  }, [cheer])

  const press = useCallback((k: string) => {
    setDigits((d) => {
      if (k === 'back') return d.slice(0, -1)
      if (k === 'clear') return ''
      const next = (d + k).replace(/^0+/, '')
      return next.length > MAX_DIGITS ? d : next
    })
  }, [])

  const save = useCallback(async () => {
    if (!canSave) return
    setSaving(true)
    const giver = name.trim()
    try {
      const saved = await actions.save({ giver_name: giver, amount, relation, event_id: eventId, note: null })
      setMine((m) => [saved.id, ...m].slice(0, 3))
      setCheer((c) => ({ n: (c?.n ?? 0) + 1, big: amount >= BIG_GIFT, text: amount >= BIG_GIFT ? `Wah! ${pkr(amount)} from ${giver}. So generous!` : `${pkr(amount)} from ${giver}. Shukriya!` }))
      setName('')
      setDigits('')
      setRelation(null)
      nameRef.current?.focus({ preventScroll: true })
    } catch {
      setToast(SORRY)
    } finally {
      setSaving(false)
    }
  }, [canSave, name, amount, relation, eventId, actions, setToast])

  // A laptop at the gate: type digits anywhere, Backspace to fix, Enter to save
  useEffect(() => {
    if (!keysEnabled) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') press('back')
      else if (e.key === 'Enter' && canSave) save()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keysEnabled, press, save, canSave])

  const before = useMemo(() => {
    const k = norm(name)
    return k ? data.salami.filter((s) => norm(s.giver_name) === k) : []
  }, [name, data.salami])
  const recent = mine.map((id) => data.salami.find((s) => s.id === id)).filter((s): s is SalamiEntry => !!s)
  const eventName = (id: string | null) => (id ? events.find((e) => e.id === id)?.name ?? 'Function' : GENERAL)

  const say = cheer?.text ?? (data.salami.length === 0 ? 'Type a name, tap the amount, save. That’s all.' : 'Who’s next at the gate?')

  return (
    <Panel>
      <ShaadiCompanion state={cheer ? (cheer.big ? 'surprised' : 'celebrate') : 'wave'} burstKey={cheer?.n} size={56} eager bubble="right" say={say} />

      <p className="mb-2 mt-5 text-sm font-semibold text-ink/75">Collecting at</p>
      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:-mx-6 md:px-6">
        {events.map((e) => (
          <Pill key={e.id} on={eventId === e.id} onClick={() => setEventId(e.id)}>
            {e.name}
          </Pill>
        ))}
        <Pill on={eventId === null} onClick={() => setEventId(null)}>
          {GENERAL}
        </Pill>
      </div>

      <label className="mt-4 block">
        <span className="sr-only">Who gave it?</span>
        <input
          ref={nameRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (canSave) save()
            else e.currentTarget.blur() // hide the phone keyboard so the keypad is in view
          }}
          list={listId}
          placeholder="Who gave it?"
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          maxLength={120}
          className="field min-h-16 w-full px-5 text-xl font-semibold outline-none placeholder:font-normal placeholder:text-ink/40"
        />
      </label>
      <datalist id={listId}>
        {data.guests.map((g) => (
          <option key={g.id} value={g.name} />
        ))}
      </datalist>
      {before.length > 0 && (
        <p className="mt-2 px-1 text-sm text-ink/70">
          Already gave {before.map((s) => `${pkr(s.amount)} (${eventName(s.event_id)})`).join(', ')}. You can still add another.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Relation (optional)">
        {RELATIONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={relation === r}
            onClick={() => setRelation((cur) => (cur === r ? null : r))}
            className={`tap min-h-11 rounded-full px-3.5 text-sm font-semibold ${relation === r ? 'bg-ink text-ivory' : 'bg-ink/[0.06] text-ink/75'}`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* Amount */}
      <div className="mt-4 flex min-h-16 items-baseline justify-between gap-3 rounded-3xl bg-white px-5 py-3 ring-1 ring-ink/10" aria-live="polite">
        <span className="text-lg font-semibold text-ink/45">Rs</span>
        <span className={`tabular min-w-0 truncate text-[2.25rem] font-bold leading-none tracking-tight ${amount ? 'text-ink' : 'text-ink/25'}`}>
          {amount ? num(amount) : '0'}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {QUICK.map((q) => (
          <button key={q} type="button" onClick={() => setDigits(String(q))} className="tap min-h-11 rounded-full bg-gold/25 text-sm font-semibold tabular-nums text-ink">
            {num(q)}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Amount keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'back'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              nameRef.current?.blur() // put the phone keyboard away so the keypad stays in view
              press(k)
            }}
            onContextMenu={(e) => {
              if (k !== 'back') return
              e.preventDefault()
              press('clear') // long-press backspace clears
            }}
            aria-label={k === 'back' ? 'Delete last digit' : k}
            className="tap min-h-[3.25rem] select-none rounded-2xl bg-white text-2xl font-semibold tabular-nums text-ink shadow-[0_1px_2px_rgb(46_58_70/0.08)] ring-1 ring-ink/5 active:bg-ink/[0.04] md:min-h-14"
          >
            {k === 'back' ? (
              <svg viewBox="0 0 24 24" className="mx-auto size-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M21 5H9l-6 7 6 7h12z" />
                <path d="m12 9 6 6M18 9l-6 6" />
              </svg>
            ) : (
              k
            )}
          </button>
        ))}
      </div>

      <button type="button" onClick={save} disabled={!canSave} className="tap btn-primary mt-4 min-h-14 w-full text-lg">
        {saving ? 'Saving…' : amount ? `Save ${pkr(amount)}` : 'Save'}
      </button>

      {recent.length > 0 && (
        <div className="mt-5">
          <p className="eyebrow px-1 text-ink/65">Just added</p>
          <ul className="mt-2 divide-y divide-ink/5 overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5">
            <AnimatePresence initial={false}>
              {recent.map((s) => (
                <motion.li key={s.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
                  <EntryRow entry={s} eventName={eventName(s.event_id)} onClick={() => onEdit(s)} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <p className="mt-2 px-1 text-xs text-ink/60">Made a mistake? Tap an entry to fix it.</p>
        </div>
      )}
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* Ledger                                                               */
/* ------------------------------------------------------------------ */

function LedgerPanel({ events, onEdit }: { events: WeddingEvent[]; onEdit: (s: SalamiEntry) => void }) {
  const { data } = useWeddingData()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<string>('all') // 'all' | event id | 'general'
  const groups = useMemo(() => byEvent(data.salami, events), [data.salami, events])
  const names = useMemo(() => new Map(events.map((e) => [e.id, e.name])), [events])

  const shown = useMemo(() => {
    const k = norm(q)
    return data.salami
      .filter((s) => (filter === 'all' ? true : filter === 'general' ? !s.event_id : s.event_id === filter))
      .filter((s) => !k || norm(s.giver_name).includes(k) || norm(s.relation ?? '').includes(k) || norm(s.note ?? '').includes(k))
      .sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at))
  }, [data.salami, q, filter])
  const shownTotal = shown.reduce((t, s) => t + (Number(s.amount) || 0), 0)

  const exportCsv = () => downloadCsv(csvFilename(data.wedding.couple_names), salamiCsv(data.salami, events))
  const share = waLink(salamiSummary(data.wedding.couple_names, data.salami, events))
  const empty = data.salami.length === 0

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={exportCsv} disabled={empty} className="tap inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 font-semibold text-ink ring-1 ring-ink/10 disabled:opacity-40">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3" />
          </svg>
          Export CSV
        </button>
        <a
          href={empty ? undefined : share}
          target="_blank"
          rel="noreferrer"
          aria-disabled={empty}
          className={`tap inline-flex min-h-11 items-center gap-2 rounded-full bg-[#1F7A4D] px-4 font-semibold text-white ${empty ? 'pointer-events-none opacity-40' : ''}`}
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.6 11.6 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
          </svg>
          Share summary
        </a>
      </div>

      <label className="mt-4 block">
        <span className="sr-only">Search salami</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name or relation"
          className="field min-h-12 w-full px-4 outline-none placeholder:text-ink/45"
        />
      </label>

      {groups.length > 0 && (
        <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 md:-mx-6 md:px-6">
          <Pill on={filter === 'all'} onClick={() => setFilter('all')}>
            All
          </Pill>
          {groups.map((g) => {
            const key = g.id ?? 'general'
            return (
              <Pill key={key} on={filter === key} onClick={() => setFilter(key)}>
                {g.name} <span className={`tabular font-normal ${filter === key ? 'text-ivory/80' : 'text-ink/60'}`}>· {pkr(g.total)}</span>
              </Pill>
            )
          })}
        </div>
      )}

      {empty ? (
        <div className="flex flex-col items-center py-10 text-center">
          <ShaadiCompanion state="curious" size={96} bubble="bottom" say="No salami yet. When the first envelope arrives, the gate keypad is ready." />
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-center">
          <ShaadiCompanion state="curious" size={80} bubble="bottom" say={q ? `No one called “${q.trim()}” here yet.` : 'Nothing for this function yet.'} />
        </div>
      ) : (
        <>
          <p className="tabular mt-4 px-1 text-sm text-ink/70">
            {num(shown.length)} {shown.length === 1 ? 'entry' : 'entries'} · <span className="font-semibold text-ink">{pkr(shownTotal)}</span>
          </p>
          <ul className="mt-2 divide-y divide-ink/5 overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5">
            {shown.map((s) => (
              <li key={s.id}>
                <EntryRow entry={s} eventName={s.event_id ? names.get(s.event_id) ?? 'Function' : GENERAL} onClick={() => onEdit(s)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  )
}

function EntryRow({ entry, eventName, onClick }: { entry: SalamiEntry; eventName: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="tap flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-ink/[0.02]">
      <span className="min-w-0">
        <span className="block truncate font-semibold">{entry.giver_name}</span>
        <span className="mt-0.5 block truncate text-xs text-ink/65">
          {[entry.relation, eventName, format(new Date(entry.received_at), 'd MMM, h:mm a')].filter(Boolean).join(' · ')}
        </span>
        {entry.note && <span className="mt-0.5 block truncate text-xs italic text-ink/60">{entry.note}</span>}
      </span>
      <span className="tabular shrink-0 font-bold">{pkr(entry.amount)}</span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Edit sheet                                                           */
/* ------------------------------------------------------------------ */

function EditSheet({ entry, events, onClose, setToast }: { entry: SalamiEntry | null; events: WeddingEvent[]; onClose: () => void; setToast: SetToast }) {
  return (
    <Sheet open={!!entry} onClose={onClose} label="Edit salami entry">
      {entry && <EditForm key={entry.id} entry={entry} events={events} onClose={onClose} setToast={setToast} />}
    </Sheet>
  )
}

function EditForm({ entry, events, onClose, setToast }: { entry: SalamiEntry; events: WeddingEvent[]; onClose: () => void; setToast: SetToast }) {
  const actions = useSalamiActions()
  const [name, setName] = useState(entry.giver_name)
  const [amount, setAmount] = useState<number | null>(Number(entry.amount) || null)
  const [relation, setRelation] = useState(entry.relation ?? '')
  const [eventId, setEventId] = useState<string | null>(entry.event_id)
  const [note, setNote] = useState(entry.note ?? '')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)

  async function save() {
    setSaving(true)
    try {
      await actions.save({
        id: entry.id,
        giver_name: name.trim(),
        amount: amount ?? 0,
        relation: relation.trim() || null,
        event_id: eventId,
        note: note.trim() || null,
      })
      onClose()
      setToast({ state: 'celebrating', text: 'Entry updated.' })
    } catch {
      setToast(SORRY)
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!confirm) return setConfirm(true)
    try {
      await actions.remove(entry.id)
      onClose()
      setToast({ state: 'idle', text: 'Entry removed.' })
    } catch {
      setToast(SORRY)
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-2 md:pt-6">
        <ShaadiCompanion state="thinking" size={56} bubble="right" say={`Logged ${format(new Date(entry.received_at), 'd MMM, h:mm a')}. Fix anything that looks off.`} />
        <h2 className="display mt-4 text-3xl font-semibold text-maroon">Edit entry</h2>

        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="field min-h-14 w-full px-4 text-lg outline-none" />
        </Field>
        <div className="mt-5">
          <MoneyInput label="Amount" value={amount} onChange={setAmount} />
        </div>
        <Field label="Relation (optional)">
          <input value={relation} onChange={(e) => setRelation(e.target.value)} maxLength={60} placeholder="e.g. Mamu, neighbour" className="field min-h-12 w-full px-4 outline-none placeholder:text-ink/40" />
        </Field>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {RELATIONS.map((r) => (
            <button key={r} type="button" onClick={() => setRelation(r)} className="tap min-h-11 rounded-full bg-ink/[0.06] px-3.5 text-sm font-semibold text-ink/75">
              {r}
            </button>
          ))}
        </div>

        <p className="mb-2 mt-5 text-sm font-semibold text-ink/75">Function</p>
        <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 pb-1">
          {events.map((e) => (
            <Pill key={e.id} on={eventId === e.id} onClick={() => setEventId(e.id)}>
              {e.name}
            </Pill>
          ))}
          <Pill on={eventId === null} onClick={() => setEventId(null)}>
            {GENERAL}
          </Pill>
        </div>

        <Field label="Note (optional)">
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. Sent with Bilal Bhai" className="field min-h-12 w-full px-4 outline-none placeholder:text-ink/40" />
        </Field>

        <button type="button" onClick={remove} className={`tap mt-6 min-h-12 w-full rounded-full font-semibold ${confirm ? 'bg-maroon text-ivory' : 'text-maroon'}`}>
          {confirm ? 'Tap again to delete this entry' : 'Delete entry'}
        </button>
      </div>
      <div className="shrink-0 border-t border-ink/5 px-6 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">
        <button type="button" onClick={save} disabled={saving || !name.trim() || !amount} className="tap btn-primary min-h-14 w-full text-lg">
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */

function Panel({ children }: { children: ReactNode }) {
  return <section className="surface rounded-[2rem] p-5 md:p-6">{children}</section>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mt-5 block space-y-2">
      <span className="block text-sm font-semibold text-ink/75">{label}</span>
      {children}
    </label>
  )
}

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`tap min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors ${on ? 'bg-maroon text-ivory' : 'bg-white text-ink ring-1 ring-ink/10'}`}
    >
      {children}
    </button>
  )
}
