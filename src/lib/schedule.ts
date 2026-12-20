// Suggested dates for the setup questionnaire, built around the Baraat:
// Mehndi 2 days before, Walima 1 day after, and so on. The user can change any of them.
import { addDays, differenceInCalendarDays, format, isValid, nextSaturday, parse } from 'date-fns'

/** Days from the Baraat, and a usual start time, for each preset function. */
const PLAN: Record<string, { offset: number; time: string }> = {
  Dholki: { offset: -7, time: '20:00' },
  Mayun: { offset: -3, time: '16:00' },
  Mehndi: { offset: -2, time: '20:00' },
  Nikkah: { offset: -1, time: '15:00' },
  Baraat: { offset: 0, time: '19:00' },
  Walima: { offset: 1, time: '20:00' },
}
const CUSTOM = { offset: -4, time: '20:00' }

export const planFor = (name: string) => PLAN[name] ?? CUSTOM

export interface Dated {
  name: string
  local: string // "yyyy-MM-ddTHH:mm", the value of <input type="datetime-local">
  auto?: boolean // still a suggestion (the user hasn't changed it)
}

const FMT = "yyyy-MM-dd'T'HH:mm"
export const toLocal = (d: Date) => format(d, FMT)
export function fromLocal(local: string): Date | null {
  if (!local) return null
  const d = parse(local, FMT, new Date())
  return isValid(d) ? d : null
}

function at(day: Date, time: string) {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(day)
  d.setHours(h, m, 0, 0)
  return d
}

/** The Baraat date everything hangs off: from a date the user set, else a Saturday about 3 months away. */
function anchor<T extends Dated>(events: T[], today: Date): Date {
  const fixed = events.filter((e) => !e.auto && fromLocal(e.local))
  const ref = fixed.find((e) => e.name === 'Baraat') ?? fixed[0]
  if (ref) return addDays(fromLocal(ref.local)!, -planFor(ref.name).offset)
  return nextSaturday(addDays(today, 90))
}

/** Fill in (or move) every suggested date; dates the user picked stay put. */
export function suggestDates<T extends Dated>(events: T[], today = new Date()): T[] {
  const base = anchor(events, today)
  return events.map((e) => {
    if (e.local && !e.auto) return e
    const p = planFor(e.name)
    return { ...e, local: toLocal(at(addDays(base, p.offset), p.time)), auto: true }
  })
}

/** "today", "tomorrow", "in 68 days", or "already passed". */
export function inDays(local: string, today = new Date()): { text: string; days: number | null } {
  const d = fromLocal(local)
  if (!d) return { text: 'Pick a date', days: null }
  const days = differenceInCalendarDays(d, today)
  if (days < 0) return { text: 'That date has passed', days }
  if (days === 0) return { text: 'Today!', days }
  if (days === 1) return { text: 'Tomorrow!', days }
  return { text: `in ${days} days`, days }
}

/** "Saturday evening" */
export function partOfDay(local: string): string {
  const d = fromLocal(local)
  if (!d) return ''
  const h = d.getHours()
  const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 20 ? 'evening' : 'night'
  return `${format(d, 'EEEE')} ${part}`
}
