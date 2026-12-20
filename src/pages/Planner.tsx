// Step 6: the cosy isometric layout planner (DESIGN.md §10). Lazy-loaded from the router.
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import ShaadiCompanion, { type CompanionState } from '../components/ShaadiCompanion'
import * as api from '../lib/api'
import { num } from '../lib/format'
import type { Layout, LayoutItem, LayoutShape, WeddingEvent } from '../lib/types'
import {
  areaSqFt, clampTo, defaultShape, extent, findSpot, fits, FT_PER_TILE, place, seatCount, uid, type Placed,
} from '../planner/geometry'
import Scene, { type Mark, type SceneHandle } from '../planner/Scene'
import { useSprites, type SpriteSet } from '../planner/sprites'
import '../planner/planner.css'
import { useWeddingData } from './WeddingShell'

const PIXEL_FONT = 'https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap'
const HOME_VENUES = new Set(['home', 'roof', 'street', 'farmhouse'])
const VENUE_WORD: Record<string, string> = { roof: 'Rooftop', home: 'Courtyard', street: 'Street', farmhouse: 'Farmhouse', hall: 'Hall', other: 'Venue' }

/** Load the pixel font only when the planner opens. */
function usePixelFont() {
  useEffect(() => {
    if (document.querySelector(`link[href="${PIXEL_FONT}"]`)) return
    const l = document.createElement('link')
    l.rel = 'stylesheet'
    l.href = PIXEL_FONT
    document.head.appendChild(l)
  }, [])
}

export default function Planner() {
  const { data } = useWeddingData()
  const [params, setParams] = useSearchParams()
  const { set, error, retry } = useSprites()
  usePixelFont()

  // No page scroll behind the full-screen planner
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const events = useMemo(() => [...data.events].sort((a, b) => a.sort - b.sort), [data.events])
  const chosen = params.get('event')
  const event =
    events.find((e) => e.id === chosen) ??
    events.find((e) => data.layouts?.some((l) => l.event_id === e.id)) ??
    events.find((e) => HOME_VENUES.has(e.venue_type)) ??
    events[0]

  if (!event) {
    return (
      <Shell>
        <Message companion="curious" title="No events yet" text="Add an event first, then come back to plan its layout." />
      </Shell>
    )
  }
  if (error) {
    return (
      <Shell>
        <Message companion="reassuring" title="Couldn’t open the planner" text="Check your internet and try again.">
          <button type="button" className="px-btn px-btn-primary px mt-4" onClick={retry}>Try again</button>
        </Message>
      </Shell>
    )
  }
  if (!set) {
    return (
      <Shell>
        <Message companion="thinking" title="Setting up the venue…" text="Unpacking chairs, lights and the stage." />
      </Shell>
    )
  }
  const layout = data.layouts?.find((l) => l.event_id === event.id) ?? null
  return (
    <Workspace
      key={event.id}
      set={set}
      event={event}
      events={events}
      layout={layout}
      onPickEvent={(id) => setParams({ event: id }, { replace: true })}
    />
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center px-6 lg:left-[var(--rail-w)]" style={{ background: 'linear-gradient(180deg,#4A587A 0%,#8C7FA0 45%,#D9A9A2 80%,#EBC0A6 100%)' }}>
      {children}
    </div>
  )
}

function Message({ companion, title, text, children }: { companion: CompanionState; title: string; text: string; children?: ReactNode }) {
  const nav = useNavigate()
  return (
    <div className="px-panel flex max-w-sm flex-col items-center p-6 text-center">
      <ShaadiCompanion state={companion} size={88} eager />
      <h1 className="px mt-4 text-lg">{title}</h1>
      <p className="mt-2 text-[0.95rem] text-[#5b3a2c]">{text}</p>
      {children}
      <button type="button" className="px-btn px mt-4" onClick={() => nav('..', { relative: 'path' })}>Back</button>
    </div>
  )
}

// ---------- undo / redo ----------

type Snap = { shape: LayoutShape; items: LayoutItem[] }
type Hist = { past: Snap[]; present: Snap; future: Snap[] }
type Act = { type: 'commit'; snap: Snap } | { type: 'undo' } | { type: 'redo' }

function hist(h: Hist, a: Act): Hist {
  switch (a.type) {
    case 'commit':
      return { past: [...h.past, h.present].slice(-80), present: a.snap, future: [] }
    case 'undo':
      if (!h.past.length) return h
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] }
    case 'redo':
      if (!h.future.length) return h
      return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
  }
}

function initialSnap(layout: Layout | null): Snap {
  const s = layout?.shape
  const shape: LayoutShape = s && Number(s.w) > 0 && Number(s.d) > 0 ? s : defaultShape()
  return { shape, items: Array.isArray(layout?.items) ? layout!.items : [] }
}

// ---------- the workspace ----------

type Drag = { id: string; x: number; y: number }
type DockDrag = { sprite: string; cx: number; cy: number; at: { x: number; y: number } | null }
type Hint = { text: string; mood: CompanionState } | null

function Workspace({ set, event, events, layout, onPickEvent }: { set: SpriteSet; event: WeddingEvent; events: WeddingEvent[]; layout: Layout | null; onPickEvent: (id: string) => void }) {
  const { data, token, isDemo, setData } = useWeddingData()
  const nav = useNavigate()
  const scene = useRef<SceneHandle>(null)
  const [h, dispatch] = useReducer(hist, layout, (l) => ({ past: [], present: initialSnap(l), future: [] }))
  const { shape, items } = h.present
  const defs = set.defs
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [dock, setDock] = useState<DockDrag | null>(null)
  const [hint, setHint] = useState<Hint>(null)
  const [shapeOpen, setShapeOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(() => JSON.stringify(initialSnap(layout)))
  const dirty = JSON.stringify(h.present) !== saved

  const say = useCallback((text: string, mood: CompanionState = 'thinking') => setHint({ text, mood }), [])
  useEffect(() => {
    if (!hint) return
    const id = setTimeout(() => setHint(null), 3200)
    return () => clearTimeout(id)
  }, [hint])

  const commit = useCallback((next: Partial<Snap>) => dispatch({ type: 'commit', snap: { ...h.present, ...next } }), [h.present])
  const setItems = useCallback((next: LayoutItem[]) => commit({ items: next }), [commit])

  // Selected item disappears on undo/redo → drop the selection
  useEffect(() => {
    if (selected && !items.some((i) => i.id === selected)) setSelected(null)
  }, [items, selected])

  // ---------- HUD measurements so "fit" keeps the venue clear of the panels ----------
  const topRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const [insets, setInsets] = useState({ top: 120, bottom: 220 })
  useLayoutEffect(() => {
    const t = topRef.current
    const b = bottomRef.current
    if (!t || !b) return
    const measure = () => setInsets({ top: t.getBoundingClientRect().bottom, bottom: window.innerHeight - b.getBoundingClientRect().top })
    const ro = new ResizeObserver(measure)
    ro.observe(t)
    ro.observe(b)
    measure()
    return () => ro.disconnect()
  }, [])

  // ---------- numbers for the HUD ----------
  const headcount = useMemo(
    () => data.invites.filter((i) => i.event_id === event.id && i.rsvp_status === 'yes').reduce((s, i) => s + (i.rsvp_count ?? 1), 0),
    [data.invites, event.id],
  )
  const seats = seatCount(items, defs)
  const area = areaSqFt(shape)
  const enough = seats >= headcount

  // ---------- what the canvas shows ----------
  const dragPlaced = useMemo((): { p: Placed; ok: boolean } | null => {
    if (drag) {
      const it = items.find((i) => i.id === drag.id)
      if (!it) return null
      const p = place({ ...it, x: drag.x, y: drag.y }, defs)
      return p && { p, ok: fits(p, shape, items, defs) }
    }
    if (dock?.at) {
      const p = place({ id: '__new', sprite: dock.sprite, x: dock.at.x, y: dock.at.y, rot: 0 }, defs)
      return p && { p, ok: fits(p, shape, items, defs) }
    }
    return null
  }, [drag, dock, items, defs, shape])

  const shown = useMemo(() => {
    let list = items
    if (drag) list = items.map((i) => (i.id === drag.id ? { ...i, x: drag.x, y: drag.y } : i))
    if (dock?.at && dragPlaced) list = [...items, dragPlaced.p.item]
    return list
  }, [items, drag, dock, dragPlaced])

  const marks = useMemo((): Mark[] => {
    const out: Mark[] = []
    // Anything left outside after the venue was resized
    for (const it of items) {
      if (it.id === drag?.id) continue
      const p = place(it, defs)
      if (p && !fits(p, shape, [], defs)) out.push({ p, tone: 'bad' })
    }
    if (dragPlaced) out.push({ p: dragPlaced.p, tone: dragPlaced.ok ? 'ok' : 'bad' })
    else if (selected) {
      const it = items.find((i) => i.id === selected)
      const p = it && place(it, defs)
      if (p) out.push({ p, tone: 'sel' })
    }
    return out
  }, [items, drag, dragPlaced, selected, defs, shape])

  // ---------- canvas gestures ----------
  const onTap = useCallback(
    (id: string | null) => {
      setSelected(id)
      setShapeOpen(false)
      if (id) {
        const it = items.find((i) => i.id === id)
        if (it && !items.some((i) => i.id === selected)) say('Drag to move it', 'thinking')
      }
    },
    [items, selected, say],
  )
  const onDragStart = useCallback((id: string) => {
    setSelected(id)
    setShapeOpen(false)
  }, [])
  const onDragMove = useCallback(
    (id: string, x: number, y: number) => {
      const it = items.find((i) => i.id === id)
      const def = it && defs[it.sprite]
      if (!it || !def) return
      const { ex, ey } = extent(def, it.rot)
      setDrag({ id, ...clampTo(shape, ex, ey, x, y) })
    },
    [items, defs, shape],
  )
  const dragRef = useRef(drag)
  dragRef.current = drag
  const onDragEnd = useCallback(
    (ok: boolean) => {
      const d = dragRef.current
      setDrag(null)
      if (!d || !ok) return
      const it = items.find((i) => i.id === d.id)
      if (!it || (it.x === d.x && it.y === d.y)) return
      const p = place({ ...it, x: d.x, y: d.y }, defs)
      if (p && fits(p, shape, items, defs)) setItems(items.map((i) => (i.id === d.id ? { ...i, x: d.x, y: d.y } : i)))
      else say('That spot is taken. It went back.', 'reassuring')
    },
    [items, defs, shape, setItems, say],
  )

  // ---------- adding items from the dock ----------
  const addAt = useCallback(
    (sprite: string, near: { x: number; y: number }, exact?: { x: number; y: number }) => {
      const def = defs[sprite]
      if (!def) return
      let spot = exact ?? null
      if (spot) {
        const p = place({ id: '__new', sprite, x: spot.x, y: spot.y, rot: 0 }, defs)
        if (!p || !fits(p, shape, items, defs)) spot = null
      }
      spot ??= findSpot(sprite, 0, near, shape, items, defs)
      if (!spot) return say('No free space left for that. Try a bigger venue.', 'reassuring')
      const it: LayoutItem = { id: uid(), sprite, x: spot.x, y: spot.y, rot: 0 }
      setItems([...items, it])
      setSelected(it.id)
      say(`${def.label} added. Drag it where you like.`, 'celebrating')
    },
    [defs, shape, items, setItems, say],
  )

  const dockAt = useCallback(
    (sprite: string, cx: number, cy: number) => {
      const over = document.elementFromPoint(cx, cy)
      if (!over || over.closest('[data-hud]')) return null
      const g = scene.current?.clientToGrid(cx, cy)
      const def = defs[sprite]
      if (!g || !def) return null
      const { ex, ey } = extent(def, 0)
      return clampTo(shape, ex, ey, Math.round(g.x - ex / 2), Math.round(g.y - ey / 2))
    },
    [defs, shape],
  )

  // ---------- selection actions ----------
  const sel = items.find((i) => i.id === selected) ?? null

  const rotate = useCallback(() => {
    if (!sel) return
    const def = defs[sel.sprite]
    const nextSprite = def.rotateTo && defs[def.rotateTo] ? def.rotateTo : sel.sprite
    const nextRot: 0 | 90 = nextSprite !== sel.sprite ? sel.rot : sel.rot === 90 ? 0 : 90
    const a = extent(def, sel.rot)
    const b = extent(defs[nextSprite], nextRot)
    const at = clampTo(shape, b.ex, b.ey, Math.round(sel.x + (a.ex - b.ex) / 2), Math.round(sel.y + (a.ey - b.ey) / 2))
    let next: LayoutItem = { ...sel, sprite: nextSprite, rot: nextRot, ...at }
    const p = place(next, defs)
    if (!p || !fits(p, shape, items, defs)) {
      const others = items.filter((i) => i.id !== sel.id)
      const spot = findSpot(nextSprite, nextRot, { x: sel.x + a.ex / 2, y: sel.y + a.ey / 2 }, shape, others, defs)
      if (!spot) return say('No room to turn it here.', 'reassuring')
      next = { ...next, ...spot }
    }
    setItems(items.map((i) => (i.id === sel.id ? next : i)))
  }, [sel, defs, shape, items, setItems, say])

  const duplicate = useCallback(() => {
    if (!sel) return
    const { ex, ey } = extent(defs[sel.sprite], sel.rot)
    const spot = findSpot(sel.sprite, sel.rot, { x: sel.x + ex * 1.5, y: sel.y + ey / 2 }, shape, items, defs)
    if (!spot) return say('No free space for a copy.', 'reassuring')
    const it: LayoutItem = { ...sel, id: uid(), ...spot }
    setItems([...items, it])
    setSelected(it.id)
  }, [sel, defs, shape, items, setItems, say])

  const remove = useCallback(() => {
    if (!sel) return
    setItems(items.filter((i) => i.id !== sel.id))
    setSelected(null)
  }, [sel, items, setItems])

  // ---------- keyboard (desktop) ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' })
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        dispatch({ type: 'redo' })
      } else if (!mod && (e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault()
        remove()
      } else if (!mod && e.key.toLowerCase() === 'r' && sel) rotate()
      else if (!mod && e.key.toLowerCase() === 'd' && sel) duplicate()
      else if (e.key === 'Escape') setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sel, remove, rotate, duplicate])

  // ---------- save, export, leave ----------
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = useCallback(async () => {
    if (saving) return
    setSaving(true)
    const snap = h.present
    try {
      const row: Layout = isDemo
        ? { id: layout?.id ?? `demo-layout-${event.id}`, event_id: event.id, shape: snap.shape, items: snap.items, updated_at: new Date().toISOString() }
        : await api.upsertLayout(token, event.id, snap.shape, snap.items)
      setData((d) => ({ ...d, layouts: [...(d.layouts ?? []).filter((l) => l.event_id !== event.id), row] }))
      setSaved(JSON.stringify(snap))
      say(isDemo ? 'Saved for this visit (demo).' : 'Layout saved!', 'relieved')
    } catch {
      say('That didn’t save. Check your internet and try again.', 'reassuring')
    } finally {
      setSaving(false)
    }
  }, [saving, h.present, isDemo, layout, event.id, token, setData, say])

  const exportPng = useCallback(() => {
    setSelected(null)
    setShapeOpen(false)
    requestAnimationFrame(async () => {
      const url = scene.current?.exportPng([
        `${event.name} · ${data.wedding.couple_names}`.toUpperCase(),
        `${seats} seats · ${num(area)} sq ft`.toUpperCase(),
      ])
      if (!url) return
      const name = `${data.wedding.couple_names}-${event.name}-layout.png`.replace(/[^\w.-]+/g, '-').toLowerCase()
      try {
        const blob = await (await fetch(url)).blob()
        const file = new File([blob], name, { type: 'image/png' })
        const coarse = window.matchMedia('(pointer: coarse)').matches
        if (coarse && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: `${event.name} layout` })
          return
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      say('Picture saved to your downloads.', 'celebrating')
    })
  }, [data.wedding.couple_names, event.name, seats, area, say])

  const leave = (to: () => void) => {
    if (dirty && !window.confirm('You have unsaved changes to this layout. Leave without saving?')) return
    to()
  }

  // ---------- render ----------
  const hintText = hint?.text ?? (sel ? `${defs[sel.sprite]?.label}` : items.length ? 'Drag items to move them. Pinch to zoom.' : 'Tap an item to place it')
  const shapeLabel = `${shape.kind === 'L' ? 'L-shape' : 'Rectangle'} · ${shape.w * FT_PER_TILE}×${shape.d * FT_PER_TILE} ft`

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-[#4A587A] lg:left-[var(--rail-w)]">
      <div data-canvas className="absolute inset-0">
        <Scene
          ref={scene}
          shape={shape}
          venueType={event.venue_type}
          set={set}
          items={shown}
          selectedId={selected}
          draggingId={drag?.id ?? null}
          marks={marks}
          insets={insets}
          onTap={onTap}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
        />
      </div>

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 px-3 pt-[max(env(safe-area-inset-top),0.6rem)]">
        <div ref={topRef}>
        <div data-hud className="px-panel px pointer-events-auto mx-auto flex max-w-3xl items-center gap-1.5 p-1.5">
          <button type="button" className="px-btn shrink-0 px-2" aria-label="Back to dashboard" onClick={() => leave(() => nav(`/w/${token}`))}>
            <Icon d="M15 5l-7 7 7 7" />
          </button>
          <div className="min-w-0 flex-1 px-1">
            <h1 className="truncate text-[0.8rem] leading-tight tracking-normal">
              {VENUE_WORD[event.venue_type] ?? 'Venue'}<span className="hidden min-[420px]:inline"> planner</span>
            </h1>
            <p className="truncate text-[0.75rem] leading-tight text-[#7a5444]">{event.name}{event.venue ? ` · ${event.venue}` : ''}</p>
          </div>
          <button type="button" className="px-btn shrink-0 px-2" aria-label="Undo" disabled={!h.past.length} onClick={() => dispatch({ type: 'undo' })}>
            <Icon d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" />
          </button>
          <button type="button" className="px-btn shrink-0 px-2" aria-label="Redo" disabled={!h.future.length} onClick={() => dispatch({ type: 'redo' })}>
            <Icon d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3" />
          </button>
        </div>
        <div data-hud className="no-scrollbar pointer-events-auto mx-auto mt-2 flex max-w-3xl gap-1.5 overflow-x-auto pb-1">
          <button type="button" className="px-chip px" aria-expanded={shapeOpen} aria-pressed={shapeOpen} onClick={() => setShapeOpen((o) => !o)}>
            {shapeLabel} ▾
          </button>
          {events.length > 1 &&
            events.map((e) => (
              <button
                key={e.id}
                type="button"
                className="px-chip px"
                aria-pressed={e.id === event.id}
                onClick={() => e.id !== event.id && leave(() => onPickEvent(e.id))}
              >
                {e.name}
              </button>
            ))}
        </div>
        </div>
        {shapeOpen && <ShapePanel shape={shape} onChange={(s) => commit({ shape: s })} onClose={() => setShapeOpen(false)} />}
      </div>

      {/* Zoom */}
      <div data-hud className={`absolute right-3 flex flex-col gap-2 ${shapeOpen ? 'hidden' : ''}`} style={{ top: insets.top + 8 }}>
        <button type="button" className="px-btn px-2" aria-label="Zoom in" onClick={() => scene.current?.zoomBy(1.3)}><Icon d="M12 5v14M5 12h14" /></button>
        <button type="button" className="px-btn px-2" aria-label="Zoom out" onClick={() => scene.current?.zoomBy(1 / 1.3)}><Icon d="M5 12h14" /></button>
        <button type="button" className="px-btn px px-1 text-[0.75rem]" aria-label="Fit to screen" onClick={() => scene.current?.fit()}>Fit</button>
      </div>

      {/* Bottom HUD */}
      <div ref={bottomRef} className="pointer-events-none absolute inset-x-0 bottom-0 px-3 pb-[max(env(safe-area-inset-bottom),0.6rem)]">
        <div className="mx-auto max-w-3xl space-y-2">
          <div data-hud className="pointer-events-auto flex items-center gap-2">
            <div className="shrink-0 rounded-full border-[3px] border-[#6e4430] bg-[#fbf3e4] p-0.5 shadow-[0_3px_0_#4e2e20]">
              <ShaadiCompanion state={hint?.mood ?? 'thinking'} size={40} eager />
            </div>
            {sel ? (
              <div className="px-panel px flex min-w-0 flex-1 items-center gap-1.5 p-1.5">
                <span className="line-clamp-2 min-w-0 flex-1 pl-1 text-[0.75rem] leading-snug" aria-live="polite">{hintText}</span>
                <button type="button" className="px-btn px-2" aria-label="Rotate 90 degrees" onClick={rotate}>
                  <Icon d="M20 12a8 8 0 11-2.3-5.6M20 4v5h-5" />
                </button>
                <button type="button" className="px-btn px-2" aria-label="Duplicate" onClick={duplicate}>
                  <Icon d="M9 9h11v11H9zM5 15H4V4h11v1" />
                </button>
                <button type="button" className="px-btn px-2 text-[#a8453f]" aria-label="Delete" onClick={remove}>
                  <Icon d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </button>
              </div>
            ) : (
              <p className="px-panel px min-w-0 flex-1 px-3 py-2 text-[0.75rem] leading-snug" aria-live="polite">{hintText}</p>
            )}
          </div>

          <div data-hud className="pointer-events-auto flex items-stretch gap-2">
            <div className={`px-panel px flex min-w-0 flex-1 flex-col justify-center px-3 py-1.5 ${headcount === 0 ? '' : enough ? 'px-ok' : 'px-short'}`}>
              <p className="flex items-center gap-1.5 text-[0.95rem] leading-tight">
                <span className="tabular">{seats}{headcount > 0 && ` / ${headcount}`} seats</span>
                {headcount > 0 && (enough ? <Tick /> : <span role="img" aria-label="not enough seats">!</span>)}
              </p>
              <p className="text-[0.75rem] leading-tight opacity-80">
                {headcount > 0 ? (enough ? `Enough for ${event.name} RSVPs` : `${headcount - seats} short for RSVPs`) : 'No RSVPs yet'} · {num(area)} sq ft
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-1.5">
              <button type="button" className={`px-btn px min-h-[40px] ${dirty ? 'px-btn-primary' : ''}`} onClick={save} disabled={saving}>
                {saving ? 'Saving…' : dirty ? 'Save' : 'Saved ✓'}
              </button>
              <button type="button" className="px-btn px min-h-[40px] text-[0.75rem]" onClick={exportPng}>Export PNG</button>
            </div>
          </div>

          <Dock set={set} onTap={(s) => addAt(s, scene.current?.centerGrid() ?? { x: shape.w / 2, y: shape.d / 2 })} dock={dock} setDock={setDock} dockAt={dockAt} onDrop={addAt} />
        </div>
      </div>

      {/* Ghost while dragging from the dock */}
      {dock && !dock.at && (
        <img
          src={set.defs[dock.sprite].src}
          alt=""
          className="pointer-events-none fixed z-50 w-16 opacity-80"
          style={{ left: dock.cx - 32, top: dock.cy - 56 }}
        />
      )}
    </div>
  )
}

// ---------- dock: tap to add, or drag up onto the floor ----------

function Dock({
  set, onTap, dock, setDock, dockAt, onDrop,
}: {
  set: SpriteSet
  onTap: (sprite: string) => void
  dock: DockDrag | null
  setDock: (d: DockDrag | null) => void
  dockAt: (sprite: string, cx: number, cy: number) => { x: number; y: number } | null
  onDrop: (sprite: string, near: { x: number; y: number }, exact?: { x: number; y: number }) => void
}) {
  const press = useRef<{ id: number; sprite: string; x: number; y: number; dragging: boolean } | null>(null)
  const dockRef = useRef(dock)
  dockRef.current = dock

  return (
    <div data-hud className="px-panel pointer-events-auto p-1.5">
      <div className="no-scrollbar flex gap-2 overflow-x-auto p-1" role="toolbar" aria-label="Items to place">
        {set.list.map((d) => (
          <button
            key={d.id}
            type="button"
            className="px-dock-item"
            aria-label={`Add ${d.label}${d.seats ? `, ${d.seats} seats` : ''}`}
            title={d.label}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              press.current = { id: e.pointerId, sprite: d.id, x: e.clientX, y: e.clientY, dragging: false }
            }}
            onPointerMove={(e) => {
              const p = press.current
              if (!p || p.id !== e.pointerId) return
              if (!p.dragging && p.y - e.clientY > 14 && Math.abs(e.clientX - p.x) < p.y - e.clientY) {
                p.dragging = true
                try {
                  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
                } catch {
                  /* ignore */
                }
              }
              if (p.dragging) setDock({ sprite: p.sprite, cx: e.clientX, cy: e.clientY, at: dockAt(p.sprite, e.clientX, e.clientY) })
            }}
            onPointerUp={(e) => {
              const p = press.current
              press.current = null
              if (!p || p.id !== e.pointerId) return
              if (p.dragging) {
                const at = dockRef.current?.at ?? dockAt(p.sprite, e.clientX, e.clientY)
                setDock(null)
                if (at) onDrop(p.sprite, at, at)
              } else onTap(p.sprite)
            }}
            onPointerCancel={() => {
              press.current = null
              setDock(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onTap(d.id)
              }
            }}
          >
            <img src={d.src} alt="" loading="lazy" decoding="async" draggable={false} />
            {d.seats > 0 && <span className="px-dock-badge px">{d.seats}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

// ---------- venue shape & size ----------

function ShapePanel({ shape, onChange, onClose }: { shape: LayoutShape; onChange: (s: LayoutShape) => void; onClose: () => void }) {
  const cut = shape.cut ?? { w: Math.max(1, Math.round(shape.w / 3)), d: Math.max(1, Math.round(shape.d / 3)) }
  const setKind = (kind: 'rect' | 'L') => onChange(kind === 'L' ? { ...shape, kind, cut } : { kind, w: shape.w, d: shape.d })
  const fixCut = (s: LayoutShape): LayoutShape =>
    s.kind === 'L' && s.cut ? { ...s, cut: { w: Math.min(s.cut.w, s.w - 2), d: Math.min(s.cut.d, s.d - 2) } } : s
  return (
    <div data-hud className="px-panel px pointer-events-auto mx-auto mt-2 max-w-sm space-y-1.5 p-2.5 text-[0.75rem]">
      <div className="flex items-center justify-between">
        <span>Venue shape</span>
        <button type="button" className="px-btn px-2" aria-label="Close" onClick={onClose}><Icon d="M6 6l12 12M18 6L6 18" /></button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={`px-btn ${shape.kind === 'rect' ? 'px-btn-on' : ''}`} aria-pressed={shape.kind === 'rect'} onClick={() => setKind('rect')}>Rectangle</button>
        <button type="button" className={`px-btn ${shape.kind === 'L' ? 'px-btn-on' : ''}`} aria-pressed={shape.kind === 'L'} onClick={() => setKind('L')}>L-shape</button>
      </div>
      <Stepper label="Width" value={shape.w} min={4} max={60} onChange={(w) => onChange(fixCut({ ...shape, w }))} />
      <Stepper label="Depth" value={shape.d} min={4} max={60} onChange={(d) => onChange(fixCut({ ...shape, d }))} />
      {shape.kind === 'L' && (
        <>
          <Stepper label="Cut width" value={cut.w} min={1} max={shape.w - 2} onChange={(w) => onChange({ ...shape, cut: { ...cut, w } })} />
          <Stepper label="Cut depth" value={cut.d} min={1} max={shape.d - 2} onChange={(d) => onChange({ ...shape, cut: { ...cut, d } })} />
        </>
      )}
      <p className="normal-case text-[#7a5444]" style={{ fontFamily: 'inherit' }}>1 tile = 2 ft</p>
    </div>
  )
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1">{label}</span>
      <button type="button" className="px-btn px-2" aria-label={`${label} smaller`} disabled={value <= min} onClick={() => onChange(value - 1)}><Icon d="M5 12h14" /></button>
      <span className="tabular w-16 text-center" aria-live="polite">{value * FT_PER_TILE} ft</span>
      <button type="button" className="px-btn px-2" aria-label={`${label} bigger`} disabled={value >= max} onClick={() => onChange(value + 1)}><Icon d="M12 5v14M5 12h14" /></button>
    </div>
  )
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" strokeLinejoin="miter" aria-hidden>
      <path d={d} />
    </svg>
  )
}

function Tick() {
  return (
    <span className="inline-grid size-5 place-items-center rounded-[5px] bg-[#5e8068] text-white" role="img" aria-label="enough seats">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden>
        <path d="M5 12l5 5 9-10" />
      </svg>
    </span>
  )
}
