import { useId } from 'react'
import { num } from '../lib/format'

interface Props {
  label: string
  value: number | null
  onChange: (v: number | null) => void
  hint?: string
  autoFocus?: boolean
  prefix?: string
}

/** Numeric text field that shows separators as you type (Rs 1,250,000). */
export default function MoneyInput({ label, value, onChange, hint, autoFocus, prefix = 'Rs' }: Props) {
  const id = useId()
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold text-ink/70">
        {label}
      </label>
      <div className="field flex items-center gap-2 px-4">
        <span className="text-lg font-semibold text-ink/45">{prefix}</span>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder="0"
          className="min-h-14 w-full bg-transparent text-2xl font-semibold tabular-nums tracking-tight outline-none placeholder:text-ink/25"
          value={value == null ? '' : num(value)}
          onChange={(e) => {
            const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 12)
            onChange(digits === '' ? null : Number(digits))
          }}
        />
      </div>
      {hint && <p className="text-sm text-ink/55">{hint}</p>}
    </div>
  )
}
