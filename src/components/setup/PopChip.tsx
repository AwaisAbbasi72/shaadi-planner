import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'

interface Props {
  on: boolean
  onClick: () => void
  children: ReactNode
  /** Classes when selected / not selected. */
  onCls?: string
  offCls?: string
  className?: string
  role?: 'radio' | 'checkbox'
  label?: string
}

/** A pill that pops (a quick springy scale) when it gets selected. */
export default function PopChip({
  on,
  onClick,
  children,
  onCls = 'bg-maroon text-ivory shadow-md shadow-maroon/25',
  offCls = 'bg-white text-ink ring-1 ring-ink/10',
  className = 'min-h-11 px-4 text-base',
  role,
  label,
}: Props) {
  const reduce = useReducedMotion()
  return (
    <motion.button
      type="button"
      role={role}
      aria-checked={role ? on : undefined}
      aria-pressed={role ? undefined : on}
      aria-label={label}
      onClick={onClick}
      whileTap={reduce ? undefined : { scale: 0.92 }}
      animate={on && !reduce ? { scale: [1, 1.14, 1] } : { scale: 1 }}
      transition={{ duration: 0.32, ease: 'easeOut' }}
      className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-full font-semibold transition-colors ${on ? onCls : offCls} ${className}`}
    >
      {children}
    </motion.button>
  )
}
