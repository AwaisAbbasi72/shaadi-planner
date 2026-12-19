import { format } from 'date-fns'

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Rs 1,250,000 */
export function pkr(n: number | null | undefined): string {
  return `Rs ${nf.format(Math.round(Number(n) || 0))}`
}

export function num(n: number): string {
  return nf.format(n)
}

export function eventDate(iso: string): string {
  return format(new Date(iso), 'EEE d MMM yyyy · h:mm a')
}

export const VENUE_LABELS: Record<string, string> = {
  hall: 'Hall',
  home: 'Home / courtyard',
  roof: 'Roof',
  street: 'Street',
  farmhouse: 'Farmhouse',
  other: 'Other',
}
