import { useEffect, useState } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'

/*
 * Ambient motion over the courtyard art (GUIDES.md §3). Everything moves with transform and opacity only.
 * Pieces marked `ambient-half` are hidden on small phones; `ambient-wide` only shows from 768px.
 * All of it stops with reduced motion, and pauses while the tab is hidden.
 */

// Soft gold sparkles floating up (positions as % of the viewport)
const SPARKLES = [
  { left: '12%', top: '30%', dur: '10s', delay: '0s', dx: '10px' },
  { left: '28%', top: '62%', dur: '12s', delay: '-3s', dx: '-8px' },
  { left: '55%', top: '22%', dur: '11s', delay: '-6s', dx: '6px' },
  { left: '72%', top: '48%', dur: '13s', delay: '-1.5s', dx: '-12px' },
  { left: '86%', top: '18%', dur: '9s', delay: '-4.5s', dx: '8px' },
  { left: '42%', top: '80%', dur: '14s', delay: '-8s', dx: '10px' },
  { left: '6%', top: '70%', dur: '12.5s', delay: '-2s', dx: '-6px' },
  { left: '63%', top: '70%', dur: '10.5s', delay: '-7s', dx: '9px' },
  { left: '35%', top: '40%', dur: '15s', delay: '-11s', dx: '-10px' },
  { left: '93%', top: '58%', dur: '11.5s', delay: '-5s', dx: '-7px' },
]

// Marigold petals: each falls with its own drift while the inner petal sways and turns over
const PETALS = [
  { left: '6%', fall: '19s', sway: '4.2s', delay: '-2s', size: 11, hue: '#F2A33A', drift: '40px' },
  { left: '15%', fall: '24s', sway: '5.4s', delay: '-17s', size: 9, hue: '#E8892B', drift: '-30px' },
  { left: '24%', fall: '23s', sway: '5.1s', delay: '-14s', size: 10, hue: '#F6B84A', drift: '-20px' },
  { left: '33%', fall: '20s', sway: '4.7s', delay: '-9s', size: 12, hue: '#EE9A35', drift: '30px' },
  { left: '42%', fall: '21s', sway: '4.6s', delay: '-7s', size: 12, hue: '#F6B84A', drift: '50px' },
  { left: '51%', fall: '26s', sway: '5.6s', delay: '-19s', size: 10, hue: '#EE9A35', drift: '-40px' },
  { left: '59%', fall: '22s', sway: '4.9s', delay: '-3s', size: 9, hue: '#E8892B', drift: '25px' },
  { left: '67%', fall: '20s', sway: '4.4s', delay: '-4s', size: 11, hue: '#F2A33A', drift: '-35px' },
  { left: '75%', fall: '25s', sway: '5.2s', delay: '-12s', size: 10, hue: '#F6B84A', drift: '20px' },
  { left: '82%', fall: '24s', sway: '5.3s', delay: '-11s', size: 9, hue: '#E8892B', drift: '35px' },
  { left: '89%', fall: '21s', sway: '4.5s', delay: '-6s', size: 11, hue: '#EE9A35', drift: '-25px' },
  { left: '96%', fall: '22s', sway: '4.8s', delay: '-16s', size: 12, hue: '#F6B84A', drift: '-45px' },
]

/** Pauses CSS animations while the tab is hidden (saves battery on phones). */
function useTabHidden() {
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden)
  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return hidden
}

/** Fixed illustrated twilight courtyard behind every screen, with overlay and slow ambient motion. */
export default function Backdrop() {
  const reduce = useReducedMotion()
  const hidden = useTabHidden()
  const { scrollY } = useScroll()
  // Slight parallax: the art drifts up a little as content scrolls
  const y = useTransform(scrollY, [0, 2000], [0, -60], { clamp: true })
  // The lights and petals drift a touch less than the art, for a hint of depth
  const yNear = useTransform(scrollY, [0, 2000], [0, -30], { clamp: true })

  return (
    <div aria-hidden className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-dusk ${hidden ? 'ambient-paused' : ''}`}>
      <motion.div className="absolute -inset-y-[60px] inset-x-0" style={reduce ? undefined : { y }}>
        <picture>
          <source media="(min-width: 768px), (orientation: landscape)" srcSet="/art/bg-courtyard-wide.webp" type="image/webp" />
          <img
            src="/art/bg-courtyard-tall.webp"
            alt=""
            fetchPriority="high"
            decoding="async"
            className="size-full object-cover object-[50%_40%]"
          />
        </picture>
      </motion.div>

      {/* Big soft glows, where the string lights sit in the art */}
      <div className="lantern-glow left-[58%] top-[6%] size-56 md:left-[66%] md:top-[2%] md:size-80" />
      <div className="lantern-glow left-[-6%] top-[38%] size-44 [animation-delay:2s] md:left-[8%] md:top-[18%]" />
      <div className="lantern-glow ambient-half left-[70%] top-[52%] size-36 [animation-delay:3.4s] [animation-duration:6s] md:left-[84%] md:top-[40%] md:size-48" />

      {/* A slow band of light sweeping across the sky */}
      <div className="sky">
        <span className="sky-shimmer" />
      </div>

      {/* Readability overlay: dusk maroon/slate at the top, ivory haze at the bottom */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgb(58 30 44 / 0.42) 0%, rgb(46 58 70 / 0.22) 40%, rgb(251 246 238 / 0.08) 70%, rgb(251 246 238 / 0.28) 100%)',
        }}
      />

      <motion.div className="absolute inset-0" style={reduce ? undefined : { y: yNear }}>
        <LightString count={16} y0={4} sag={30} height="13vh" dur="9s" />
        <LightString count={12} y0={2} sag={55} height="22vh" dur="11s" delay="-4s" className="ambient-wide" dim />

        <Lantern left="9%" cord="7vh" dur="6s" delay="-1s" />
        <Lantern left="86%" cord="12vh" dur="7s" delay="-3s" />
        <Lantern left="38%" cord="4vh" dur="5.5s" delay="-2s" className="ambient-wide" small />
        <Lantern left="64%" cord="9vh" dur="6.5s" delay="-4.5s" className="ambient-half" small />

        {PETALS.map((p, i) => (
          <span
            key={i}
            className={`petal-fall ${i % 2 ? 'ambient-half' : ''}`}
            style={{ left: p.left, ['--fall' as string]: p.fall, ['--delay' as string]: p.delay, ['--drift' as string]: p.drift }}
          >
            <span
              className="petal"
              style={{ width: p.size + 4, height: (p.size + 4) * 0.62, background: p.hue, ['--sway' as string]: p.sway, ['--delay' as string]: p.delay }}
            />
          </span>
        ))}
      </motion.div>

      {SPARKLES.map((s, i) => (
        <span
          key={i}
          className={`sparkle ${i % 2 ? 'ambient-half' : ''}`}
          style={{ left: s.left, top: s.top, ['--dur' as string]: s.dur, ['--delay' as string]: s.delay, ['--dx' as string]: s.dx }}
        />
      ))}
    </div>
  )
}

/**
 * A string of fairy lights sagging across the top. The whole string sways slowly from its ends;
 * each bulb hangs on a short cord, swings a little and twinkles at its own pace.
 * y0 and sag are percentages of the string's height.
 */
function LightString({
  count,
  y0,
  sag,
  height,
  dur,
  delay = '0s',
  className = '',
  dim = false,
}: {
  count: number
  y0: number
  sag: number
  height: string
  dur: string
  delay?: string
  className?: string
  dim?: boolean
}) {
  return (
    <div className={`light-string ${className}`} style={{ height, ['--dur' as string]: dur, ['--delay' as string]: delay }}>
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={`M0 ${y0} Q50 ${y0 + 2 * sag} 100 ${y0}`} fill="none" stroke="rgb(30 22 26 / 0.55)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count
        return (
          <span
            key={i}
            className={`bulb ${i % 2 ? 'ambient-half' : ''}`}
            style={{
              left: `${t * 100}%`,
              top: `${y0 + 4 * sag * t * (1 - t)}%`,
              ['--swing' as string]: `${2.6 + ((i * 5) % 7) * 0.35}s`,
              ['--delay' as string]: `${-((i * 3) % 7) * 0.41}s`,
            }}
          >
            <span
              className={`fairy-light ${dim ? 'fairy-dim' : ''}`}
              style={{ ['--dur' as string]: `${2.2 + ((i * 7) % 5) * 0.55}s`, ['--delay' as string]: `${-((i * 3) % 7) * 0.37}s` }}
            />
          </span>
        )
      })}
    </div>
  )
}

/** A small paper lantern on a cord that glows and gently swings. */
function Lantern({ left, cord, dur, delay, className = '', small = false }: { left: string; cord: string; dur: string; delay: string; className?: string; small?: boolean }) {
  const w = small ? 20 : 28
  return (
    <div className={`lantern ${className}`} style={{ left, ['--dur' as string]: dur, ['--delay' as string]: delay }}>
      <span className="block w-px bg-[rgb(30_22_26/0.6)]" style={{ height: cord, marginLeft: w / 2 - 0.5 }} />
      <span className="lantern-halo" style={{ width: w * 4, height: w * 4, left: -w * 1.5, top: `calc(${cord} - ${w * 1.36}px)` }} />
      <svg width={w} height={w * (48 / 28)} viewBox="0 0 28 48" className="relative block">
        <path d="M10 1h8l2 5H8z" fill="#C9A24B" />
        <rect x="5" y="6" width="18" height="25" rx="7" fill="#8E2A33" />
        <rect x="7.5" y="8" width="13" height="21" rx="5.5" className="lantern-flame" fill="#FFD27A" />
        <path d="M11 6.5v24M17 6.5v24" stroke="#7A1F2B" strokeOpacity="0.55" strokeWidth="1.2" />
        <path d="M8 31h12l-2 4h-8z" fill="#C9A24B" />
        <path d="M14 35v8" stroke="#E8C979" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="14" cy="44.5" r="2" fill="#E8892B" />
      </svg>
    </div>
  )
}
