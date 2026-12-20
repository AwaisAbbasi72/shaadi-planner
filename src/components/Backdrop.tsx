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

// Fairy lights strung along the top: a gentle sag, each bulb twinkling at its own pace
const LIGHTS = Array.from({ length: 13 }, (_, i) => {
  const t = i / 12
  return {
    left: `${3 + t * 94}%`,
    top: `${1.5 + Math.sin(Math.PI * t) * 5}%`,
    dur: `${2.2 + ((i * 7) % 5) * 0.55}s`,
    delay: `${((i * 3) % 7) * 0.37}s`,
  }
})

// Marigold petals drifting down and swaying (long, slow loops)
const PETALS = [
  { left: '8%', fall: '19s', sway: '4.2s', delay: '-2s', size: 11, hue: '#F2A33A' },
  { left: '22%', fall: '23s', sway: '5.1s', delay: '-14s', size: 9, hue: '#E8892B' },
  { left: '37%', fall: '21s', sway: '4.6s', delay: '-7s', size: 12, hue: '#F6B84A' },
  { left: '51%', fall: '26s', sway: '5.6s', delay: '-19s', size: 10, hue: '#EE9A35' },
  { left: '64%', fall: '20s', sway: '4.4s', delay: '-4s', size: 11, hue: '#F2A33A' },
  { left: '78%', fall: '24s', sway: '5.3s', delay: '-11s', size: 9, hue: '#E8892B' },
  { left: '91%', fall: '22s', sway: '4.8s', delay: '-16s', size: 12, hue: '#F6B84A' },
]

/** Fixed illustrated twilight courtyard behind every screen, with overlay and slow ambient motion (transform/opacity only). */
export default function Backdrop() {
  const reduce = useReducedMotion()
  const { scrollY } = useScroll()
  // Slight parallax: the art drifts up a little as content scrolls
  const y = useTransform(scrollY, [0, 2000], [0, -60], { clamp: true })
  // The lights and petals drift a touch less than the art, for a hint of depth
  const yNear = useTransform(scrollY, [0, 2000], [0, -30], { clamp: true })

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
      <div className="lantern-glow ambient-half left-[70%] top-[52%] size-36 [animation-delay:3.4s] [animation-duration:6s] md:left-[84%] md:top-[40%] md:size-48" />

      {/* Readability overlay: dusk maroon/slate at the top, ivory haze at the bottom */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgb(58 30 44 / 0.42) 0%, rgb(46 58 70 / 0.22) 40%, rgb(251 246 238 / 0.08) 70%, rgb(251 246 238 / 0.28) 100%)',
        }}
      />

      <motion.div className="absolute inset-0" style={reduce ? undefined : { y: yNear }}>
        {LIGHTS.map((l, i) => (
          <span
            key={i}
            className={`fairy-light ${i % 2 ? 'ambient-half' : ''}`}
            style={{ left: l.left, top: l.top, ['--dur' as string]: l.dur, ['--delay' as string]: l.delay }}
          />
        ))}
        {PETALS.map((p, i) => (
          <span
            key={i}
            className={`petal-fall ${i % 2 ? 'ambient-half' : ''}`}
            style={{ left: p.left, ['--fall' as string]: p.fall, ['--delay' as string]: p.delay }}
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
