import { Link } from 'react-router'
import { BrandGlide, Rings } from './Opening'
import { useOpeningPhase } from '../lib/opening'

/**
 * Shaadi Planner logo: two gold rings + serif name. Links to the welcome page.
 * `tone="light"` sits on the dark header; `tone="dark"` on the ivory side bar.
 * `glide`: this is the visible header logo, so the opening's big logo glides into it.
 */
export default function Wordmark({ compact, tone = 'light', glide = false }: { compact?: boolean; tone?: 'light' | 'dark'; glide?: boolean }) {
  const handover = useOpeningPhase() === 'reveal' && glide
  const light = tone === 'light'
  return (
    <Link to="/welcome" className={`tap inline-flex min-h-11 items-center gap-2 ${light ? 'text-ivory' : 'text-maroon'}`} aria-label="Shaadi Planner, welcome page">
      <BrandGlide id="brand-rings" on={handover} className="flex">
        <Rings size={30} light={light} />
      </BrandGlide>
      {!compact && (
        <BrandGlide
          id="brand-title"
          on={handover}
          className={`display text-[1.35rem] font-semibold leading-none ${light ? '[text-shadow:0_1px_8px_rgb(46_58_70/0.6)]' : ''}`}
        >
          Shaadi Planner
        </BrandGlide>
      )}
    </Link>
  )
}
