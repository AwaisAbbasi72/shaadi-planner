import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import ShaadiCompanion, { type CompanionState } from './ShaadiCompanion'
import { spring } from '../lib/motion'

export type ToastMsg = { state: CompanionState; text: string } | null

export function useToast() {
  const [toast, setToast] = useState<ToastMsg>(null)
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(id)
  }, [toast])
  return [toast, setToast] as const
}

/** A short message from the companion at the top of the screen. */
export default function Toast({ toast }: { toast: ToastMsg }) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={spring}
          className="fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[60] flex justify-center px-4"
        >
          <div className="surface flex max-w-md items-center gap-3 rounded-full py-1.5 pl-1.5 pr-5">
            <ShaadiCompanion key={toast.text} state={toast.state} size={44} />
            <span className="font-semibold leading-snug text-ink">{toast.text}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
