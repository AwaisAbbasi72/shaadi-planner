// Grid logic for the layout planner. Everything is a plain square grid (x, y in tiles, 1 tile = 2 ft);
// only the drawing is isometric.
import type { LayoutItem, LayoutShape, VenueType } from '../lib/types'

export const TW = 64 // diamond width in world units
export const TH = TW / 2 // diamond height
export const FT_PER_TILE = 2
export const LIFT = TH * 2.4 // how high fairy lights float above the floor
export const EDGE = 20 // height of the raised diorama edge
export const PARAPET = 12 // low wall on the back edges

export interface SpriteDef {
  id: string
  label: string
  src: string
  px: [number, number]
  tilesW: number
  tilesD: number
  seats: number
  layer: 'floor' | 'item' | 'overhead'
  rotateTo: string | null
}
export type Defs = Record<string, SpriteDef>

// Most sprites are drawn with their long side (tilesW) running up-right on screen, which is the grid y axis.
// The stage art runs the other way, so its footprint is turned to match the picture.
const LONG_ALONG_X = new Set(['stage'])

/** Footprint on the grid: ex tiles along x, ey tiles along y. rot 90 mirrors the sprite and swaps them. */
export function extent(def: SpriteDef, rot: 0 | 90): { ex: number; ey: number } {
  let ex = def.tilesD
  let ey = def.tilesW
  if (LONG_ALONG_X.has(def.id)) [ex, ey] = [ey, ex]
  return rot === 90 ? { ex: ey, ey: ex } : { ex, ey }
}

/** Grid point → world (screen before zoom/pan). (0,0) is the back corner of the venue. */
export const iso = (x: number, y: number) => ({ x: ((x - y) * TW) / 2, y: ((x + y) * TH) / 2 })
/** World → grid point (floats). */
export const fromIso = (sx: number, sy: number) => ({ x: sy / TH + sx / TW, y: sy / TH - sx / TW })

export function inShape(s: LayoutShape, cx: number, cy: number): boolean {
  if (cx < 0 || cy < 0 || cx >= s.w || cy >= s.d) return false
  if (s.kind === 'L' && s.cut && cx >= s.w - s.cut.w && cy < s.cut.d) return false
  return true
}

export function shapeCells(s: LayoutShape): [number, number][] {
  const out: [number, number][] = []
  for (let y = 0; y < s.d; y++) for (let x = 0; x < s.w; x++) if (inShape(s, x, y)) out.push([x, y])
  return out
}

export const areaSqFt = (s: LayoutShape) => shapeCells(s).length * FT_PER_TILE * FT_PER_TILE

export interface Placed {
  item: LayoutItem
  def: SpriteDef
  x0: number
  y0: number
  x1: number // exclusive
  y1: number
}

export function place(item: LayoutItem, defs: Defs): Placed | null {
  const def = defs[item.sprite]
  if (!def) return null
  const { ex, ey } = extent(def, item.rot)
  return { item, def, x0: item.x, y0: item.y, x1: item.x + ex, y1: item.y + ey }
}

const overlaps = (a: Placed, b: Placed) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
// Rugs only clash with rugs, items with items; fairy lights hang over anything.
const clashes = (a: Placed, b: Placed) => a.def.layer !== 'overhead' && a.def.layer === b.def.layer && overlaps(a, b)

/** Inside the venue and not on top of another item of the same layer. */
export function fits(p: Placed, shape: LayoutShape, items: LayoutItem[], defs: Defs, ignoreId?: string): boolean {
  for (let y = p.y0; y < p.y1; y++) for (let x = p.x0; x < p.x1; x++) if (!inShape(shape, x, y)) return false
  for (const other of items) {
    if (other.id === p.item.id || other.id === ignoreId) continue
    const q = place(other, defs)
    if (q && clashes(p, q)) return false
  }
  return true
}

/** The nearest free spot to (nx, ny) where this sprite fits, or null if the venue is full. */
export function findSpot(
  sprite: string,
  rot: 0 | 90,
  near: { x: number; y: number },
  shape: LayoutShape,
  items: LayoutItem[],
  defs: Defs,
): { x: number; y: number } | null {
  const def = defs[sprite]
  if (!def) return null
  const { ex, ey } = extent(def, rot)
  const tx = Math.round(near.x - ex / 2)
  const ty = Math.round(near.y - ey / 2)
  const spots: [number, number, number][] = []
  for (let y = 0; y <= shape.d - ey; y++)
    for (let x = 0; x <= shape.w - ex; x++) spots.push([x, y, (x - tx) ** 2 + (y - ty) ** 2])
  spots.sort((a, b) => a[2] - b[2])
  for (const [x, y] of spots) {
    const p = place({ id: '__probe', sprite, x, y, rot }, defs)!
    if (fits(p, shape, items, defs)) return { x, y }
  }
  return null
}

/** Clamp a footprint's top corner so it stays inside the venue's bounding box. */
export function clampTo(shape: LayoutShape, ex: number, ey: number, x: number, y: number) {
  return { x: Math.min(Math.max(0, x), Math.max(0, shape.w - ex)), y: Math.min(Math.max(0, y), Math.max(0, shape.d - ey)) }
}

export const seatCount = (items: LayoutItem[], defs: Defs) => items.reduce((s, i) => s + (defs[i.sprite]?.seats ?? 0), 0)

/**
 * Painter's order for the isometric view. A is behind B when it ends before B starts on either grid axis.
 * Footprints that don't overlap on screen can go in any order; ties fall back to depth (x + y of the front corner).
 */
export function depthSort(list: Placed[]): Placed[] {
  const n = list.length
  const key = list.map((p) => p.x1 + p.y1 + (p.x0 + p.y0) * 0.01)
  const behind = (a: Placed, b: Placed) => a.x1 <= b.x0 || a.y1 <= b.y0
  const indeg = new Array<number>(n).fill(0)
  const adj: number[][] = list.map(() => [])
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      if (behind(list[i], list[j]) && !behind(list[j], list[i])) {
        adj[i].push(j)
        indeg[j]++
      }
    }
  const done = new Array<boolean>(n).fill(false)
  const out: Placed[] = []
  for (let k = 0; k < n; k++) {
    let best = -1
    for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (best < 0 || key[i] < key[best])) best = i
    if (best < 0) {
      // A cycle (only while dragging over something): take the shallowest one left
      for (let i = 0; i < n; i++) if (!done[i] && (best < 0 || key[i] < key[best])) best = i
    }
    done[best] = true
    out.push(list[best])
    for (const j of adj[best]) indeg[j]--
  }
  return out
}

/** Where a sprite's picture sits in world units. Width matches the footprint diamond; bottom sits on its front corner. */
export function spriteBox(p: Placed) {
  const ex = p.x1 - p.x0
  const ey = p.y1 - p.y0
  const top = iso(p.x0, p.y0)
  const width = ((ex + ey) * TW) / 2
  const height = (width * p.def.px[1]) / p.def.px[0]
  const left = top.x - (ey * TW) / 2
  let y: number
  if (p.def.layer === 'floor') y = top.y + ((ex + ey) * TH) / 4 - height / 2 // flat: centred on the footprint
  else y = top.y + ((ex + ey) * TH) / 2 - height + (p.def.layer === 'overhead' ? -LIFT : 0)
  return { left, top: y, width, height, mirror: p.item.rot === 90 }
}

export interface Floor {
  base: string
  alt: string
  grout: string
}

/** Floor tiles by venue type. */
export function floorFor(v: VenueType): Floor {
  switch (v) {
    case 'roof':
      return { base: '#DCC9AE', alt: '#D2BEA1', grout: '#C2AB8D' }
    case 'farmhouse':
      return { base: '#A9BE8E', alt: '#9EB483', grout: '#8DA373' }
    case 'street':
      return { base: '#7D7677', alt: '#746D6E', grout: '#655F60' }
    default: // courtyard / home / hall / other
      return { base: '#F4EAD8', alt: '#EADCC5', grout: '#DCCBB0' }
  }
}

export function defaultShape(): LayoutShape {
  return { kind: 'rect', w: 16, d: 12 } // 32 x 24 ft
}

export const uid = () => `li-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
