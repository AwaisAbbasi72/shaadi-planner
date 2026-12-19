// Loads public/planner/sprites.json and every sprite picture once, plus an alpha mask per sprite
// so taps only pick an item where it is actually drawn (not its transparent corners).
import { useEffect, useState } from 'react'
import type { Defs, SpriteDef } from './geometry'

export interface Sprite {
  def: SpriteDef
  img: HTMLImageElement
  alpha: Uint8Array | null
  w: number
  h: number
}

export interface SpriteSet {
  list: SpriteDef[] // json order, for the dock
  defs: Defs
  sprites: Record<string, Sprite>
}

let loading: Promise<SpriteSet> | null = null

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Could not load ${src}`))
    img.src = src
  })
}

function alphaMask(img: HTMLImageElement): Uint8Array | null {
  try {
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, c.width, c.height).data
    const out = new Uint8Array(c.width * c.height)
    for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]
    return out
  } catch {
    return null
  }
}

export function loadSprites(): Promise<SpriteSet> {
  loading ??= (async () => {
    const res = await fetch('/planner/sprites.json')
    if (!res.ok) throw new Error('Could not load the planner items.')
    const list = (await res.json()) as SpriteDef[]
    const defs: Defs = Object.fromEntries(list.map((d) => [d.id, d]))
    const imgs = await Promise.all(list.map((d) => loadImage(d.src)))
    const sprites: Record<string, Sprite> = {}
    list.forEach((def, i) => {
      const img = imgs[i]
      sprites[def.id] = { def, img, alpha: alphaMask(img), w: img.naturalWidth, h: img.naturalHeight }
    })
    return { list, defs, sprites }
  })().catch((e) => {
    loading = null // let the next visit try again
    throw e
  })
  return loading
}

export function useSprites() {
  const [state, setState] = useState<{ set: SpriteSet | null; error: string | null }>({ set: null, error: null })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    loadSprites().then(
      (set) => live && setState({ set, error: null }),
      (e: unknown) => live && setState({ set: null, error: e instanceof Error ? e.message : 'Could not load.' }),
    )
    return () => {
      live = false
    }
  }, [attempt])
  return { ...state, retry: () => { setState({ set: null, error: null }); setAttempt((a) => a + 1) } }
}

/** Is the sprite drawn (not transparent) at this point of its box? u, v in 0..1. */
export function opaqueAt(s: Sprite, u: number, v: number): boolean {
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return false
  if (!s.alpha) return true
  const px = Math.floor(u * s.w)
  const py = Math.floor(v * s.h)
  return s.alpha[py * s.w + px] > 40
}
