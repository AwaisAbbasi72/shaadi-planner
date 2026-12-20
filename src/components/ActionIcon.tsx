import { useEffect, useRef } from 'react'
import { motion, useAnimationControls, useReducedMotion } from 'motion/react'

export type ActionKind = 'send' | 'share' | 'save' | 'delete' | 'whatsapp'

const WHATSAPP =
  'M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z'

/**
 * A small icon for a main action that plays its own animation when its button (or link) is tapped:
 * send: the paper plane flies off · share: the arrow lifts · save: the tick draws ·
 * delete: the bin lid opens · whatsapp: the bubble pops. Nothing moves with reduced motion.
 */
export default function ActionIcon({ kind, size = 20, className = '' }: { kind: ActionKind; size?: number; className?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const reduce = useReducedMotion()
  const whole = useAnimationControls()
  const part = useAnimationControls()

  useEffect(() => {
    const host = ref.current?.closest('button, a')
    if (!host || reduce) return
    const play = async () => {
      switch (kind) {
        case 'send':
          await whole.start({ x: 16, y: -16, rotate: -12, opacity: 0, transition: { duration: 0.32, ease: [0.4, 0, 0.9, 0.6] } })
          whole.set({ x: -12, y: 12, rotate: 0 })
          await whole.start({ x: 0, y: 0, opacity: 1, transition: { type: 'spring', bounce: 0.2, duration: 0.45 } })
          break
        case 'share':
          await part.start({ y: [0, -5, 0], transition: { duration: 0.5, ease: 'easeOut' } })
          break
        case 'save':
          part.set({ pathLength: 0 })
          await part.start({ pathLength: 1, transition: { duration: 0.4, ease: 'easeOut' } })
          break
        case 'delete':
          await part.start({ rotate: [0, -32, -32, 0], y: [0, -1.5, -1.5, 0], transition: { duration: 0.65, times: [0, 0.3, 0.7, 1], ease: 'easeInOut' } })
          break
        case 'whatsapp':
          await whole.start({ scale: [1, 1.32, 0.9, 1.06, 1], transition: { duration: 0.5, ease: 'easeOut' } })
          break
      }
    }
    host.addEventListener('click', play)
    return () => host.removeEventListener('click', play)
  }, [kind, reduce, whole, part])

  const common = { stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' }

  return (
    <motion.svg ref={ref} animate={whole} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 overflow-visible ${className}`}>
      {kind === 'send' && (
        <>
          <path d="M21.5 2.5 10.5 13.5" {...common} />
          <path d="M21.5 2.5 14.5 21.5l-4-8-8-4z" {...common} fill="currentColor" fillOpacity={0.12} />
        </>
      )}
      {kind === 'share' && (
        <>
          <path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" {...common} />
          <motion.g animate={part}>
            <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" {...common} />
          </motion.g>
        </>
      )}
      {kind === 'save' && <motion.path d="M4.5 12.5l5 5L19.5 7" {...common} strokeWidth={2.6} initial={{ pathLength: 1 }} animate={part} />}
      {kind === 'delete' && (
        <>
          <motion.g animate={part} style={{ originX: 0, originY: 1 }}>
            <path d="M4 7h16M9.5 7V4.5h5V7" {...common} />
          </motion.g>
          <path d="M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5" {...common} />
        </>
      )}
      {kind === 'whatsapp' && <path d={WHATSAPP} fill="currentColor" />}
    </motion.svg>
  )
}
