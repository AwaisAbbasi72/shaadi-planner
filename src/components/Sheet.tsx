import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react'
import { sheetSpring, spring } from '../lib/motion'
import { useMediaQuery } from '../lib/useMediaQuery'

interface Props {
  open: boolean
  onClose: () => void
  label: string
  children: ReactNode
  /** Tall sheets (questionnaire) fill most of a phone screen; short ones size to content. */
  tall?: boolean
}

// Apple's momentum projection, so a flick down dismisses even if it was short
const project = (v: number, d = 0.998) => ((v / 1000) * d) / (1 - d)

/** Glass bottom sheet on phones, centred glass dialog from 768px up. */
export default function Sheet({ open, onClose, label, children, tall }: Props) {
  const wide = useMediaQuery('(min-width: 768px)')
  const drag = useDragControls()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y + project(info.velocity.y) > 180) onClose()
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="presentation">
          <motion.div
            className="absolute inset-0 bg-ink/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className={`surface relative flex w-full flex-col overflow-hidden rounded-t-[2rem] md:max-w-xl md:rounded-[2rem] ${
              tall ? 'h-[92dvh] md:h-[min(46rem,90dvh)]' : 'max-h-[92dvh]'
            }`}
            {...(wide
              ? {
                  initial: { opacity: 0, scale: 0.94, filter: 'blur(8px)' },
                  animate: { opacity: 1, scale: 1, filter: 'blur(0px)' },
                  exit: { opacity: 0, scale: 0.96, filter: 'blur(6px)' },
                  transition: spring,
                }
              : {
                  initial: { y: '100%' },
                  animate: { y: 0 },
                  exit: { y: '100%' },
                  transition: sheetSpring,
                  drag: 'y' as const,
                  dragControls: drag,
                  dragListener: false,
                  dragConstraints: { top: 0, bottom: 0 },
                  dragElastic: { top: 0.05, bottom: 0.9 },
                  onDragEnd,
                })}
          >
            {!wide && (
              <div
                className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center"
                onPointerDown={(e) => drag.start(e)}
                aria-hidden
              >
                <span className="h-1.5 w-10 rounded-full bg-ink/20" />
              </div>
            )}
            {children}
          </motion.section>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
