import { useCallback } from 'react'
import * as api from './api'
import type { Salami, WeddingBundle } from './types'
import { useWeddingData } from '../pages/WeddingShell'

const uid = () => `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const withTotal = (d: WeddingBundle, salami: Salami[]): WeddingBundle => ({
  ...d,
  salami,
  salami_total: salami.reduce((s, x) => s + (Number(x.amount) || 0), 0),
})

/** Salami entries. The demo changes data in memory; a real wedding goes through the RPCs. */
export function useSalamiActions() {
  const { token, isDemo, setData } = useWeddingData()

  const save = useCallback(
    async (entry: Partial<Salami> & { giver_name: string; amount: number }) => {
      const saved: Salami = isDemo
        ? { id: uid(), event_id: null, relation: null, note: null, received_at: new Date().toISOString(), ...entry }
        : await api.upsertSalami(token, entry)
      setData((d) => {
        const exists = d.salami.some((s) => s.id === saved.id)
        // Newest first, the same order get_wedding returns
        return withTotal(d, exists ? d.salami.map((s) => (s.id === saved.id ? { ...s, ...saved } : s)) : [saved, ...d.salami])
      })
      return saved
    },
    [isDemo, token, setData],
  )

  const remove = useCallback(
    async (id: string) => {
      if (!isDemo) await api.deleteSalami(token, id)
      setData((d) => withTotal(d, d.salami.filter((s) => s.id !== id)))
    },
    [isDemo, token, setData],
  )

  return { save, remove }
}
