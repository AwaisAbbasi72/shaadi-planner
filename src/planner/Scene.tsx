// The isometric diorama: Konva draws it, and all touch/mouse handling is done here by hand
// (one finger: move an item or pan; two fingers: pinch-zoom and pan; mouse wheel: zoom).
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import Konva from 'konva'
import { Circle, Image as KImage, Layer, Rect, Shape, Stage } from 'react-konva'
import type { LayoutItem, LayoutShape, VenueType } from '../lib/types'
import { depthSort, EDGE, floorFor, fromIso, inShape, iso, PARAPET, place, shapeCells, spriteBox, type Placed } from './geometry'
import { opaqueAt, type SpriteSet } from './sprites'

// Sharp enough on phones without making a huge canvas on 3x screens.
Konva.pixelRatio = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)

export interface Mark {
  p: Placed
  tone: 'ok' | 'bad' | 'sel'
}

export interface SceneHandle {
  fit: () => void
  zoomBy: (f: number) => void
  /** PNG of the whole venue (cropped), with up to two caption lines on top. */
  exportPng: (caption: string[]) => string | null
  /** Client (page) point → grid point, or null when it isn't over the canvas. */
  clientToGrid: (cx: number, cy: number) => { x: number; y: number } | null
  /** Grid point at the middle of what is on screen. */
  centerGrid: () => { x: number; y: number }
}

interface Props {
  ref?: Ref<SceneHandle>
  shape: LayoutShape
  venueType: VenueType
  set: SpriteSet
  items: LayoutItem[]
  selectedId: string | null
  draggingId: string | null
  marks: Mark[]
  insets: { top: number; bottom: number }
  onTap: (id: string | null) => void
  onDragStart: (id: string) => void
  onDragMove: (id: string, x: number, y: number) => void
  onDragEnd: (commit: boolean) => void
}

type View = { x: number; y: number; s: number }
const MIN_S = 0.12
const MAX_S = 3
const clampS = (s: number) => Math.min(MAX_S, Math.max(MIN_S, s))

const STARS = [
  [0.08, 0.1, 1.4], [0.22, 0.05, 1], [0.37, 0.14, 1.2], [0.58, 0.07, 1.6], [0.71, 0.16, 1], [0.86, 0.09, 1.3],
  [0.93, 0.22, 1], [0.15, 0.27, 1], [0.48, 0.24, 1.1], [0.79, 0.31, 0.9], [0.31, 0.36, 0.9], [0.04, 0.42, 1],
] as const

export default function Scene({ ref, shape, venueType, set, items, selectedId, draggingId, marks, insets, onTap, onDragStart, onDragMove, onDragEnd }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const worldRef = useRef<Konva.Layer>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const view = useRef<View>({ x: 0, y: 0, s: 0.4 })
  const fitted = useRef(false)

  // Keep the latest props for the gesture handlers without re-binding them.
  const live = useRef({ items, set, shape, insets, onTap, onDragStart, onDragMove, onDragEnd })
  live.current = { items, set, shape, insets, onTap, onDragStart, onDragMove, onDragEnd }

  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const apply = useCallback(() => {
    const l = worldRef.current
    if (!l) return
    const v = view.current
    l.setAttrs({ x: v.x, y: v.y, scaleX: v.s, scaleY: v.s })
    l.batchDraw()
  }, [])

  // ---------- placement of everything ----------
  const placed = useMemo(() => {
    const all = items.map((i) => place(i, set.defs)).filter((p): p is Placed => !!p)
    return {
      floor: all.filter((p) => p.def.layer === 'floor'),
      items: depthSort(all.filter((p) => p.def.layer === 'item')),
      overhead: all.filter((p) => p.def.layer === 'overhead'),
    }
  }, [items, set])

  const bounds = useCallback(() => {
    const { shape, items, set } = live.current
    let l = iso(0, shape.d).x
    let r = iso(shape.w, 0).x
    let t = -PARAPET
    let b = iso(shape.w, shape.d).y + EDGE
    for (const it of items) {
      const p = place(it, set.defs)
      if (!p) continue
      const bx = spriteBox(p)
      l = Math.min(l, bx.left)
      r = Math.max(r, bx.left + bx.width)
      t = Math.min(t, bx.top)
      b = Math.max(b, bx.top + bx.height)
    }
    return { l, r, t, b }
  }, [])

  const fitView = useCallback((): View => {
    const { insets } = live.current
    const { l, r, t, b } = bounds()
    const w = boxRef.current?.clientWidth ?? 0
    const h = boxRef.current?.clientHeight ?? 0
    const availH = Math.max(120, h - insets.top - insets.bottom - 16)
    const s = clampS(Math.min((w - 20) / (r - l), availH / (b - t)))
    return { s, x: w / 2 - ((l + r) / 2) * s, y: insets.top + 8 + availH / 2 - ((t + b) / 2) * s }
  }, [bounds])

  const fit = useCallback(() => {
    view.current = fitView()
    apply()
  }, [fitView, apply])

  useEffect(() => {
    if (size.w > 0 && size.h > 0 && !fitted.current) {
      fitted.current = true
      fit()
    }
  }, [size, fit])

  const localPoint = (cx: number, cy: number) => {
    const r = boxRef.current!.getBoundingClientRect()
    return { x: cx - r.left, y: cy - r.top }
  }
  const toWorld = (p: { x: number; y: number }) => {
    const v = view.current
    return { x: (p.x - v.x) / v.s, y: (p.y - v.y) / v.s }
  }

  const zoomAround = useCallback(
    (p: { x: number; y: number }, s: number) => {
      const v = view.current
      const ns = clampS(s)
      const wx = (p.x - v.x) / v.s
      const wy = (p.y - v.y) / v.s
      view.current = { s: ns, x: p.x - wx * ns, y: p.y - wy * ns }
      apply()
    },
    [apply],
  )

  useImperativeHandle(ref, () => ({
    fit,
    zoomBy: (f) => {
      const w = boxRef.current?.clientWidth ?? 0
      const h = boxRef.current?.clientHeight ?? 0
      zoomAround({ x: w / 2, y: h / 2 }, view.current.s * f)
    },
    exportPng: (caption) => {
      const layer = worldRef.current
      if (!layer) return null
      // Draw the venue alone at a good size, cropped to its bounds, on the twilight sky.
      const { l, r, t, b } = bounds()
      const keep = view.current
      const s = Math.min(1, Math.max(0.3, 640 / (r - l)))
      const pad = 28
      const head = caption.length ? 70 : 0
      view.current = { s, x: -l * s + pad, y: -t * s + pad + head }
      apply()
      const w = Math.ceil((r - l) * s + pad * 2)
      const h = Math.ceil((b - t) * s + pad * 2 + head)
      const art = layer.toCanvas({ x: 0, y: 0, width: w, height: h, pixelRatio: 2 })
      view.current = keep
      apply()
      const out = document.createElement('canvas')
      out.width = w * 2
      out.height = h * 2
      const c = out.getContext('2d')
      if (!c) return null
      const g = c.createLinearGradient(0, 0, 0, out.height)
      g.addColorStop(0, '#4A587A')
      g.addColorStop(0.5, '#8C7FA0')
      g.addColorStop(1, '#EBC0A6')
      c.fillStyle = g
      c.fillRect(0, 0, out.width, out.height)
      c.fillStyle = 'rgba(255,244,214,0.75)'
      for (const [x, y, rr] of STARS) {
        c.beginPath()
        c.arc(x * out.width, y * out.height * 0.5, rr * 3, 0, Math.PI * 2)
        c.fill()
      }
      c.drawImage(art, 0, 0)
      if (caption.length) {
        c.textAlign = 'center'
        c.fillStyle = '#FBF3E4'
        c.font = '400 34px Silkscreen, ui-monospace, monospace'
        c.fillText(caption[0], out.width / 2, 64)
        if (caption[1]) {
          c.font = '400 24px Silkscreen, ui-monospace, monospace'
          c.fillStyle = 'rgba(251,243,228,0.85)'
          c.fillText(caption[1], out.width / 2, 104)
        }
      }
      return out.toDataURL('image/png')
    },
    clientToGrid: (cx, cy) => {
      const r = boxRef.current?.getBoundingClientRect()
      if (!r || cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null
      const w = toWorld({ x: cx - r.left, y: cy - r.top })
      return fromIso(w.x, w.y)
    },
    centerGrid: () => {
      const { insets } = live.current
      const w = boxRef.current?.clientWidth ?? 0
      const h = boxRef.current?.clientHeight ?? 0
      const p = toWorld({ x: w / 2, y: insets.top + (h - insets.top - insets.bottom) / 2 })
      return fromIso(p.x, p.y)
    },
  }))

  // ---------- hit testing: front-most drawn pixel, or footprint ----------
  const hitTest = useCallback(
    (wp: { x: number; y: number }): Placed | null => {
      const g = fromIso(wp.x, wp.y)
      const cx = Math.floor(g.x)
      const cy = Math.floor(g.y)
      const order = [...placed.overhead, ...[...placed.items].reverse(), ...placed.floor]
      for (const p of order) {
        const b = spriteBox(p)
        let u = (wp.x - b.left) / b.width
        const v = (wp.y - b.top) / b.height
        if (b.mirror) u = 1 - u
        const s = set.sprites[p.def.id]
        if (s && opaqueAt(s, u, v)) return p
        if (p.def.layer !== 'overhead' && cx >= p.x0 && cx < p.x1 && cy >= p.y0 && cy < p.y1) return p
      }
      return null
    },
    [placed, set],
  )
  const hitRef = useRef(hitTest)
  hitRef.current = hitTest

  // ---------- gestures ----------
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    type Mode = 'none' | 'pan' | 'item' | 'pinch'
    const pts = new Map<number, { x: number; y: number }>()
    const g = {
      mode: 'none' as Mode,
      start: { x: 0, y: 0 },
      moved: false,
      dragging: false,
      id: '',
      grab: { x: 0, y: 0 },
      last: { x: NaN, y: NaN },
      v0: view.current,
      d0: 1,
      m0: { x: 0, y: 0 },
    }
    const startPan = (p: { x: number; y: number }) => {
      g.mode = 'pan'
      g.start = p
      g.v0 = { ...view.current }
    }
    const startPinch = () => {
      const [a, b] = [...pts.values()]
      g.mode = 'pinch'
      g.d0 = Math.hypot(a.x - b.x, a.y - b.y) || 1
      g.m0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      g.v0 = { ...view.current }
      g.moved = true
    }

    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const p = localPoint(e.clientX, e.clientY)
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        /* ignore */
      }
      pts.set(e.pointerId, p)
      if (pts.size === 1) {
        g.moved = false
        g.dragging = false
        g.start = p
        const hit = hitRef.current(toWorld(p))
        if (hit) {
          const gp = (() => {
            const w = toWorld(p)
            return fromIso(w.x, w.y)
          })()
          g.mode = 'item'
          g.id = hit.item.id
          g.grab = { x: gp.x - hit.item.x, y: gp.y - hit.item.y }
          g.last = { x: hit.item.x, y: hit.item.y }
        } else startPan(p)
      } else if (pts.size === 2) {
        if (g.mode === 'item' && g.dragging) live.current.onDragEnd(false)
        startPinch()
      }
    }

    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return
      const p = localPoint(e.clientX, e.clientY)
      pts.set(e.pointerId, p)
      if (g.mode === 'pinch' && pts.size >= 2) {
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        const s = clampS((g.v0.s * d) / g.d0)
        const wx = (g.m0.x - g.v0.x) / g.v0.s
        const wy = (g.m0.y - g.v0.y) / g.v0.s
        view.current = { s, x: m.x - wx * s, y: m.y - wy * s }
        apply()
        return
      }
      const dist = Math.hypot(p.x - g.start.x, p.y - g.start.y)
      if (!g.moved && dist > 6) g.moved = true
      if (g.mode === 'pan' && g.moved) {
        view.current = { ...g.v0, x: g.v0.x + p.x - g.start.x, y: g.v0.y + p.y - g.start.y }
        apply()
      } else if (g.mode === 'item' && g.moved) {
        if (!g.dragging) {
          g.dragging = true
          live.current.onDragStart(g.id)
        }
        const w = toWorld(p)
        const gp = fromIso(w.x, w.y)
        const nx = Math.round(gp.x - g.grab.x)
        const ny = Math.round(gp.y - g.grab.y)
        if (nx !== g.last.x || ny !== g.last.y) {
          g.last = { x: nx, y: ny }
          live.current.onDragMove(g.id, nx, ny)
        }
      }
    }

    const up = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return
      pts.delete(e.pointerId)
      const cancelled = e.type === 'pointercancel'
      if (g.mode === 'pinch') {
        if (pts.size === 1) startPan([...pts.values()][0])
        if (pts.size === 0) g.mode = 'none'
        g.moved = true
        return
      }
      if (pts.size > 0) return
      if (g.mode === 'item') {
        if (g.dragging) live.current.onDragEnd(!cancelled)
        else if (!cancelled) live.current.onTap(g.id)
      } else if (g.mode === 'pan' && !g.moved && !cancelled) live.current.onTap(null)
      g.mode = 'none'
      g.dragging = false
    }

    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = localPoint(e.clientX, e.clientY)
      if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))
        zoomAround(p, view.current.s * f)
      } else {
        view.current = { ...view.current, x: view.current.x - e.deltaX }
        apply()
      }
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apply, zoomAround])

  // ---------- drawing ----------
  const floor = useMemo(() => floorFor(venueType), [venueType])
  const drawFloor = useCallback(
    (ctx: Konva.Context) => {
      const c = ctx._context
      const cells = shapeCells(shape)
      const pt = (x: number, y: number) => iso(x, y)
      const poly = (ps: { x: number; y: number }[], fill: string) => {
        c.beginPath()
        c.moveTo(ps[0].x, ps[0].y)
        for (let i = 1; i < ps.length; i++) c.lineTo(ps[i].x, ps[i].y)
        c.closePath()
        c.fillStyle = fill
        c.fill()
      }
      // Soft shadow under the diorama
      c.save()
      c.globalAlpha = 0.22
      for (const [x, y] of cells) {
        const a = pt(x, y)
        const b = pt(x + 1, y)
        const d = pt(x + 1, y + 1)
        const e = pt(x, y + 1)
        const o = EDGE + 22
        poly([{ x: a.x, y: a.y + o }, { x: b.x, y: b.y + o }, { x: d.x, y: d.y + o }, { x: e.x, y: e.y + o }], '#1E2433')
      }
      c.restore()
      // Raised edge: brick faces on the sides that face us
      for (const [x, y] of cells) {
        if (!inShape(shape, x + 1, y)) {
          const a = pt(x + 1, y)
          const b = pt(x + 1, y + 1)
          poly([a, b, { x: b.x, y: b.y + EDGE }, { x: a.x, y: a.y + EDGE }], '#93492F')
          c.strokeStyle = 'rgba(240,200,170,0.35)'
          c.lineWidth = 1.2
          c.beginPath()
          c.moveTo(a.x, a.y + EDGE / 2)
          c.lineTo(b.x, b.y + EDGE / 2)
          c.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2)
          c.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2 + EDGE / 2)
          c.stroke()
        }
        if (!inShape(shape, x, y + 1)) {
          const a = pt(x, y + 1)
          const b = pt(x + 1, y + 1)
          poly([a, b, { x: b.x, y: b.y + EDGE }, { x: a.x, y: a.y + EDGE }], '#B0603F')
          c.strokeStyle = 'rgba(250,215,185,0.4)'
          c.lineWidth = 1.2
          c.beginPath()
          c.moveTo(a.x, a.y + EDGE / 2)
          c.lineTo(b.x, b.y + EDGE / 2)
          c.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + EDGE / 2)
          c.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2 + EDGE)
          c.stroke()
        }
      }
      // Floor tiles
      for (const [x, y] of cells) {
        const ps = [pt(x, y), pt(x + 1, y), pt(x + 1, y + 1), pt(x, y + 1)]
        poly(ps, (x + y) % 2 === 0 ? floor.base : floor.alt)
        c.strokeStyle = floor.grout
        c.lineWidth = 1
        c.stroke()
      }
      // Ivory lip along the front edges
      c.strokeStyle = '#F6EBDA'
      c.lineWidth = 3
      c.lineCap = 'round'
      c.beginPath()
      for (const [x, y] of cells) {
        if (!inShape(shape, x + 1, y)) {
          const a = pt(x + 1, y)
          const b = pt(x + 1, y + 1)
          c.moveTo(a.x, a.y)
          c.lineTo(b.x, b.y)
        }
        if (!inShape(shape, x, y + 1)) {
          const a = pt(x, y + 1)
          const b = pt(x + 1, y + 1)
          c.moveTo(a.x, a.y)
          c.lineTo(b.x, b.y)
        }
      }
      c.stroke()
      // Low parapet on the back edges
      for (const [x, y] of cells) {
        if (!inShape(shape, x - 1, y)) {
          const a = pt(x, y)
          const b = pt(x, y + 1)
          poly([a, b, { x: b.x, y: b.y - PARAPET }, { x: a.x, y: a.y - PARAPET }], '#C47A5A')
        }
        if (!inShape(shape, x, y - 1)) {
          const a = pt(x, y)
          const b = pt(x + 1, y)
          poly([a, b, { x: b.x, y: b.y - PARAPET }, { x: a.x, y: a.y - PARAPET }], '#B56B4C')
        }
      }
      c.strokeStyle = '#F6EBDA'
      c.lineWidth = 3
      c.beginPath()
      for (const [x, y] of cells) {
        if (!inShape(shape, x - 1, y)) {
          const a = pt(x, y)
          const b = pt(x, y + 1)
          c.moveTo(a.x, a.y - PARAPET)
          c.lineTo(b.x, b.y - PARAPET)
        }
        if (!inShape(shape, x, y - 1)) {
          const a = pt(x, y)
          const b = pt(x + 1, y)
          c.moveTo(a.x, a.y - PARAPET)
          c.lineTo(b.x, b.y - PARAPET)
        }
      }
      c.stroke()
    },
    [shape, floor],
  )

  const drawMarks = useCallback(
    (ctx: Konva.Context) => {
      const c = ctx._context
      for (const { p, tone } of marks) {
        const a = iso(p.x0, p.y0)
        const b = iso(p.x1, p.y0)
        const d = iso(p.x1, p.y1)
        const e = iso(p.x0, p.y1)
        c.beginPath()
        c.moveTo(a.x, a.y)
        c.lineTo(b.x, b.y)
        c.lineTo(d.x, d.y)
        c.lineTo(e.x, e.y)
        c.closePath()
        if (tone === 'sel') {
          c.fillStyle = 'rgba(201,162,75,0.28)'
          c.fill()
          c.strokeStyle = '#C9A24B'
          c.lineWidth = 3
          c.setLineDash([8, 6])
          c.stroke()
          c.setLineDash([])
        } else {
          c.fillStyle = tone === 'ok' ? 'rgba(123,155,131,0.6)' : 'rgba(217,107,107,0.6)'
          c.fill()
          c.strokeStyle = tone === 'ok' ? '#5E8068' : '#B84F4F'
          c.lineWidth = 2.5
          c.stroke()
        }
      }
    },
    [marks],
  )

  const sprite = (p: Placed, extra?: Partial<Konva.ImageConfig>) => {
    const s = set.sprites[p.def.id]
    if (!s) return null
    const b = spriteBox(p)
    const selected = p.item.id === selectedId
    return (
      <KImage
        key={p.item.id}
        image={s.img}
        x={b.mirror ? b.left + b.width : b.left}
        y={b.top}
        width={b.width}
        height={b.height}
        scaleX={b.mirror ? -1 : 1}
        opacity={p.item.id === draggingId ? 0.85 : 1}
        shadowColor={selected ? '#FFE3A0' : undefined}
        shadowBlur={selected ? 18 : 0}
        shadowEnabled={selected}
        listening={false}
        perfectDrawEnabled={false}
        {...extra}
      />
    )
  }

  return (
    <div ref={boxRef} className="absolute inset-0 touch-none select-none" style={{ touchAction: 'none' }} aria-label="Layout canvas" role="img">
      {size.w > 0 && (
        <Stage ref={stageRef} width={size.w} height={size.h} listening={false}>
          <Layer listening={false}>
            <Rect
              width={size.w}
              height={size.h}
              fillLinearGradientStartPoint={{ x: 0, y: 0 }}
              fillLinearGradientEndPoint={{ x: 0, y: size.h }}
              fillLinearGradientColorStops={[0, '#4A587A', 0.45, '#8C7FA0', 0.8, '#D9A9A2', 1, '#EBC0A6']}
            />
            {STARS.map(([x, y, r], i) => (
              <Circle key={i} x={x * size.w} y={y * size.h} radius={r * 1.4} fill="#FFF4D6" opacity={0.75} />
            ))}
          </Layer>
          <Layer ref={worldRef} listening={false}>
            <Shape sceneFunc={drawFloor} listening={false} perfectDrawEnabled={false} />
            {placed.floor.map((p) => sprite(p))}
            <Shape sceneFunc={drawMarks} listening={false} perfectDrawEnabled={false} />
            {placed.items.map((p) => sprite(p))}
            {placed.overhead.map((p) => sprite(p, { shadowColor: '#FFD27A', shadowBlur: 14, shadowEnabled: true, shadowOpacity: 0.9 }))}
          </Layer>
        </Stage>
      )}
    </div>
  )
}
