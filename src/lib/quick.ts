// Quick expenses: the floating "+" logs a spend as a budget item (spent = planned = amount).
// No database changes: the chip maps onto an existing budget category, and this device
// remembers which items were quick expenses (for the "Recent" list and Undo on the Budget tab).
import { format } from 'date-fns'
import { pkr } from './format'
import type { Side } from './types'
import type { GuideName } from '../components/Guide'

export type ChipId = 'fuel' | 'gifts' | 'food' | 'clothes' | 'jewellery' | 'decor' | 'transport' | 'venue' | 'other'

export const CHIPS: { id: ChipId; label: string }[] = [
  { id: 'fuel', label: 'Fuel' },
  { id: 'gifts', label: 'Gifts' },
  { id: 'food', label: 'Food' },
  { id: 'clothes', label: 'Clothes' },
  { id: 'jewellery', label: 'Jewellery' },
  { id: 'decor', label: 'Decor' },
  { id: 'transport', label: 'Transport' },
  { id: 'venue', label: 'Venue' },
  { id: 'other', label: 'Other' },
]

export const chipLabel = (id: ChipId) => CHIPS.find((c) => c.id === id)?.label ?? 'Other'

/** The budget category each chip is stored under (the schema's fixed list has no "fuel"). */
export function chipCategory(id: ChipId, side: Side): string {
  switch (id) {
    case 'fuel':
    case 'transport':
      return 'transport'
    case 'gifts':
      return 'gifts'
    case 'food':
      return 'food_menu'
    case 'clothes':
      return side === 'bride' ? 'clothes_bride' : 'clothes_groom'
    case 'jewellery':
      return 'jewellery_gold'
    case 'decor':
      return 'decor'
    case 'venue':
      return 'venue'
    default:
      return 'other'
  }
}

/** Budget item label: "Fuel" or "Fuel: Petrol to Lahore". */
export function quickLabel(chip: ChipId, note: string) {
  const n = note.trim()
  return n ? `${chipLabel(chip)}: ${n}` : chipLabel(chip)
}

// ---- Recent quick expenses on this device (reactive) ----
export interface QuickEntry {
  id: string
  chip: ChipId
  at: number
}

const key = (token: string) => `shaadi.quick.${token}`
const EVT = 'shaadi-quick'
const cache = new Map<string, { raw: string | null; list: QuickEntry[] }>()

export function readQuick(token: string): QuickEntry[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key(token))
  } catch {
    /* ignore */
  }
  const hit = cache.get(token)
  if (hit && hit.raw === raw) return hit.list // stable reference for useSyncExternalStore
  let list: QuickEntry[] = []
  try {
    const parsed = JSON.parse(raw || '[]')
    list = Array.isArray(parsed) ? parsed : []
  } catch {
    list = []
  }
  cache.set(token, { raw, list })
  return list
}

function writeQuick(token: string, list: QuickEntry[]) {
  try {
    localStorage.setItem(key(token), JSON.stringify(list.slice(0, 20)))
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(EVT))
}

export function addQuick(token: string, entry: QuickEntry) {
  writeQuick(token, [entry, ...readQuick(token).filter((e) => e.id !== entry.id)])
}

export function removeQuick(token: string, id: string) {
  writeQuick(token, readQuick(token).filter((e) => e.id !== id))
}

export function subscribeQuick(cb: () => void) {
  window.addEventListener(EVT, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(EVT, cb)
    window.removeEventListener('storage', cb)
  }
}

// ---- Receipt: share text and a PNG card in the app's style ----
export interface Receipt {
  amount: number
  chip: ChipId
  note: string
  eventName: string | null
  couple: string
  at: Date
  who: GuideName
}

export function receiptText(r: Receipt) {
  const what = r.note.trim() ? `${chipLabel(r.chip)} (${r.note.trim()})` : chipLabel(r.chip)
  return `${pkr(r.amount)} spent on ${what}${r.eventName ? ` for the ${r.eventName}` : ''}. ${r.couple}’s shaadi · ${format(r.at, 'd MMM yyyy, h:mm a')}`
}

const W = 1080
const H = 1350
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
const SERIF = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Georgia, serif'

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t.trimEnd()}…`
}

/** Draws the receipt card (1080×1350, good for WhatsApp and Instagram) and returns it as a PNG file. */
export async function buildReceiptPng(r: Receipt): Promise<File> {
  try {
    await Promise.all([document.fonts.load(`600 120px ${SERIF}`), document.fonts.load(`italic 600 48px ${SERIF}`)])
  } catch {
    /* fallback serif is fine */
  }
  const guide = await loadImage(`/guides/${r.who}-celebrate.webp`)

  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!

  // Twilight backdrop, like the app
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#3A1E2C')
  sky.addColorStop(0.45, '#2E3A46')
  sky.addColorStop(1, '#5A2A36')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)

  // Fairy lights strung along the top
  ctx.strokeStyle = 'rgba(255,214,140,0.35)'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const x = t * W
    const y = 40 + Math.sin(Math.PI * t) * 60
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  for (let i = 0; i < 15; i++) {
    const t = (i + 0.5) / 15
    const x = t * W
    const y = 40 + Math.sin(Math.PI * t) * 60
    const g = ctx.createRadialGradient(x, y, 0, x, y, 22)
    g.addColorStop(0, 'rgba(255,244,214,1)')
    g.addColorStop(0.35, 'rgba(255,210,122,0.85)')
    g.addColorStop(1, 'rgba(255,190,100,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, 22, 0, Math.PI * 2)
    ctx.fill()
  }

  // Ivory receipt card with a torn (zigzag) bottom edge
  const cx = 110
  const cy = 250
  const cw = W - 220
  const ch = 900
  ctx.save()
  ctx.shadowColor = 'rgba(20,16,24,0.45)'
  ctx.shadowBlur = 50
  ctx.shadowOffsetY = 20
  ctx.fillStyle = '#FBF6EE'
  ctx.beginPath()
  ctx.moveTo(cx + 48, cy)
  ctx.arcTo(cx + cw, cy, cx + cw, cy + ch, 48)
  ctx.lineTo(cx + cw, cy + ch)
  const teeth = 18
  for (let i = teeth; i >= 0; i--) {
    const x = cx + (cw / teeth) * i
    ctx.lineTo(x, cy + ch + (i % 2 ? 0 : 22))
  }
  ctx.lineTo(cx, cy + 48)
  ctx.arcTo(cx, cy, cx + 48, cy, 48)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // Gold hairline inside the card
  ctx.strokeStyle = 'rgba(201,162,75,0.6)'
  ctx.lineWidth = 3
  roundRect(ctx, cx + 24, cy + 24, cw - 48, ch - 40, 32)
  ctx.stroke()

  // The guide celebrating, peeking over the card
  const gs = 230
  const gx = W / 2 - gs / 2
  const gy = cy - gs / 2 - 20
  ctx.save()
  ctx.shadowColor = 'rgba(46,58,70,0.45)'
  ctx.shadowBlur = 30
  ctx.shadowOffsetY = 10
  ctx.fillStyle = '#FBF6EE'
  ctx.beginPath()
  ctx.arc(W / 2, gy + gs / 2, gs / 2 + 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  if (guide) ctx.drawImage(guide, gx, gy, gs, gs)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  // Eyebrow
  ctx.fillStyle = '#9A7A2E'
  ctx.font = `700 30px ${SANS}`
  ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '6px'
  ctx.fillText('EXPENSE LOGGED', W / 2, cy + 200)
  ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px'

  // Amount
  ctx.fillStyle = '#7A1F2B'
  ctx.font = `600 132px ${SERIF}`
  ctx.fillText(fit(ctx, pkr(r.amount), cw - 120), W / 2, cy + 345)

  // Category pill
  ctx.font = `700 40px ${SANS}`
  const label = chipLabel(r.chip)
  const pw = ctx.measureText(label).width + 80
  ctx.fillStyle = 'rgba(201,162,75,0.28)'
  roundRect(ctx, W / 2 - pw / 2, cy + 390, pw, 72, 36)
  ctx.fill()
  ctx.strokeStyle = 'rgba(201,162,75,0.7)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = '#2A1A1F'
  ctx.fillText(label, W / 2, cy + 440)

  // Dashed tear line
  ctx.strokeStyle = 'rgba(42,26,31,0.2)'
  ctx.lineWidth = 3
  ctx.setLineDash([14, 12])
  ctx.beginPath()
  ctx.moveTo(cx + 70, cy + 520)
  ctx.lineTo(cx + cw - 70, cy + 520)
  ctx.stroke()
  ctx.setLineDash([])

  // Detail rows
  const rows: [string, string][] = [
    ['Function', r.eventName ?? 'General'],
    ['Note', r.note.trim() || '—'],
    ['When', format(r.at, 'd MMM yyyy, h:mm a')],
  ]
  rows.forEach(([k, v], i) => {
    const y = cy + 600 + i * 78
    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(42,26,31,0.6)'
    ctx.font = `500 34px ${SANS}`
    ctx.fillText(k, cx + 80, y)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#2A1A1F'
    ctx.font = `600 36px ${SANS}`
    ctx.fillText(fit(ctx, v, cw - 360), cx + cw - 80, y)
  })

  // Couple names
  ctx.textAlign = 'center'
  ctx.fillStyle = '#7A1F2B'
  ctx.font = `italic 600 50px ${SERIF}`
  ctx.fillText(fit(ctx, `${r.couple}’s shaadi`, cw - 140), W / 2, cy + ch - 70)

  // Footer wordmark: two gold rings + name
  const fy = H - 70
  ctx.font = `600 38px ${SERIF}`
  const brand = 'Shaadi Planner'
  const bw = ctx.measureText(brand).width
  const rx = W / 2 - bw / 2 - 40
  ctx.lineWidth = 4
  ctx.strokeStyle = '#C9A24B'
  ctx.beginPath()
  ctx.arc(rx - 8, fy - 12, 15, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = '#E8C979'
  ctx.beginPath()
  ctx.arc(rx + 8, fy - 12, 15, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#FBF6EE'
  ctx.textAlign = 'left'
  ctx.fillText(brand, W / 2 - bw / 2 + 10, fy)

  const blob = await new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'))
  const stamp = format(r.at, 'yyyy-MM-dd-HHmm')
  return new File([blob], `shaadi-expense-${stamp}.png`, { type: 'image/png' })
}
