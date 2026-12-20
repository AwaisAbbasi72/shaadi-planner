import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { format, formatDistanceToNowStrict } from 'date-fns'
import BudgetRing from '../components/BudgetRing'
import MoneyInput from '../components/MoneyInput'
import Sheet from '../components/Sheet'
import ActionIcon from '../components/ActionIcon'
import ShaadiCompanion from '../components/ShaadiCompanion'
import Toast, { useToast, type ToastMsg } from '../components/Toast'
import { ChipIcon } from '../components/QuickExpense'
import { readQuick, removeQuick, subscribeQuick } from '../lib/quick'
import { CATEGORIES, CATEGORY_LABELS, daysUntil, dueLabel, loanLeft, n, savingsPlan, totals } from '../lib/budget'
import { num, pkr } from '../lib/format'
import { spring } from '../lib/motion'
import type { BudgetItem, Loan } from '../lib/types'
import { useBudgetActions } from '../lib/useBudgetActions'
import { useNow } from '../lib/useNow'
import { useWeddingData } from './WeddingShell'

type View = 'budget' | 'loans'
type SetToast = (t: ToastMsg) => void
const SORRY: ToastMsg = { state: 'reassuring', text: 'That didn’t save. Check your internet and try again.' }

export default function Budget() {
  const { data } = useWeddingData()
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'loans' ? 'loans' : 'budget'
  const [toast, setToast] = useToast()

  return (
    <main className="space-y-5 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-gold [text-shadow:0_1px_6px_rgb(46_58_70/0.7)]">{data.wedding.couple_names}</p>
          <h1 className="display text-[clamp(2.25rem,7vw,3.5rem)] font-semibold text-ivory [text-shadow:0_2px_16px_rgb(46_58_70/0.6)]">
            {view === 'loans' ? 'Loans' : 'Budget & Gold'}
          </h1>
        </div>
        <div role="tablist" aria-label="Budget or loans" className="glass-dark flex rounded-full p-1">
          {(['budget', 'loans'] as View[]).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setParams(v === 'loans' ? { view: 'loans' } : {}, { replace: true })}
              className={`tap relative min-h-11 rounded-full px-5 font-semibold ${view === v ? 'text-ink' : 'text-ivory/90'}`}
            >
              {view === v && <motion.span layoutId="budget-seg" transition={spring} className="absolute inset-0 rounded-full bg-ivory/95" />}
              <span className="relative">{v === 'budget' ? 'Budget' : `Loans · ${data.loans.length}`}</span>
            </button>
          ))}
        </div>
      </div>

      {view === 'budget' && <RecentQuick setToast={setToast} />}
      {view === 'budget' ? <BudgetView setToast={setToast} /> : <LoansView setToast={setToast} />}
      <Toast toast={toast} />
    </main>
  )
}

/* ================================================================== */
/* Recent quick expenses (from the floating "+"), with Undo             */
/* ================================================================== */

function RecentQuick({ setToast }: { setToast: SetToast }) {
  const { token, data } = useWeddingData()
  const actions = useBudgetActions()
  const list = useSyncExternalStore(subscribeQuick, () => readQuick(token), () => [])
  const [busy, setBusy] = useState<string | null>(null)
  const now = useNow()
  const recent = list
    .map((q) => ({ q, item: data.budget_items.find((b) => b.id === q.id) }))
    .filter((x): x is { q: (typeof list)[number]; item: BudgetItem } => !!x.item)
    .slice(0, 5)
  if (recent.length === 0) return null

  const undo = async (id: string, label: string) => {
    setBusy(id)
    try {
      await actions.deleteItem(id)
      removeQuick(token, id)
      setToast({ state: 'relieved', text: `Undone. ${label} is off the budget.` })
    } catch {
      setToast(SORRY)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="surface rounded-[2rem] p-4 md:p-5" aria-labelledby="quick-title">
      <p id="quick-title" className="eyebrow px-1 text-ink/65">
        Recent quick expenses
      </p>
      <ul className="mt-1 divide-y divide-ink/5">
        <AnimatePresence initial={false}>
          {recent.map(({ q, item }) => (
            <motion.li
              key={q.id}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={spring}
              className="flex items-center gap-3 overflow-hidden py-2"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-maroon/10">
                <ChipIcon id={q.chip} active={false} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{item.label}</p>
                <p className="text-sm text-ink/60">
                  {formatDistanceToNowStrict(Math.min(q.at, now.getTime()), { addSuffix: true })}
                  {item.event_id ? ` · ${data.events.find((e) => e.id === item.event_id)?.name ?? ''}` : ''}
                </p>
              </div>
              <p className="tabular shrink-0 font-bold text-maroon">{pkr(item.spent)}</p>
              <button
                type="button"
                disabled={busy === q.id}
                onClick={() => undo(q.id, item.label)}
                className="tap min-h-11 shrink-0 rounded-full bg-ink/5 px-4 text-sm font-semibold text-ink disabled:opacity-50"
              >
                Undo
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  )
}

/* ================================================================== */
/* Budget                                                               */
/* ================================================================== */

type Sheets = { kind: 'item'; item: BudgetItem | null } | { kind: 'plan' } | { kind: 'gold' } | null

function BudgetView({ setToast }: { setToast: SetToast }) {
  const { data } = useWeddingData()
  const now = useNow()
  const { wedding, events, budget_items } = data
  const [group, setGroup] = useState<'category' | 'event'>('category')
  const [sheet, setSheet] = useState<Sheets>(null)

  const budget = n(wedding.total_budget)
  const { planned, spent } = totals(budget_items)
  const over = budget > 0 && planned > budget
  const plan = savingsPlan(wedding, events, now)
  const gold = budget_items.filter((b) => b.gold_tola != null)
  const goldTola = gold.reduce((s, b) => s + n(b.gold_tola), 0)
  const eventsById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events])

  const groups = useMemo(() => {
    const m = new Map<string, BudgetItem[]>()
    for (const b of budget_items) {
      const k = group === 'category' ? b.category : b.event_id ?? 'none'
      m.set(k, [...(m.get(k) ?? []), b])
    }
    const order =
      group === 'category'
        ? [...CATEGORIES]
        : [...[...events].sort((a, b) => a.sort - b.sort).map((e) => e.id), 'none']
    return order
      .filter((k) => m.has(k))
      .map((k) => ({
        key: k,
        title: group === 'category' ? CATEGORY_LABELS[k] ?? k : k === 'none' ? 'Whole shaadi' : eventsById.get(k)?.name ?? 'Function',
        items: m.get(k)!.sort((a, b) => n(b.planned) - n(a.planned)),
      }))
  }, [budget_items, group, events, eventsById])

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
      <div className="space-y-5 lg:col-span-5 lg:space-y-6">
        {/* Summary */}
        <Panel>
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow text-ink/65">Total budget</p>
            <EditButton onClick={() => setSheet({ kind: 'plan' })} label="Edit budget and savings" />
          </div>
          <div className="mt-3 flex items-center gap-4">
            <BudgetRing budget={budget} planned={planned} spent={spent} className="size-24 min-[400px]:size-28" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="tabular text-[1.6rem] font-bold leading-tight tracking-tight">{pkr(budget)}</p>
              <Line dot="bg-gold" label="Planned" value={pkr(planned)} />
              <Line dot="bg-maroon" label="Spent" value={pkr(spent)} />
              <Line label={over ? 'Over by' : 'Unplanned'} value={pkr(Math.abs(budget - planned))} strong={over} />
            </div>
          </div>
          {over && (
            <Note>
              <ShaadiCompanion
                state="reassuring"
                size={52}
                bubble="right"
                say={`Plans are ${pkr(planned - budget)} over budget. That’s normal at this stage; let’s trim a few things together.`}
              />
            </Note>
          )}
        </Panel>

        {/* Savings plan */}
        <Panel>
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow text-ink/65">Savings plan</p>
            <EditButton onClick={() => setSheet({ kind: 'plan' })} label="Edit income and savings" />
          </div>
          <Progress value={n(wedding.saved_so_far)} max={budget} className="mt-4" />
          <div className="mt-2 flex justify-between text-sm">
            <span className="text-ink/70">
              Saved <span className="tabular font-semibold text-ink">{pkr(wedding.saved_so_far)}</span>
            </span>
            <span className="tabular text-ink/70">{budget ? Math.round((n(wedding.saved_so_far) / budget) * 100) : 0}%</span>
          </div>
          {plan.first ? (
            plan.toSave > 0 ? (
              <div className="mt-4 rounded-3xl bg-white p-4 ring-1 ring-ink/5">
                <p className="text-sm text-ink/70">
                  Save each month for the next {plan.monthsLeft} {plan.monthsLeft === 1 ? 'month' : 'months'} (until {format(plan.first, 'd MMM')})
                </p>
                <p className="tabular mt-1 text-[1.75rem] font-bold tracking-tight text-maroon">{pkr(plan.perMonth)}</p>
                {plan.pctOfIncome != null && (
                  <p className="text-sm text-ink/70">
                    That’s <span className="tabular font-semibold text-ink">{Math.round(plan.pctOfIncome)}%</span> of your monthly income
                  </p>
                )}
                {plan.pctOfIncome == null && (
                  <button type="button" onClick={() => setSheet({ kind: 'plan' })} className="tap mt-1 min-h-11 text-sm font-semibold text-maroon underline underline-offset-4">
                    Add monthly income to see how much of it this is
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-4 rounded-3xl bg-sage/20 p-4 font-semibold text-[#2F4A37]">The whole budget is saved. Mashallah!</p>
            )
          ) : (
            <p className="mt-4 text-ink/70">Add a date to a function to build a monthly plan.</p>
          )}
          {plan.pctOfIncome != null && plan.pctOfIncome > 40 && plan.toSave > 0 && (
            <Note>
              <ShaadiCompanion
                state="reassuring"
                size={52}
                bubble="right"
                say="That’s more than 40% of income. Many families share costs or use salami to repay; you’re not alone."
              />
            </Note>
          )}
        </Panel>

        {/* Gold */}
        <Panel>
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow text-ink/65">Gold rate (24K)</p>
            <EditButton onClick={() => setSheet({ kind: 'gold' })} label="Edit gold rate" />
          </div>
          {wedding.gold_rate_per_tola != null ? (
            <p className="mt-2 text-ink/70">
              <span className="tabular text-[1.6rem] font-bold tracking-tight text-ink">{pkr(wedding.gold_rate_per_tola)}</span> per tola
            </p>
          ) : (
            <button type="button" onClick={() => setSheet({ kind: 'gold' })} className="tap mt-2 min-h-11 font-semibold text-maroon underline underline-offset-4">
              Set today’s rate to price gold in tola
            </button>
          )}
          {gold.length > 0 && (
            <p className="mt-2 text-sm text-ink/70">
              <span className="tabular font-semibold text-ink">{num(goldTola)}</span> tola planned ·{' '}
              <span className="tabular font-semibold text-ink">{pkr(gold.reduce((s, b) => s + n(b.planned), 0))}</span>
            </p>
          )}
          <a href="https://sarafa.pk/en/" target="_blank" rel="noreferrer" className="tap mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-maroon underline underline-offset-4">
            Check today's rate on Sarafa.pk ↗
          </a>
        </Panel>
      </div>

      {/* Items */}
      <Panel className="lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Group items by" className="flex rounded-full bg-ink/[0.06] p-1">
            {(['category', 'event'] as const).map((g) => (
              <button
                key={g}
                role="tab"
                aria-selected={group === g}
                onClick={() => setGroup(g)}
                className={`tap min-h-10 rounded-full px-4 text-sm font-semibold ${group === g ? 'bg-white text-ink shadow-sm' : 'text-ink/70'}`}
              >
                By {g === 'category' ? 'category' : 'function'}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setSheet({ kind: 'item', item: null })} className="tap btn-primary min-h-11 px-5">
            <span aria-hidden className="text-xl leading-none">+</span> Add item
          </button>
        </div>

        {budget_items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <ShaadiCompanion state="curious" size={96} bubble="bottom" say="Nothing planned yet. Start with the big things: venue, food, clothes." />
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {groups.map((g) => {
              const t = totals(g.items)
              return (
                <section key={g.key} aria-label={g.title}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1">
                    <h2 className="display text-xl font-semibold text-maroon">{g.title}</h2>
                    <p className="tabular ml-auto shrink-0 text-sm text-ink/70">
                      <span className="font-semibold text-ink">{pkr(t.spent)}</span> of {pkr(t.planned)}
                    </p>
                  </div>
                  <ul className="mt-2 divide-y divide-ink/5 overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5">
                    {g.items.map((b) => (
                      <li key={b.id}>
                        <button type="button" onClick={() => setSheet({ kind: 'item', item: b })} className="tap block w-full px-4 py-3 text-left hover:bg-ink/[0.02]">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{b.label || CATEGORY_LABELS[b.category]}</p>
                              <p className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
                                {group === 'category' && (
                                  <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 font-semibold text-ink/70">
                                    {b.event_id ? eventsById.get(b.event_id)?.name ?? 'Function' : 'Whole shaadi'}
                                  </span>
                                )}
                                {group === 'event' && (
                                  <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 font-semibold text-ink/70">{CATEGORY_LABELS[b.category]}</span>
                                )}
                                {b.gold_tola != null && (
                                  <span className="tabular rounded-full bg-gold/25 px-2 py-0.5 font-semibold text-ink">{num(n(b.gold_tola))} tola</span>
                                )}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="tabular font-semibold">{pkr(b.planned)}</p>
                              <p className="tabular text-xs text-ink/65">{pkr(b.spent)} spent</p>
                            </div>
                          </div>
                          <Progress value={n(b.spent)} max={n(b.planned)} className="mt-2" thin />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        )}
      </Panel>

      <ItemSheet sheet={sheet} onClose={() => setSheet(null)} setToast={setToast} />
      <PlanSheet open={sheet?.kind === 'plan'} onClose={() => setSheet(null)} setToast={setToast} />
      <GoldSheet open={sheet?.kind === 'gold'} onClose={() => setSheet(null)} setToast={setToast} />
    </div>
  )
}

/* ---------- Budget sheets ---------- */

function ItemSheet({ sheet, onClose, setToast }: { sheet: Sheets; onClose: () => void; setToast: SetToast }) {
  const open = sheet?.kind === 'item'
  const item = open ? sheet.item : null
  return (
    <Sheet open={open} onClose={onClose} label={item ? 'Edit budget item' : 'Add budget item'}>
      {open && <ItemForm key={item?.id ?? 'new'} item={item} onClose={onClose} setToast={setToast} />}
    </Sheet>
  )
}

function ItemForm({ item, onClose, setToast }: { item: BudgetItem | null; onClose: () => void; setToast: SetToast }) {
  const { data } = useWeddingData()
  const actions = useBudgetActions()
  const rate = data.wedding.gold_rate_per_tola
  const [category, setCategory] = useState(item?.category ?? 'other')
  const [label, setLabel] = useState(item?.label ?? '')
  const [eventId, setEventId] = useState<string | null>(item?.event_id ?? null)
  const [isGold, setIsGold] = useState(item ? item.gold_tola != null : false)
  const [tola, setTola] = useState(item?.gold_tola != null ? String(item.gold_tola) : '')
  const [planned, setPlanned] = useState<number | null>(item ? n(item.planned) : null)
  const [spent, setSpent] = useState<number | null>(item ? n(item.spent) : null)
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)

  const tolaNum = tola.trim() === '' ? null : Number(tola)
  const goldPrice = isGold && tolaNum != null && rate != null ? tolaNum * rate : null
  const valid = isGold ? tolaNum != null && tolaNum > 0 : true
  const events = [...data.events].sort((a, b) => a.sort - b.sort)

  async function save() {
    setSaving(true)
    try {
      await actions.saveItem({
        ...(item ? { id: item.id } : {}),
        category,
        label: label.trim(),
        event_id: eventId,
        gold_tola: isGold ? tolaNum : null,
        planned: isGold ? goldPrice ?? planned ?? 0 : planned ?? 0,
        spent: spent ?? 0,
      })
      onClose()
      const settled = (spent ?? 0) > 0 && (spent ?? 0) >= (isGold ? goldPrice ?? planned ?? 0 : planned ?? 0) && (!item || Number(item.spent) < Number(item.planned))
      setToast(settled ? { state: 'relieved', text: `${label.trim()} is fully paid. One less thing!` } : { state: 'celebrating', text: item ? 'Updated. Nicely done!' : 'Added to the budget.' })
    } catch {
      setToast(SORRY)
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!item) return
    if (!confirm) return setConfirm(true)
    try {
      await actions.deleteItem(item.id)
      onClose()
    } catch {
      setToast(SORRY)
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-2 md:pt-6">
        <ShaadiCompanion state="thinking" size={60} bubble="right" say={isGold ? 'Gold in tola: I’ll work out the price from today’s rate.' : 'A rough number is fine. You can update it as you go.'} />
        <h2 className="display mt-4 text-3xl font-semibold text-maroon">{item ? 'Edit item' : 'Add item'}</h2>

        <TextInput label="What is it?" value={label} onChange={setLabel} placeholder="e.g. Baraat lehenga" />

        <Label>Category</Label>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Pill key={c} on={category === c} onClick={() => { setCategory(c); if (c === 'jewellery_gold' && !item) setIsGold(true) }}>
              {CATEGORY_LABELS[c]}
            </Pill>
          ))}
        </div>

        <Label>For which function?</Label>
        <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 pb-1">
          <Pill on={eventId === null} onClick={() => setEventId(null)}>Whole shaadi</Pill>
          {events.map((e) => (
            <Pill key={e.id} on={eventId === e.id} onClick={() => setEventId(e.id)}>
              {e.name}
            </Pill>
          ))}
        </div>

        <label className="mt-5 flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-3xl bg-white px-4 ring-1 ring-ink/10">
          <span className="font-semibold">Gold, priced in tola</span>
          <input type="checkbox" checked={isGold} onChange={(e) => setIsGold(e.target.checked)} className="size-6 accent-[#7A1F2B]" />
        </label>

        <div className="mt-5 space-y-5">
          {isGold ? (
            <div className="space-y-2">
              <label htmlFor="tola" className="block text-sm font-semibold text-ink/75">
                How many tola?
              </label>
              <div className="field flex items-center gap-2 px-4">
                <input
                  id="tola"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={tola}
                  onChange={(e) => setTola(e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 8))}
                  className="min-h-14 w-full bg-transparent text-2xl font-semibold tabular-nums tracking-tight outline-none placeholder:text-ink/25"
                />
                <span className="text-lg font-semibold text-ink/55">tola</span>
              </div>
              {rate != null ? (
                <p className="tabular text-sm text-ink/75">
                  {tolaNum ? `${num(tolaNum)} × ${pkr(rate)} = ` : `At ${pkr(rate)} per tola`}
                  {goldPrice != null && <span className="font-semibold text-ink">{pkr(goldPrice)}</span>}
                </p>
              ) : (
                <p className="text-sm text-maroon">Set the gold rate on the Budget screen to price this. You can still save the tola now.</p>
              )}
            </div>
          ) : (
            <MoneyInput label="Planned" value={planned} onChange={setPlanned} />
          )}
          <MoneyInput label="Spent so far" value={spent} onChange={setSpent} />
        </div>

        {item && (
          <button type="button" onClick={remove} className={`tap mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full font-semibold ${confirm ? 'bg-maroon text-ivory' : 'text-maroon'}`}>
            <ActionIcon kind="delete" />
            {confirm ? 'Tap again to delete this item' : 'Delete item'}
          </button>
        )}
      </div>
      <SheetFooter>
        <button type="button" onClick={save} disabled={!valid || saving} className="tap btn-primary min-h-14 w-full text-lg">
          <ActionIcon kind="save" />
          {saving ? 'Saving…' : 'Save'}
        </button>
      </SheetFooter>
    </>
  )
}

function PlanSheet({ open, onClose, setToast }: { open: boolean; onClose: () => void; setToast: SetToast }) {
  return (
    <Sheet open={open} onClose={onClose} label="Budget and savings">
      {open && <PlanForm onClose={onClose} setToast={setToast} />}
    </Sheet>
  )
}

function PlanForm({ onClose, setToast }: { onClose: () => void; setToast: SetToast }) {
  const { data } = useWeddingData()
  const actions = useBudgetActions()
  const w = data.wedding
  const [budget, setBudget] = useState<number | null>(n(w.total_budget))
  const [income, setIncome] = useState<number | null>(w.monthly_income != null ? n(w.monthly_income) : null)
  const [saved, setSaved] = useState<number | null>(n(w.saved_so_far))
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      await actions.updateWedding({ total_budget: budget ?? 0, monthly_income: income, saved_so_far: saved ?? 0 })
      onClose()
      setToast({ state: 'celebrating', text: 'Savings plan updated.' })
    } catch {
      setToast(SORRY)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 pb-4 pt-2 md:pt-6">
        <ShaadiCompanion state="thinking" size={60} bubble="right" say="I’ll spread what’s left over the months until the first function." />
        <h2 className="display text-3xl font-semibold text-maroon">Budget & savings</h2>
        <MoneyInput label="Total budget" value={budget} onChange={setBudget} />
        <MoneyInput label="Monthly household income (optional)" value={income} onChange={setIncome} />
        <MoneyInput label="Saved so far for the shaadi" value={saved} onChange={setSaved} />
      </div>
      <SheetFooter>
        <button type="button" onClick={save} disabled={saving || !(budget && budget > 0)} className="tap btn-primary min-h-14 w-full text-lg">
          <ActionIcon kind="save" />
          {saving ? 'Saving…' : 'Save'}
        </button>
      </SheetFooter>
    </>
  )
}

function GoldSheet({ open, onClose, setToast }: { open: boolean; onClose: () => void; setToast: SetToast }) {
  return (
    <Sheet open={open} onClose={onClose} label="Gold rate">
      {open && <GoldForm onClose={onClose} setToast={setToast} />}
    </Sheet>
  )
}

function GoldForm({ onClose, setToast }: { onClose: () => void; setToast: SetToast }) {
  const { data } = useWeddingData()
  const actions = useBudgetActions()
  const [rate, setRate] = useState<number | null>(data.wedding.gold_rate_per_tola != null ? n(data.wedding.gold_rate_per_tola) : null)
  const [saving, setSaving] = useState(false)
  const goldItems = data.budget_items.filter((b) => b.gold_tola != null)

  async function save() {
    setSaving(true)
    try {
      await actions.updateWedding({ gold_rate_per_tola: rate })
      onClose()
      setToast({ state: 'celebrating', text: goldItems.length ? 'Gold re-priced at the new rate.' : 'Gold rate saved.' })
    } catch {
      setToast(SORRY)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4 pt-2 md:pt-6">
        <ShaadiCompanion state="thinking" size={60} bubble="right" say="Gold changes daily. Update it and I’ll re-price every tola." />
        <h2 className="display text-3xl font-semibold text-maroon">Gold rate</h2>
        <MoneyInput label="Gold rate per tola (24K)" value={rate} onChange={setRate} autoFocus />
        <a href="https://sarafa.pk/en/" target="_blank" rel="noreferrer" className="tap inline-flex min-h-11 items-center gap-1 font-semibold text-maroon underline underline-offset-4">
          Check today's rate on Sarafa.pk ↗
        </a>
        {goldItems.length > 0 && rate != null && (
          <ul className="divide-y divide-ink/5 rounded-3xl bg-white px-4 ring-1 ring-ink/5">
            {goldItems.map((b) => (
              <li key={b.id} className="flex justify-between gap-3 py-3 text-sm">
                <span className="min-w-0 truncate">
                  {b.label} · <span className="tabular">{num(n(b.gold_tola))} tola</span>
                </span>
                <span className="tabular shrink-0 font-semibold">{pkr(n(b.gold_tola) * rate)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <SheetFooter>
        <button type="button" onClick={save} disabled={saving || rate == null || rate <= 0} className="tap btn-primary min-h-14 w-full text-lg">
          <ActionIcon kind="save" />
          {saving ? 'Saving…' : 'Save rate'}
        </button>
      </SheetFooter>
    </>
  )
}

/* ================================================================== */
/* Loans                                                                */
/* ================================================================== */

function LoansView({ setToast }: { setToast: SetToast }) {
  const { data } = useWeddingData()
  const now = useNow()
  const [sheet, setSheet] = useState<{ loan: Loan | null } | null>(null)

  const loans = [...data.loans].sort((a, b) => {
    const ca = loanLeft(a) === 0
    const cb = loanLeft(b) === 0
    if (ca !== cb) return ca ? 1 : -1
    return (a.due_on ? Date.parse(a.due_on) : Infinity) - (b.due_on ? Date.parse(b.due_on) : Infinity)
  })
  const borrowed = loans.reduce((s, l) => s + n(l.amount), 0)
  const repaid = loans.reduce((s, l) => s + Math.min(n(l.repaid), n(l.amount)), 0)
  const urgent = loans.find((l) => {
    const d = daysUntil(l.due_on, now)
    return loanLeft(l) > 0 && d != null && d <= 14
  })
  const urgentDays = urgent ? daysUntil(urgent.due_on, now)! : 0

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
      <Panel className="lg:col-span-5 lg:self-start">
        <p className="eyebrow text-ink/65">Borrowed from family</p>
        <p className="tabular mt-2 text-[1.75rem] font-bold tracking-tight">{pkr(borrowed)}</p>
        <Progress value={repaid} max={borrowed} className="mt-3" tone="sage" />
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-3xl bg-white p-3 ring-1 ring-ink/5">
            <p className="text-xs font-bold uppercase tracking-wide text-ink/65">Repaid</p>
            <p className="tabular mt-1 text-lg font-bold">{pkr(repaid)}</p>
          </div>
          <div className="rounded-3xl bg-white p-3 ring-1 ring-ink/5">
            <p className="text-xs font-bold uppercase tracking-wide text-ink/65">Still to repay</p>
            <p className="tabular mt-1 text-lg font-bold text-maroon">{pkr(borrowed - repaid)}</p>
          </div>
        </div>
        {urgent && (
          <Note>
            <ShaadiCompanion
              state="reassuring"
              size={52}
              bubble="right"
              say={
                urgentDays < 0
                  ? `${urgent.lender_name}’s loan is a little late. A warm call and a new date is completely okay.`
                  : `${urgent.lender_name}’s loan is ${urgentDays === 0 ? 'due today' : `due in ${urgentDays} ${urgentDays === 1 ? 'day' : 'days'}`}. A quick call sorts it.`
              }
            />
          </Note>
        )}
      </Panel>

      <Panel className="lg:col-span-7">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow text-ink/65">By due date</p>
          <button type="button" onClick={() => setSheet({ loan: null })} className="tap btn-primary min-h-11 px-5">
            <span aria-hidden className="text-xl leading-none">+</span> Add loan
          </button>
        </div>
        {loans.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <ShaadiCompanion state="relieved" size={96} bubble="bottom" say="No loans. Shukar! If family helps out, note it here so nothing is forgotten." />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {loans.map((l) => {
              const days = daysUntil(l.due_on, now)
              const cleared = loanLeft(l) === 0
              const tone = cleared ? 'bg-sage/25 text-[#2F4A37]' : days != null && days < 0 ? 'bg-maroon text-ivory' : days != null && days <= 14 ? 'bg-gold/30 text-ink' : 'bg-ink/[0.06] text-ink/75'
              return (
                <li key={l.id}>
                  <button type="button" onClick={() => setSheet({ loan: l })} className="tap block w-full rounded-3xl bg-white p-4 text-left ring-1 ring-ink/5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="display text-xl font-semibold leading-tight">{l.lender_name}</p>
                        {l.note && <p className="truncate text-sm text-ink/65">{l.note}</p>}
                      </div>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${tone}`}>{dueLabel(days, cleared)}</span>
                    </div>
                    <Progress value={Math.min(n(l.repaid), n(l.amount))} max={n(l.amount)} className="mt-3" thin tone="sage" />
                    <p className="tabular mt-2 flex flex-wrap justify-between gap-x-3 text-sm text-ink/70">
                      <span>
                        <span className="font-semibold text-ink">{pkr(l.repaid)}</span> of {pkr(l.amount)} repaid
                      </span>
                      {l.due_on && <span>{format(new Date(l.due_on), 'd MMM yyyy')}</span>}
                    </p>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <Sheet open={!!sheet} onClose={() => setSheet(null)} label={sheet?.loan ? 'Edit loan' : 'Add loan'}>
        {sheet && <LoanForm key={sheet.loan?.id ?? 'new'} loan={sheet.loan} onClose={() => setSheet(null)} setToast={setToast} />}
      </Sheet>
    </div>
  )
}

function LoanForm({ loan, onClose, setToast }: { loan: Loan | null; onClose: () => void; setToast: SetToast }) {
  const actions = useBudgetActions()
  const [lender, setLender] = useState(loan?.lender_name ?? '')
  const [amount, setAmount] = useState<number | null>(loan ? n(loan.amount) : null)
  const [repaid, setRepaid] = useState<number | null>(loan ? n(loan.repaid) : null)
  const [takenOn, setTakenOn] = useState(loan?.taken_on ?? new Date().toISOString().slice(0, 10))
  const [dueOn, setDueOn] = useState(loan?.due_on ?? '')
  const [note, setNote] = useState(loan?.note ?? '')
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)

  const valid = lender.trim() && (amount ?? 0) > 0

  async function save(markRepaid = false) {
    setSaving(true)
    const finalRepaid = markRepaid ? amount ?? 0 : Math.min(repaid ?? 0, amount ?? 0)
    try {
      await actions.saveLoan({
        ...(loan ? { id: loan.id } : {}),
        lender_name: lender.trim(),
        amount: amount ?? 0,
        repaid: finalRepaid,
        taken_on: takenOn || null,
        due_on: dueOn || null,
        note: note.trim() || null,
      })
      onClose()
      const cleared = finalRepaid >= (amount ?? 0)
      setToast(cleared && (!loan || loanLeft(loan) > 0) ? { state: 'relieved', text: `Mubarak! ${lender.trim()}’s loan is cleared.` } : { state: 'celebrating', text: 'Loan saved.' })
    } catch {
      setToast(SORRY)
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!loan) return
    if (!confirm) return setConfirm(true)
    try {
      await actions.deleteLoan(loan.id)
      onClose()
    } catch {
      setToast(SORRY)
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-2 md:pt-6">
        <ShaadiCompanion state="thinking" size={60} bubble="right" say="A due date helps me remind you gently, well before it’s due." />
        <h2 className="display mt-4 text-3xl font-semibold text-maroon">{loan ? 'Edit loan' : 'Add loan'}</h2>
        <TextInput label="Who lent it?" value={lender} onChange={setLender} placeholder="e.g. Tariq Mamu" />
        <div className="mt-5 space-y-5">
          <MoneyInput label="Amount" value={amount} onChange={setAmount} />
          <MoneyInput label="Repaid so far" value={repaid} onChange={setRepaid} />
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          <DateInput label="Taken on" value={takenOn} onChange={setTakenOn} />
          <DateInput label="Due on" value={dueOn} onChange={setDueOn} />
        </div>
        <TextInput label="Note (optional)" value={note} onChange={setNote} placeholder="e.g. Return after walima salami" />
        {loan && loanLeft(loan) > 0 && (
          <button type="button" onClick={() => save(true)} disabled={!valid || saving} className="tap mt-6 min-h-12 w-full rounded-full bg-sage/25 font-semibold text-[#2F4A37]">
            Mark fully repaid
          </button>
        )}
        {loan && (
          <button type="button" onClick={remove} className={`tap mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full font-semibold ${confirm ? 'bg-maroon text-ivory' : 'text-maroon'}`}>
            <ActionIcon kind="delete" />
            {confirm ? 'Tap again to delete this loan' : 'Delete loan'}
          </button>
        )}
      </div>
      <SheetFooter>
        <button type="button" onClick={() => save()} disabled={!valid || saving} className="tap btn-primary min-h-14 w-full text-lg">
          <ActionIcon kind="save" />
          {saving ? 'Saving…' : 'Save'}
        </button>
      </SheetFooter>
    </>
  )
}

/* ================================================================== */
/* Small pieces                                                         */
/* ================================================================== */

function Panel({ className = '', children }: { className?: string; children: ReactNode }) {
  return <section className={`surface rounded-[2rem] p-5 md:p-6 ${className}`}>{children}</section>
}

function Note({ children }: { children: ReactNode }) {
  return <div className="mt-4 rounded-3xl bg-rose/70 p-3">{children}</div>
}

function EditButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="tap -my-2 min-h-11 rounded-full px-4 text-sm font-semibold text-maroon hover:bg-maroon/5">
      Edit
    </button>
  )
}

function Line({ dot, label, value, strong }: { dot?: string; label: string; value: string; strong?: boolean }) {
  return (
    <p className="flex items-center gap-2 text-sm">
      {dot && <span className={`size-2.5 shrink-0 rounded-full ${dot}`} />}
      <span className={strong ? 'font-semibold text-maroon' : 'text-ink/70'}>{label}</span>
      <span className={`tabular ml-auto truncate font-semibold ${strong ? 'text-maroon' : ''}`}>{value}</span>
    </p>
  )
}

function Progress({ value, max, className = '', thin, tone = 'gold' }: { value: number; max: number; className?: string; thin?: boolean; tone?: 'gold' | 'sage' }) {
  const pct = max > 0 ? Math.min(value / max, 1) : 0
  const over = max > 0 && value > max
  return (
    <div className={`overflow-hidden rounded-full bg-ink/[0.07] ${thin ? 'h-1.5' : 'h-2.5'} ${className}`} aria-hidden>
      <motion.div
        className={`h-full rounded-full ${over ? 'bg-maroon' : tone === 'sage' ? 'bg-sage' : 'bg-gold'}`}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: pct }}
        transition={spring}
        style={{ originX: 0 }}
      />
    </div>
  )
}

function Label({ children }: { children: ReactNode }) {
  return <p className="mb-2 mt-5 text-sm font-semibold text-ink/75">{children}</p>
}

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`tap min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors ${on ? 'bg-maroon text-ivory' : 'bg-white text-ink ring-1 ring-ink/10'}`}
    >
      {children}
    </button>
  )
}

function TextInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="mt-5 block space-y-2">
      <span className="block text-sm font-semibold text-ink/75">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={120}
        className="field min-h-14 w-full px-4 text-lg outline-none placeholder:text-ink/40"
      />
    </label>
  )
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block space-y-2">
      <span className="block text-sm font-semibold text-ink/75">{label}</span>
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="field min-h-12 w-full px-4 text-base outline-none" />
    </label>
  )
}

function SheetFooter({ children }: { children: ReactNode }) {
  return <div className="shrink-0 border-t border-ink/5 px-6 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">{children}</div>
}

