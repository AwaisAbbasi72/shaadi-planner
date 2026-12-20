import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { guideSrc } from './Guide'
import {
  GLIDE,
  OPENING_KIND,
  getOpeningPhase,
  setOpeningPhase,
  useOpeningHolds,
  useOpeningPhase,
  type OpeningKind,
} from '../lib/opening'

/*
 * Opening animation on every full page load (src/lib/opening.ts decides which version):
 * the gold rings draw in on a dusk maroon layer, the logo scales in with a soft gold glow,
 * then the layer leaves and the logo glides into the page header.
 * On the welcome page's first visit the layer is the maroon damask curtain that sweeps open.
 */

// Seconds. `min` (ms) is how long the animation plays before the layer may leave;
// `settle` (ms) is how long after that the page keeps its rise-in / glide styles.
const TIMING: Record<OpeningKind, { draw: number; ring2: number; pop: number; title: number; min: number; exit: number; settle: number }> = {
  curtain: { draw: 0.55, ring2: 0.12, pop: 0.05, title: 0.3, min: 1150, exit: 0.4, settle: 1000 },
  full: { draw: 0.6, ring2: 0.15, pop: 0.1, title: 0.45, min: 1000, exit: 0.5, settle: 1050 },
  quick: { draw: 0.28, ring2: 0.05, pop: 0, title: 0.08, min: 340, exit: 0.34, settle: 700 },
  reduced: { draw: 0, ring2: 0, pop: 0, title: 0, min: 250, exit: 0.3, settle: 350 },
}
// Never hold the screen longer than this, even if the data is still on its way (the skeleton shows instead)
const CAP_MS = 4000

const DUSK_BG = 'radial-gradient(130% 95% at 50% 42%, #8A2633 0%, #681B29 40%, #43202D 72%, #2E2A38 100%)'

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

const SWEEP = { duration: 0.75, ease: [0.7, 0, 0.2, 1] as const, delay: 0.5 }
const DRAW_EASE = [0.65, 0, 0.35, 1] as const

/**
 * A logo part that, while the opening hands over, shares its layout with the opening's logo,
 * so the big logo glides into this spot. Plain markup the rest of the time.
 */
export function BrandGlide({ id, on, className, children }: { id: 'brand-rings' | 'brand-title'; on: boolean; className?: string; children: ReactNode }) {
  return on ? (
    <motion.span layoutId={id} transition={GLIDE} className={className}>
      {children}
    </motion.span>
  ) : (
    <span className={className}>{children}</span>
  )
}

/** The two gold rings from the logo (static). */
export function Rings({ size, light = false }: { size: number; light?: boolean }) {
  return (
    <svg width={size} height={(size * 22) / 30} viewBox="0 0 30 22" fill="none" aria-hidden>
      <circle cx="11" cy="12" r="8" stroke="#C9A24B" strokeWidth="2.4" />
      <circle cx="19" cy="12" r="8" stroke={light ? '#E8C979' : '#B8902F'} strokeWidth="2.4" />
      <path d="M19 1.5l1.4 1.8L19 5l-1.4-1.7z" fill={light ? '#E8C979' : '#C9A24B'} />
    </svg>
  )
}

/** Welcome page header logo: a frosted pill. The opening's logo glides into it. */
export function BrandPill() {
  const phase = useOpeningPhase()
  const glide = phase === 'reveal'
  return (
    <motion.div className="glass inline-flex rounded-full" initial={glide ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      <Link to="/welcome" aria-label="Shaadi Planner, welcome page" className="tap flex min-h-11 items-center gap-2 rounded-full pl-3 pr-4">
        <BrandGlide id="brand-rings" on={glide} className="flex">
          <Rings size={28} />
        </BrandGlide>
        <BrandGlide id="brand-title" on={glide} className="display text-[1.2rem] font-semibold leading-none text-maroon">
          Shaadi Planner
        </BrandGlide>
      </Link>
    </motion.div>
  )
}

/** Mounted once at the root. Plays on a full page load only, never on in-app navigation. */
export default function Opening() {
  const kind = OPENING_KIND
  const phase = useOpeningPhase()
  const holds = useOpeningHolds()
  const [played, setPlayed] = useState(false)

  const reveal = useCallback(() => {
    if (!kind || getOpeningPhase() !== 'cover') return
    setOpeningPhase('reveal')
    window.setTimeout(() => setOpeningPhase('done'), TIMING[kind].settle)
  }, [kind])

  useEffect(() => {
    if (!kind) return
    const min = window.setTimeout(() => setPlayed(true), TIMING[kind].min)
    const cap = window.setTimeout(reveal, CAP_MS)
    const onKey = (e: KeyboardEvent) => {
      if (getOpeningPhase() !== 'cover') return
      if (e.key === 'Escape') {
        // Only skip the opening: don't also close a sheet underneath
        e.stopPropagation()
        reveal()
      } else if (e.key === 'Tab') reveal()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      clearTimeout(min)
      clearTimeout(cap)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [kind, reveal])

  // Leave as soon as the animation has played AND the page has its data
  useEffect(() => {
    if (played && holds === 0) reveal()
  }, [played, holds, reveal])

  if (!kind) return null
  return <AnimatePresence>{phase === 'cover' && <Layer key="opening" kind={kind} onSkip={reveal} />}</AnimatePresence>
}

function Layer({ kind, onSkip }: { kind: OpeningKind; onSkip: () => void }) {
  const t = TIMING[kind]
  const slides = kind === 'full' || kind === 'quick'
  return (
    <motion.div
      aria-hidden
      onClick={onSkip}
      className="opening-layer fixed inset-0 z-[90] cursor-default select-none overflow-hidden"
      style={kind === 'curtain' ? undefined : { background: DUSK_BG }}
      exit={
        slides
          ? { opacity: 0, y: '-5%', transition: { duration: t.exit, ease: [0.4, 0, 0.2, 1] } }
          : { opacity: 0, transition: { duration: t.exit, ease: 'easeOut' } }
      }
    >
      {kind === 'curtain' && <Curtain />}

      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pb-[8vh]">
        <Logo kind={kind} />
      </div>

      {kind === 'curtain' && <PeekingGuides />}

      {(kind === 'full' || kind === 'curtain') && (
        <motion.p
          className="absolute inset-x-0 bottom-[max(env(safe-area-inset-bottom),1.75rem)] text-center text-sm font-semibold text-ivory/80 [text-shadow:0_1px_8px_rgb(30_14_20/0.6)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.6 }}
        >
          Tap anywhere to skip
        </motion.p>
      )}
    </motion.div>
  )
}

/** Gold rings drawing themselves, the name, and a soft gold glow behind them. */
function Logo({ kind }: { kind: OpeningKind }) {
  const t = TIMING[kind]
  const still = kind === 'reduced'
  const quick = kind === 'quick'
  const from = <T,>(v: T) => (still ? false : v)

  return (
    <div className="relative flex flex-col items-center">
      {/* soft gold glow */}
      <motion.div
        className="pointer-events-none absolute -inset-x-24 -inset-y-28 rounded-full"
        style={{ background: 'radial-gradient(closest-side, rgb(232 201 121 / 0.36) 0%, rgb(201 162 75 / 0.14) 45%, transparent 100%)' }}
        initial={from({ opacity: 0, scale: 0.6 })}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: quick ? 0.35 : 0.9, delay: quick ? 0 : 0.3, ease: 'easeOut' }}
      />

      <motion.div
        className="relative flex items-center gap-3 md:gap-4"
        initial={from({ scale: quick ? 0.9 : 0.8 })}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', bounce: 0, duration: quick ? 0.35 : 0.8, delay: t.pop }}
      >
        <motion.span layoutId="brand-rings" className="flex">
          <svg
            viewBox="0 0 30 22"
            fill="none"
            aria-hidden
            className="h-auto w-[3.6rem] overflow-visible md:w-[4.5rem]"
            style={{ filter: 'drop-shadow(0 0 8px rgb(232 201 121 / 0.6))' }}
          >
            {/* each ring is drawn from the top */}
            <motion.path
              d="M11 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16"
              stroke="#E8C979"
              strokeWidth="2.4"
              strokeLinecap="round"
              initial={from({ pathLength: 0, opacity: 0 })}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ pathLength: { duration: t.draw, ease: DRAW_EASE }, opacity: { duration: 0.05 } }}
            />
            <motion.path
              d="M19 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16"
              stroke="#C9A24B"
              strokeWidth="2.4"
              strokeLinecap="round"
              initial={from({ pathLength: 0, opacity: 0 })}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ pathLength: { duration: t.draw, ease: DRAW_EASE, delay: t.ring2 }, opacity: { duration: 0.05, delay: t.ring2 } }}
            />
            <motion.path
              d="M19 1.5l1.4 1.8L19 5l-1.4-1.7z"
              fill="#F3DCA0"
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              initial={from({ scale: 0, opacity: 0 })}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', bounce: 0.4, duration: 0.4, delay: t.draw + t.ring2 - 0.05 }}
            />
          </svg>
        </motion.span>

        <motion.span layoutId="brand-title" className="flex">
          <motion.span
            className="display block text-[clamp(2.1rem,9vw,3.25rem)] font-semibold leading-none text-ivory [text-shadow:0_2px_18px_rgb(30_14_20/0.45)]"
            initial={from({ opacity: 0, x: -10 })}
            animate={{ opacity: 1, x: 0 }}
            // Where the header has no name to glide into (phones), don't leave a ghost over the page
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: quick ? 0.25 : 0.5, delay: t.title, ease: 'easeOut' }}
          >
            Shaadi Planner
          </motion.span>
        </motion.span>
      </motion.div>

      {!quick && (
        <motion.p
          className="relative mt-3 text-base font-semibold text-gold-light md:text-lg"
          initial={from({ opacity: 0, y: 6 })}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          transition={{ duration: 0.45, delay: 0.6, ease: 'easeOut' }}
        >
          Plan your shaadi, beautifully
        </motion.p>
      )}
    </div>
  )
}

/** Welcome page, first visit: the maroon damask curtain, split on the diagonal, sweeps apart. */
function Curtain() {
  return (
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
  )
}

/** Munna peeks in from the left, Guddi from the right, both waving, as the curtain opens. */
function PeekingGuides() {
  return (
    <>
      <motion.img
        src={guideSrc('munna', 'wave')}
        alt=""
        className="absolute left-0 top-[60%] w-[clamp(120px,30vw,230px)] drop-shadow-xl md:top-[54%]"
        initial={{ x: '-110%', rotate: 14 }}
        animate={{ x: '-16%', rotate: [6, -3, 6] }}
        exit={{ x: '-110%', transition: { duration: 0.35, ease: 'easeIn' } }}
        transition={{ x: { type: 'spring', bounce: 0.25, duration: 0.6, delay: 0.7 }, rotate: { duration: 1.1, delay: 0.78, repeat: Infinity, ease: 'easeInOut' } }}
      />
      <motion.img
        src={guideSrc('guddi', 'wave')}
        alt=""
        className="absolute right-0 top-[60%] w-[clamp(120px,30vw,230px)] drop-shadow-xl md:top-[54%]"
        initial={{ x: '110%', rotate: -14 }}
        animate={{ x: '16%', rotate: [-6, 3, -6] }}
        exit={{ x: '110%', transition: { duration: 0.35, ease: 'easeIn' } }}
        transition={{ x: { type: 'spring', bounce: 0.25, duration: 0.6, delay: 0.78 }, rotate: { duration: 1.1, delay: 0.86, repeat: Infinity, ease: 'easeInOut' } }}
      />
    </>
  )
}
