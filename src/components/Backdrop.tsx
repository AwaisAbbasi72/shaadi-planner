import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'

// A few slow gold sparkles drifting up (positions as % of viewport)
const SPARKLES = [
  { left: '12%', top: '30%', dur: '10s', delay: '0s', dx: '10px' },
  { left: '28%', top: '62%', dur: '12s', delay: '3s', dx: '-8px' },
  { left: '55%', top: '22%', dur: '11s', delay: '6s', dx: '6px' },
  { left: '72%', top: '48%', dur: '13s', delay: '1.5s', dx: '-12px' },
  { left: '86%', top: '18%', dur: '9s', delay: '4.5s', dx: '8px' },
  { left: '42%', top: '80%', dur: '14s', delay: '8s', dx: '10px' },
]

/** Fixed illustrated twilight courtyard behind every screen, with overlay, glow and sparkles. */
export default function Backdrop() {
  const reduce = useReducedMotion()
  const { scrollY } = useScroll()
  // Slight parallax: the art drifts up a little as content scrolls
  const y = useTransform(scrollY, [0, 2000], [0, -60], { clamp: true })

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-dusk">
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

      {/* Lantern glow, where the string lights sit in the art */}
      <div className="lantern-glow left-[58%] top-[6%] size-56 md:left-[66%] md:top-[2%] md:size-80" />
      <div className="lantern-glow left-[-6%] top-[38%] size-44 [animation-delay:2s] md:left-[8%] md:top-[18%]" />

      {/* Readability overlay: dusk maroon/slate at the top, ivory haze at the bottom */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgb(58 30 44 / 0.42) 0%, rgb(46 58 70 / 0.22) 40%, rgb(251 246 238 / 0.08) 70%, rgb(251 246 238 / 0.28) 100%)',
        }}
      />

      {SPARKLES.map((s, i) => (
        <span
          key={i}
          className="sparkle"
          style={{ left: s.left, top: s.top, ['--dur' as string]: s.dur, ['--delay' as string]: s.delay, ['--dx' as string]: s.dx }}
        />
      ))}
    </div>
  )
}
