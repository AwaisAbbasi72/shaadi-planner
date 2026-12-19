import { useCallback } from 'react'
import * as api from './api'
import { inviteStats } from './demo'
import type { Guest, Invite, Template, WeddingBundle } from './types'
import { useWeddingData } from '../pages/WeddingShell'

function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })
}

const withInvites = (d: WeddingBundle, invites: Invite[]): WeddingBundle => ({ ...d, invites, invite_stats: inviteStats(invites) })

/** Guest + invite changes. The demo changes data in memory; a real wedding goes through the RPCs. */
export function useGuestActions() {
  const { token, isDemo, setData } = useWeddingData()

  const addGuests = useCallback(
    async (names: string[], eventIds: string[], template: Template, existing: Guest[]): Promise<number> => {
      const clean = names.map((n) => n.trim()).filter(Boolean).slice(0, 500)
      if (!clean.length) return 0
      if (isDemo) {
        const guests = clean.map((name) => ({ id: `demo-g-${uid()}`, name, phone: null, family_group: null }))
        setData((d) => {
          const invites = [...d.invites]
          for (const g of guests)
            for (const event_id of eventIds)
              invites.push({
                id: `demo-i-${uid()}`,
                guest_id: g.id,
                event_id,
                invite_token: `demo-${uid()}`,
                template,
                first_opened_at: null,
                open_count: 0,
                rsvp_status: null,
                rsvp_count: null,
                rsvp_note: null,
                rsvp_at: null,
              })
          return withInvites({ ...d, guests: [...d.guests, ...guests].sort((a, b) => a.name.localeCompare(b.name)) }, invites)
        })
        return guests.length
      }
      const before = new Set(existing.map((g) => g.id))
      const guests = await api.addGuests(token, clean)
      const fresh = guests.filter((g) => !before.has(g.id)).map((g) => g.id)
      const invites = eventIds.length && fresh.length ? await api.createInvites(token, fresh, eventIds, template) : null
      setData((d) => (invites ? withInvites({ ...d, guests }, invites) : { ...d, guests }))
      return fresh.length
    },
    [isDemo, setData, token],
  )

  const invite = useCallback(
    async (guestId: string, eventIds: string[], template: Template) => {
      if (isDemo) {
        setData((d) => {
          const have = new Set(d.invites.filter((i) => i.guest_id === guestId).map((i) => i.event_id))
          const add: Invite[] = eventIds
            .filter((e) => !have.has(e))
            .map((event_id) => ({
              id: `demo-i-${uid()}`,
              guest_id: guestId,
              event_id,
              invite_token: `demo-${uid()}`,
              template,
              first_opened_at: null,
              open_count: 0,
              rsvp_status: null,
              rsvp_count: null,
              rsvp_note: null,
              rsvp_at: null,
            }))
          return withInvites(d, [...d.invites, ...add])
        })
        return
      }
      const invites = await api.createInvites(token, [guestId], eventIds, template)
      setData((d) => withInvites(d, invites))
    },
    [isDemo, setData, token],
  )

  const setTemplate = useCallback(
    async (inviteId: string, template: Template) => {
      if (!isDemo) await api.setInviteTemplate(token, inviteId, template)
      setData((d) => withInvites(d, d.invites.map((i) => (i.id === inviteId ? { ...i, template } : i))))
    },
    [isDemo, setData, token],
  )

  const removeInvite = useCallback(
    async (inviteId: string) => {
      if (!isDemo) await api.deleteInvite(token, inviteId)
      setData((d) => withInvites(d, d.invites.filter((i) => i.id !== inviteId)))
    },
    [isDemo, setData, token],
  )

  const saveGuest = useCallback(
    async (g: Guest) => {
      const saved = isDemo ? g : await api.upsertGuest(token, g)
      setData((d) => ({ ...d, guests: d.guests.map((x) => (x.id === g.id ? saved : x)).sort((a, b) => a.name.localeCompare(b.name)) }))
    },
    [isDemo, setData, token],
  )

  const removeGuest = useCallback(
    async (id: string) => {
      if (!isDemo) await api.deleteGuest(token, id)
      setData((d) => withInvites({ ...d, guests: d.guests.filter((g) => g.id !== id) }, d.invites.filter((i) => i.guest_id !== id)))
    },
    [isDemo, setData, token],
  )

  return { addGuests, invite, setTemplate, removeInvite, saveGuest, removeGuest }
}
