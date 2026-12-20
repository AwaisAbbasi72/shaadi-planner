import { createContext, useContext, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { spring } from '../lib/motion'
import type { Side } from '../lib/types'

/** The two guides: Munna for the groom's side (and the demo), Guddi for the bride's side. */
export type GuideName = 'munna' | 'guddi'
export type Pose =
  | 'wave'
  | 'namaste'
  | 'celebrate'
  | 'excited'
  | 'surprised'
  | 'thinking'
  | 'reassuring'
  | 'relieved'
  | 'thumbs_up'
  | 'curious'
  | 'blushing'
  | 'sleepy'

export const GUIDE_NAMES: Record<GuideName, string> = { munna: 'Munna', guddi: 'Guddi' }

// Guddi doesn't have every pose: fall back as GUIDES.md says
const GUDDI_FALLBACK: Partial<Record<Pose, Pose>> = {
  thumbs_up: 'celebrate',
  curious: 'thinking',
  blushing: 'namaste',
  sleepy: 'relieved',
}

const MOOD: Record<Pose, string> = {
  wave: 'waving hello',
  namaste: 'greeting you with folded hands',
  celebrate: 'cheering with both arms up',
  excited: 'bouncing with excitement',
  surprised: 'looking happily surprised',
  thinking: 'thinking it over',
  reassuring: 'smiling gently and reassuringly',
  relieved: 'looking relieved and happy',
  thumbs_up: 'giving a thumbs up',
  curious: 'looking around curiously',
  blushing: 'blushing shyly',
  sleepy: 'looking sleepy',
}

export function guideFor(side: Side | null | undefined): GuideName {
  return side === 'bride' ? 'guddi' : 'munna'
}

/** The pose that is actually drawn for this guide (Guddi's missing poses fall back). */
export function resolvePose(who: GuideName, pose: Pose): Pose {
  return who === 'guddi' ? GUDDI_FALLBACK[pose] ?? pose : pose
}

export function guideSrc(who: GuideName, pose: Pose) {
  return `/guides/${who}-${resolvePose(who, pose)}.webp`
}

// Which guide "auto" means on this screen (set from wedding.side). Munna by default.
const GuideCtx = createContext<GuideName>('munna')

export function GuideProvider({ side, who, children }: { side?: Side | null; who?: GuideName; children: ReactNode }) {
  return <GuideCtx.Provider value={who ?? guideFor(side)}>{children}</GuideCtx.Provider>
}

export function useGuide(): GuideName {
  return useContext(GuideCtx)
}

/** True between 11 PM and 5 AM: late-night planning gets the sleepy pose. */
export function isLateNight(d = new Date()) {
  const h = d.getHours()
  return h >= 23 || h < 5
}

export interface GuideProps {
  pose: Pose
  who?: GuideName | 'auto'
  /** Short speech-bubble line. */
  say?: string
  /** Show the guide's name above the bubble line. */
  named?: boolean
  /** Diameter in px (the image is round). */
  size?: number
  /** Which side the speech bubble sits on. */
  bubble?: 'left' | 'right' | 'top' | 'bottom'
  /** Load straight away (above the fold) instead of lazily. */
  eager?: boolean
  className?: string
  /** Change this to replay the celebrate sparkle burst (e.g. once per saved entry). */
  burstKey?: string | number
}

/** Munna or Guddi. Springs in once, crossfades between poses, bursts sparkles when celebrating. */
export default function Guide({ pose, who = 'auto', say, named, size = 96, bubble = 'left', eager, className = '', burstKey }: GuideProps) {
  const ctx = useGuide()
  const name = who === 'auto' ? ctx : who
  const shown = resolvePose(name, pose)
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
            key={`${name}-${shown}`}
            src={guideSrc(name, shown)}
            alt={`${GUIDE_NAMES[name]} ${MOOD[shown]}`}
            width={size}
            height={size}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
            className="absolute inset-0 size-full select-none rounded-full drop-shadow-[0_10px_18px_rgb(46_58_70/0.35)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          />
        </AnimatePresence>
        {shown === 'celebrate' && !reduce && <Burst key={burstKey ?? 'burst'} size={size} />}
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
            {named && <span className="eyebrow block text-maroon">{GUIDE_NAMES[name]}</span>}
            {say}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

/** A short one-off burst of gold sparkles around the guide. */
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
