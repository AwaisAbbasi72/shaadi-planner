import { intervalToDuration } from 'date-fns'

export interface Remaining {
  months: number
  days: number
  hours: number
  minutes: number
  seconds: number
}

export type CountdownState =
  | { kind: 'upcoming'; left: Remaining }
  | { kind: 'now' } // started within the last 8 hours
  | { kind: 'done' }
  | { kind: 'nodate' }

export function countdown(startsAt: string | null, now: Date): CountdownState {
  if (!startsAt) return { kind: 'nodate' }
  const target = new Date(startsAt)
  const diff = target.getTime() - now.getTime()
  if (diff <= 0) return diff > -8 * 3600_000 ? { kind: 'now' } : { kind: 'done' }
  const d = intervalToDuration({ start: now, end: target })
  return {
    kind: 'upcoming',
    left: {
      months: (d.years ?? 0) * 12 + (d.months ?? 0),
      days: d.days ?? 0,
      hours: d.hours ?? 0,
      minutes: d.minutes ?? 0,
      seconds: d.seconds ?? 0,
    },
  }
}
