import { useCallback } from 'react'
import * as api from './api'
import { priceGold } from './budget'
import type { BudgetItem, Loan } from './types'
import { useWeddingData } from '../pages/WeddingShell'

const uid = () => `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** Budget, savings, gold and loan changes. The demo changes data in memory; a real wedding goes through the RPCs. */
export function useBudgetActions() {
  const { token, isDemo, data, setData } = useWeddingData()
  const rate = data.wedding.gold_rate_per_tola

  const updateWedding = useCallback(
    async (patch: api.WeddingPatch) => {
      const wedding = isDemo ? { ...data.wedding, ...patch } : await api.updateWedding(token, patch)
      setData((d) => {
        const rateChanged = 'gold_rate_per_tola' in patch && wedding.gold_rate_per_tola != null
        return {
          ...d,
          wedding,
          budget_items: rateChanged ? d.budget_items.map((b) => priceGold(b, wedding.gold_rate_per_tola)) : d.budget_items,
        }
      })
    },
    [isDemo, data.wedding, token, setData],
  )

  const saveItem = useCallback(
    async (item: Partial<BudgetItem>) => {
      const saved = isDemo
        ? priceGold({ id: item.id ?? uid(), event_id: null, category: 'other', label: '', planned: 0, spent: 0, gold_tola: null, ...item } as BudgetItem, rate)
        : await api.upsertBudgetItem(token, item)
      setData((d) => ({
        ...d,
        budget_items: d.budget_items.some((b) => b.id === saved.id) ? d.budget_items.map((b) => (b.id === saved.id ? saved : b)) : [...d.budget_items, saved],
      }))
      return saved
    },
    [isDemo, rate, token, setData],
  )

  const deleteItem = useCallback(
    async (id: string) => {
      if (!isDemo) await api.deleteBudgetItem(token, id)
      setData((d) => ({ ...d, budget_items: d.budget_items.filter((b) => b.id !== id) }))
    },
    [isDemo, token, setData],
  )

  const saveLoan = useCallback(
    async (loan: Partial<Loan>) => {
      const saved = isDemo
        ? ({ id: loan.id ?? uid(), lender_name: '', amount: 0, taken_on: null, due_on: null, repaid: 0, note: null, ...loan } as Loan)
        : await api.upsertLoan(token, loan)
      setData((d) => ({
        ...d,
        loans: d.loans.some((l) => l.id === saved.id) ? d.loans.map((l) => (l.id === saved.id ? saved : l)) : [...d.loans, saved],
      }))
    },
    [isDemo, token, setData],
  )

  const deleteLoan = useCallback(
    async (id: string) => {
      if (!isDemo) await api.deleteLoan(token, id)
      setData((d) => ({ ...d, loans: d.loans.filter((l) => l.id !== id) }))
    },
    [isDemo, token, setData],
  )

  return { updateWedding, saveItem, deleteItem, saveLoan, deleteLoan }
}
