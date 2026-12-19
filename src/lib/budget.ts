import { differenceInCalendarDays } from 'date-fns'
import type { BudgetItem, Loan, Wedding, WeddingEvent } from './types'

export const CATEGORIES = [
  'clothes_bride',
  'clothes_groom',
  'jewellery_gold',
  'food_menu',
  'venue',
  'decor',
  'photography',
  'dowry',
  'gifts',
  'transport',
  'mehndi_items',
  'other',
] as const

export const CATEGORY_LABELS: Record<string, string> = {
  clothes_bride: 'Bride’s clothes',
  clothes_groom: 'Groom’s clothes',
  jewellery_gold: 'Jewellery & gold',
  food_menu: 'Food & menu',
  venue: 'Venue',
  decor: 'Decor & lights',
  photography: 'Photo & video',
  dowry: 'Jahez',
  gifts: 'Gifts',
  transport: 'Transport',
  mehndi_items: 'Mehndi items',
  other: 'Other',
}

export const n = (v: unknown) => Number(v) || 0

export function totals(items: BudgetItem[]) {
  return {
    planned: items.reduce((s, b) => s + n(b.planned), 0),
    spent: items.reduce((s, b) => s + n(b.spent), 0),
  }
}

/** planned = gold_tola × rate, the same rule the database uses. */
export function priceGold(item: BudgetItem, rate: number | null): BudgetItem {
  return item.gold_tola != null && rate != null ? { ...item, planned: n(item.gold_tola) * rate } : item
}

/** Savings plan from CLAUDE.md: months_left until the first event, per_month = (budget − saved) / months_left. */
export function savingsPlan(wedding: Wedding, events: WeddingEvent[], now: Date) {
  const future = events
    .map((e) => (e.starts_at ? new Date(e.starts_at) : null))
    .filter((d): d is Date => !!d && d.getTime() > now.getTime())
    .sort((a, b) => a.getTime() - b.getTime())
  const first = future[0] ?? null
  const days = first ? differenceInCalendarDays(first, now) : 0
  // Part of a month still counts as a month to save in
  const monthsLeft = first ? Math.max(1, Math.ceil(days / 30.44)) : 0
  const toSave = Math.max(n(wedding.total_budget) - n(wedding.saved_so_far), 0)
  const perMonth = monthsLeft ? toSave / monthsLeft : toSave
  const income = wedding.monthly_income != null ? n(wedding.monthly_income) : null
  const pctOfIncome = income && income > 0 ? (perMonth / income) * 100 : null
  return { first, days, monthsLeft, toSave, perMonth, pctOfIncome }
}

export function loanLeft(l: Loan) {
  return Math.max(n(l.amount) - n(l.repaid), 0)
}

export function daysUntil(date: string | null, now: Date): number | null {
  return date ? differenceInCalendarDays(new Date(date), now) : null
}

export function dueLabel(days: number | null, cleared: boolean): string {
  if (cleared) return 'Repaid'
  if (days == null) return 'No due date'
  if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} late`
  if (days === 0) return 'Due today'
  return `Due in ${days} ${days === 1 ? 'day' : 'days'}`
}
