import { useEffect } from 'react'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import { guideSrc } from './Guide'

const SEEN_KEY = 'shaadi.introSeen'

/** Play the opening only on the first visit per browser session, and never with reduced motion. */
export function shouldPlayIntro(): boolean {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return !sessionStorage.getItem(SEEN_KEY)
  } catch {
    return false
  }
}

// Soft gold damask on the maroon curtain: an ogee with a small flower, drawn as one SVG tile
const DAMASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='72' height='96' viewBox='0 0 72 96'>
    <g fill='none' stroke='#E3C27A' stroke-opacity='0.3' stroke-width='1.3' stroke-linecap='round'>
      <path d='M36 6c11 11 20 20 20 42S47 79 36 90C25 79 16 70 16 48S25 17 36 6z'/>
      <path d='M36 24c5 6 9 13 9 24s-4 18-9 24c-5-6-9-13-9-24s4-18 9-24z'/>
      <path d='M36 38c3 3 3 7 0 10-3-3-3-7 0-10zM36 58c3-3 3-7 0-10-3 3-3 7 0 10zM26 48c3-3 7-3 10 0-3 3-7 3-10 0zM46 48c-3-3-7-3-10 0 3 3 7 3 10 0z'/>
      <path d='M0 0c7 9 12 16 12 24M72 0c-7 9-12 16-12 24M0 96c7-9 12-16 12-24M72 96c-7-9-12-16-12-24'/>
      <path d='M0 36c5 4 5 20 0 24M72 36c-5 4-5 20 0 24'/>
    </g>
    <g fill='#E3C27A' fill-opacity='0.26'>
      <circle cx='36' cy='48' r='2.4'/><circle cx='0' cy='48' r='2.6'/><circle cx='72' cy='48' r='2.6'/><circle cx='36' cy='0' r='2'/><circle cx='36' cy='96' r='2'/>
    </g>
  </svg>`,
)}")`

const CURTAIN_BG = [
  DAMASK,
  // soft vertical folds
  'repeating-linear-gradient(90deg, rgb(0 0 0 / 0.16) 0px, rgb(255 255 255 / 0.05) 30px, rgb(0 0 0 / 0.16) 60px)',
  'radial-gradient(ellipse at 50% 40%, #93303B 0%, #6E1A26 55%, #4E1019 100%)',
].join(', ')

const SWEEP = { duration: 0.8, ease: [0.7, 0, 0.2, 1] as const, delay: 0.12 }

/** The two gold rings from the logo. */
function Rings({ size }: { size: number }) {
  return (
    <svg width={size} height={(size * 22) / 30} viewBox="0 0 30 22" fill="none" aria-hidden>
      <circle cx="11" cy="12" r="8" stroke="#C9A24B" strokeWidth="2.4" />
      <circle cx="19" cy="12" r="8" stroke="#B8902F" strokeWidth="2.4" />
      <path d="M19 1.5l1.4 1.8L19 5l-1.4-1.7z" fill="#C9A24B" />
    </svg>
  )
}

/**
 * Frosted glass pill logo. The big one sits in the middle of the opening; the small one lives in the
 * welcome page header. They share a layoutId, so the logo glides from one place to the other.
 */
export function BrandPill({ big = false }: { big?: boolean }) {
  if (big) {
    return (
      <motion.div layoutId="brand-pill" className="glass flex items-center gap-3 rounded-full py-3 pl-4 pr-6 md:gap-4 md:py-4 md:pl-5 md:pr-8">
        <motion.span layoutId="brand-rings" className="flex">
          <Rings size={46} />
        </motion.span>
        <span>
          <motion.span layoutId="brand-title" className="display block text-[1.7rem] font-semibold leading-none text-maroon md:text-[2.2rem]">
            Shaadi Planner
          </motion.span>
          <span className="mt-1 block text-sm font-semibold text-ink/75 md:text-base">Plan your shaadi, beautifully</span>
        </span>
      </motion.div>
    )
  }
  return (
    <motion.div layoutId="brand-pill" className="glass inline-flex rounded-full">
      <Link to="/welcome" aria-label="Shaadi Planner, welcome page" className="tap flex min-h-11 items-center gap-2 rounded-full pl-3 pr-4">
        <motion.span layoutId="brand-rings" className="flex">
          <Rings size={28} />
        </motion.span>
        <motion.span layoutId="brand-title" className="display text-[1.2rem] font-semibold leading-none text-maroon">
          Shaadi Planner
        </motion.span>
      </Link>
    </motion.div>
  )
}

/**
 * Opening animation for the welcome page (about 1.6 s): a maroon damask curtain sweeps open diagonally,
 * the glass logo appears, Munna and Guddi peek in waving, then `onDone` lets the page take over.
 * Render it inside <AnimatePresence> so it can fade out.
 */
export default function Intro({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1')
    } catch {
      /* ignore */
    }
    const t = window.setTimeout(onDone, 1150)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDone()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onDone])

  return (
    <motion.div className="fixed inset-0 z-[70] overflow-hidden" exit={{ opacity: 0, transition: { duration: 0.35, delay: 0.1 } }}>
      {/* Curtain: two halves split along the diagonal, sweeping apart */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <motion.div
          className="absolute inset-0"
          style={{ background: CURTAIN_BG, clipPath: 'polygon(0 0, 100% 0, 0 100%)' }}
          initial={{ x: 0, y: 0 }}
          animate={{ x: '-102%', y: '-102%' }}
          transition={SWEEP}
        />
        <motion.div
          className="absolute inset-0"
          style={{ background: CURTAIN_BG, clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }}
          initial={{ x: 0, y: 0 }}
          animate={{ x: '102%', y: '102%' }}
          transition={SWEEP}
        >
          {/* gold seam along the split */}
          <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <line x1="100" y1="0" x2="0" y2="100" stroke="#E3C27A" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </svg>
        </motion.div>
      </div>

      {/* Munna peeks in from the left, Guddi from the right, both waving */}
      <motion.img
        aria-hidden
        src={guideSrc('munna', 'wave')}
        alt=""
        className="absolute left-0 top-[58%] w-[clamp(120px,30vw,230px)] drop-shadow-xl md:top-[52%]"
        initial={{ x: '-110%', rotate: 14 }}
        animate={{ x: '-16%', rotate: [6, -3, 6] }}
        exit={{ x: '-110%', transition: { duration: 0.35, ease: 'easeIn' } }}
        transition={{ x: { type: 'spring', bounce: 0.25, duration: 0.6, delay: 0.42 }, rotate: { duration: 1.1, delay: 0.5, repeat: Infinity, ease: 'easeInOut' } }}
      />
      <motion.img
        aria-hidden
        src={guideSrc('guddi', 'wave')}
        alt=""
        className="absolute right-0 top-[58%] w-[clamp(120px,30vw,230px)] drop-shadow-xl md:top-[52%]"
        initial={{ x: '110%', rotate: -14 }}
        animate={{ x: '16%', rotate: [-6, 3, -6] }}
        exit={{ x: '110%', transition: { duration: 0.35, ease: 'easeIn' } }}
        transition={{ x: { type: 'spring', bounce: 0.25, duration: 0.6, delay: 0.5 }, rotate: { duration: 1.1, delay: 0.6, repeat: Infinity, ease: 'easeInOut' } }}
      />

      {/* The logo */}
      <div className="absolute inset-x-0 top-[30%] flex justify-center px-4 md:top-[32%]">
        <motion.div initial={{ opacity: 0, scale: 0.85, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', bounce: 0.2, duration: 0.55, delay: 0.32 }}>
          <BrandPill big />
        </motion.div>
      </div>

      <button
        type="button"
        onClick={onDone}
        className="tap glass absolute right-4 top-[max(env(safe-area-inset-top),1rem)] inline-flex min-h-11 items-center rounded-full px-5 font-semibold text-ink md:right-8"
      >
        Skip
      </button>
    </motion.div>
  )
}
