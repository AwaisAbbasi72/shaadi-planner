import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { spring } from '../lib/motion'

export type CompanionState = 'idle' | 'celebrating' | 'thinking' | 'reassuring'

const ALT: Record<CompanionState, string> = {
  idle: 'Companion waving hello',
  celebrating: 'Companion cheering with both arms up',
  thinking: 'Companion thinking, holding a checklist',
  reassuring: 'Companion smiling gently with hands together',
}

interface Props {
  state: CompanionState
  /** Short speech-bubble line. */
  say?: string
  /** Diameter in px (the image is round). */
  size?: number
  /** Which side the speech bubble sits on. */
  bubble?: 'left' | 'right' | 'top' | 'bottom'
  /** Load straight away (above the fold) instead of lazily. */
  eager?: boolean
  className?: string
  /** Change this to replay the celebrating sparkle burst (e.g. once per saved entry). */
  burstKey?: string | number
}

/** The friendly companion. Springs in once, crossfades between moods, bursts sparkles when celebrating. */
export default function ShaadiCompanion({ state, say, size = 96, bubble = 'left', eager, className = '', burstKey }: Props) {
  const reduce = useReducedMotion()
  const horizontal = bubble === 'left' || bubble === 'right'
  const dir =
    bubble === 'left' ? 'flex-row-reverse' : bubble === 'right' ? 'flex-row' : bubble === 'top' ? 'flex-col-reverse' : 'flex-col'

  return (
    <div className={`flex items-center gap-2 ${dir} ${className}`}>
      <motion.div
        className="relative shrink-0"
        style={{ width: size, height: size }}
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', bounce: 0.3, duration: 0.6 }}
      >
        <AnimatePresence initial={false}>
          <motion.img
            key={state}
            // 256px art for small placements, full 512px only when shown large
            src={`/art/companion-${state}${size <= 128 ? '-256' : ''}.webp`}
            alt={ALT[state]}
            width={size}
            height={size}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            className="absolute inset-0 size-full rounded-full drop-shadow-[0_10px_18px_rgb(46_58_70/0.35)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          />
        </AnimatePresence>
        {state === 'celebrating' && !reduce && <Burst key={burstKey ?? 'burst'} size={size} />}
      </motion.div>

      <AnimatePresence mode="wait" initial={false}>
        {say && (
          <motion.p
            key={say}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={spring}
            style={{ transformOrigin: bubble === 'left' ? 'right center' : bubble === 'right' ? 'left center' : 'center' }}
            className={`surface relative rounded-3xl px-4 py-2.5 text-[0.95rem] font-medium leading-snug text-ink ${
              horizontal ? 'max-w-[15rem]' : 'max-w-[18rem] text-center'
            }`}
          >
            {say}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

/** A short one-off burst of gold sparkles around the companion. */
function Burst({ size }: { size: number }) {
  const n = 10
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2
        const r = size * (0.62 + (i % 3) * 0.08)
        return (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/2 block size-2 rounded-full"
            style={{ background: 'radial-gradient(circle, #FFE7A8 0%, #C9A24B 60%, transparent 75%)', marginLeft: -4, marginTop: -4 }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={{ x: Math.cos(a) * r, y: Math.sin(a) * r, opacity: [0, 1, 0], scale: [0.4, 1.2, 0.6] }}
            transition={{ duration: 1.1, delay: 0.15 + (i % 4) * 0.04, ease: 'easeOut' }}
          />
        )
      })}
    </div>
  )
}
