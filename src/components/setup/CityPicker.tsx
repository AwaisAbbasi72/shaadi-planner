import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import PopChip from './PopChip'
import { isKnownCity, POPULAR_CITIES, searchCities, type CityMatch } from '../../lib/cities'
import { spring } from '../../lib/motion'

/** Searchable Pakistani city picker: popular chips, instant filtering with the match highlighted, and "Use …" for anything else. */
export default function CityPicker({ value, onChange }: { value: string; onChange: (city: string) => void }) {
  const id = useId()
  const listId = `${id}-list`
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)

  const typed = query.trim()
  const matches = useMemo(() => (typed ? searchCities(typed) : []), [typed])
  // Offer the typed name as-is when it isn't already a city in the list
  const options: (CityMatch & { custom?: boolean })[] = useMemo(
    () => (typed && !isKnownCity(typed) ? [...matches, { name: typed, at: -1, len: 0, custom: true }] : matches),
    [matches, typed],
  )
  const showList = open && typed.length > 0

  const pick = (city: string) => {
    // A typed city gets tidy capitals: "dera ismail khan" → "Dera Ismail Khan"
    onChange(city.trim().replace(/\s+/g, ' ').replace(/\b\p{Ll}/gu, (c) => c.toUpperCase()))
    setQuery('')
    setOpen(false)
    setActive(0)
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => Math.min(a + 1, options.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter') {
      if (showList && options[active]) {
        e.preventDefault()
        pick(options[active].name)
      }
    } else if (e.key === 'Escape') {
      if (showList) {
        e.preventDefault()
        e.stopPropagation() // close the list, not the whole sheet
        setOpen(false)
      }
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-semibold text-ink/75">Popular cities</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Popular cities">
          {POPULAR_CITIES.map((c) => (
            <PopChip key={c} role="radio" on={value === c} onClick={() => pick(value === c ? '' : c)}>
              {value === c && <span aria-hidden>✓</span>}
              {c}
            </PopChip>
          ))}
        </div>
      </div>

      <div className="relative">
        <label htmlFor={`${id}-input`} className="mb-2 block text-sm font-semibold text-ink/75">
          Or search any city
        </label>
        <div className="field flex min-h-14 items-center gap-2 px-4">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-ink/45">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="m20 20-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            id={`${id}-input`}
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && options[active] ? `${id}-opt-${active}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKey}
            placeholder="Type a city, e.g. Sialkot"
            autoComplete="off"
            spellCheck={false}
            maxLength={60}
            className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-ink/40"
          />
          {query && (
            <button type="button" onClick={() => { setQuery(''); inputRef.current?.focus() }} aria-label="Clear search" className="tap flex size-9 shrink-0 items-center justify-center rounded-full bg-ink/5 text-ink/60">
              ×
            </button>
          )}
        </div>

        {/* Screen readers hear how many cities match */}
        <p className="sr-only" aria-live="polite">
          {showList ? `${matches.length} ${matches.length === 1 ? 'city' : 'cities'} found` : ''}
        </p>

        <AnimatePresence>
          {showList && (
            <motion.ul
              id={listId}
              role="listbox"
              aria-label="Cities"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={spring}
              onAnimationComplete={() => listRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}
              ref={listRef}
              className="mt-2 scroll-mb-4 overflow-hidden rounded-3xl bg-white p-1.5 shadow-[0_12px_30px_rgb(46_58_70/0.14)] ring-1 ring-ink/10"
            >
              {options.map((o, i) => (
                <li
                  key={`${o.name}-${o.custom ? 'custom' : 'city'}`}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()} // keep focus in the input
                  onClick={() => pick(o.name)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl px-3 text-[1.05rem] ${i === active ? 'bg-maroon/10' : ''}`}
                >
                  {o.custom ? (
                    <span className="font-semibold text-maroon">
                      Use “{o.name}”
                    </span>
                  ) : (
                    <>
                      <span aria-hidden className="text-gold">●</span>
                      <Highlight m={o} />
                    </>
                  )}
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {value && (
          <motion.p
            key={value}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: 'spring', bounce: 0.3, duration: 0.4 }}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-gold/25 px-4 font-semibold text-ink ring-1 ring-gold/60"
          >
            📍 {value}
            <button type="button" onClick={() => onChange('')} aria-label={`Remove ${value}`} className="tap -mr-2 flex size-9 items-center justify-center rounded-full text-ink/60">
              ×
            </button>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

function Highlight({ m }: { m: CityMatch }) {
  if (m.at < 0 || m.len === 0) return <span>{m.name}</span>
  return (
    <span>
      {m.name.slice(0, m.at)}
      <mark className="rounded bg-gold/40 px-0.5 font-semibold text-ink">{m.name.slice(m.at, m.at + m.len)}</mark>
      {m.name.slice(m.at + m.len)}
    </span>
  )
}
