import { format } from 'date-fns'
import type { Guest, Invite, WeddingEvent } from './types'

export function inviteUrl(token: string): string {
  return `${window.location.origin}/i/${token}`
}

/** Pakistani mobile to international digits for wa.me: 0300 1234567 → 923001234567. */
export function waNumber(phone: string | null | undefined): string | null {
  if (!phone) return null
  let d = phone.replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('0')) d = '92' + d.slice(1)
  if (d.length === 10 && d.startsWith('3')) d = '92' + d
  return d.length >= 11 && d.length <= 15 ? d : null
}

export function waLink(text: string, phone?: string | null): string {
  const n = waNumber(phone)
  return `https://wa.me/${n ?? ''}?text=${encodeURIComponent(text)}`
}

const when = (iso: string | null) => (iso ? format(new Date(iso), "EEE d MMM 'at' h:mm a") : 'date to be confirmed')

/** One friendly WhatsApp message with a card link for each function the guest is invited to. */
export function inviteMessage(couple: string, guest: Guest, items: { invite: Invite; event: WeddingEvent }[]): string {
  const lines = [`Assalam o Alaikum ${guest.name}!`, '', `You are warmly invited to the shaadi of ${couple}.`, '']
  if (items.length === 1) {
    const { invite, event } = items[0]
    lines.push(`${event.name}: ${when(event.starts_at)}`, '', `Please open your card and let us know if you can come:`, inviteUrl(invite.invite_token))
  } else {
    lines.push('Please open each card and let us know if you can come:', '')
    for (const { invite, event } of items) lines.push(`${event.name} · ${when(event.starts_at)}`, inviteUrl(invite.invite_token), '')
  }
  return lines.join('\n').trim()
}

export function mapsUrl(venue: string, city?: string | null): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([venue, city].filter(Boolean).join(', '))}`
}
