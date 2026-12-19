import { motion } from 'motion/react'
import { sheetSpring } from '../lib/motion'

/** Two-ring gauge: outer = planned / budget, inner = spent / budget. */
export default function BudgetRing({ budget, planned, spent, className = 'size-28' }: { budget: number; planned: number; spent: number; className?: string }) {
  const base = Math.max(budget, planned, 1)
  const p = Math.min(planned / base, 1)
  const s = Math.min(spent / base, 1)
  const ring = (r: number, frac: number, color: string, width: number) => (
    <>
      <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(42 26 31 / 0.07)" strokeWidth={width} />
      <motion.circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        transform="rotate(-90 60 60)"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: frac }}
        transition={sheetSpring}
        style={{ opacity: frac === 0 ? 0 : 1 }}
      />
    </>
  )
  return (
    <svg viewBox="0 0 120 120" className={`${className} shrink-0`} role="img" aria-label={`Planned ${Math.round(p * 100)}%, spent ${Math.round(s * 100)}% of budget`}>
      {ring(50, p, '#C9A24B', 12)}
      {ring(34, s, '#7A1F2B', 12)}
    </svg>
  )
}
