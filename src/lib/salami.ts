import { format } from 'date-fns'
import { pkr } from './format'
import type { Salami, WeddingEvent } from './types'

export const GENERAL = 'General'
export const RELATIONS = ['Family', 'Friend', 'Neighbour', 'Colleague']

const amt = (s: Salami) => Number(s.amount) || 0

/** Today's function if there is one, otherwise the next one coming up, otherwise none. */
export function defaultEventId(events: WeddingEvent[], now = new Date()): string | null {
  const dated = events.filter((e) => e.starts_at).sort((a, b) => Date.parse(a.starts_at!) - Date.parse(b.starts_at!))
  const today = format(now, 'yyyy-MM-dd')
  const onToday = dated.find((e) => format(new Date(e.starts_at!), 'yyyy-MM-dd') === today)
  if (onToday) return onToday.id
  return dated.find((e) => Date.parse(e.starts_at!) > now.getTime())?.id ?? null
}

/** Totals per function, in event order, with "General" (no function) last. */
export function byEvent(salami: Salami[], events: WeddingEvent[]) {
  const order = [...events].sort((a, b) => a.sort - b.sort)
  const rows = [...order.map((e) => ({ id: e.id as string | null, name: e.name })), { id: null, name: GENERAL }]
  return rows
    .map((r) => {
      const list = salami.filter((s) => (s.event_id ?? null) === r.id)
      return { ...r, count: list.length, total: list.reduce((t, s) => t + amt(s), 0) }
    })
    .filter((r) => r.count > 0)
}

// CSV: quote every cell; stop spreadsheet apps treating a name like "=SUM(...)" as a formula.
function cell(v: string | number | null | undefined): string {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

export function salamiCsv(salami: Salami[], events: WeddingEvent[]): string {
  const names = new Map(events.map((e) => [e.id, e.name]))
  const rows = [...salami]
    .sort((a, b) => Date.parse(a.received_at) - Date.parse(b.received_at))
    .map((s) => {
      const d = new Date(s.received_at)
      return [format(d, 'yyyy-MM-dd'), format(d, 'HH:mm'), s.giver_name, s.relation, s.event_id ? names.get(s.event_id) ?? '' : GENERAL, amt(s), s.note]
    })
  const total = salami.reduce((t, s) => t + amt(s), 0)
  const lines = [
    ['Date', 'Time', 'Name', 'Relation', 'Function', 'Amount (PKR)', 'Note'],
    ...rows,
    [],
    ['', '', 'Total', '', '', total, `${salami.length} entries`],
  ]
  // BOM so Excel opens Urdu names and "’" correctly
  return '\uFEFF' + lines.map((r) => r.map(cell).join(',')).join('\r\n')
}

export function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function csvFilename(couple: string, now = new Date()): string {
  const slug = couple.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shaadi'
  return `salami-${slug}-${format(now, 'yyyy-MM-dd')}.csv`
}

const MAX_LINES = 60

/** A short WhatsApp message: total, per function, then every entry (largest first). */
export function salamiSummary(couple: string, salami: Salami[], events: WeddingEvent[]): string {
  const total = salami.reduce((t, s) => t + amt(s), 0)
  const lines = [`*Salami summary: ${couple}*`, `Total: *${pkr(total)}* from ${salami.length} ${salami.length === 1 ? 'person' : 'people'}`, '']
  const groups = byEvent(salami, events)
  if (groups.length > 1) {
    for (const g of groups) lines.push(`${g.name}: ${pkr(g.total)} (${g.count})`)
    lines.push('')
  }
  const sorted = [...salami].sort((a, b) => amt(b) - amt(a))
  sorted.slice(0, MAX_LINES).forEach((s, i) => lines.push(`${i + 1}. ${s.giver_name}: ${pkr(s.amount)}`))
  if (sorted.length > MAX_LINES) lines.push(`…and ${sorted.length - MAX_LINES} more`)
  return lines.join('\n').trim()
}
