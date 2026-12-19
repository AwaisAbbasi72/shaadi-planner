// Link previews for invite links (/i/:token), e.g. when a card is pasted into WhatsApp.
//
// WhatsApp's preview crawler reads the page's <meta> tags but never runs JavaScript, so this
// function serves the normal app page (index.html) with the invite's own title, text and image
// filled in. It only READS the invite with get_invite: it never calls mark_invite_opened, so a
// preview is never counted as the guest opening their card. That still happens in the browser.

export const config = { runtime: 'edge' }

const FALLBACK = {
  title: 'You’re invited',
  description: 'Tap to open your invitation card and let the family know if you can come.',
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Families are in Pakistan; the crawler runs on a server in UTC, so show the time in PKT.
const when = (iso) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(new Date(iso))
    .replace(/ (am|pm)$/i, (m) => m.toUpperCase())

async function getInvite(token) {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  // Demo cards live in the browser only; tokens are UUIDs, so skip anything else
  if (!url || !key || !/^[0-9a-f-]{36}$/i.test(token)) return null
  try {
    const res = await fetch(`${url}/rest/v1/rpc/get_invite`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_invite_token: token }),
      signal: AbortSignal.timeout(2500), // the crawler won't wait long
    })
    return res.ok ? await res.json() : null
  } catch {
    return null
  }
}

export function metaFor(inv) {
  if (!inv) return FALLBACK
  const title = `${inv.event_name} · ${inv.couple_names}`
  const details = [inv.starts_at ? when(inv.starts_at) : null, inv.venue].filter(Boolean).join(' · ')
  const description = [`Dear ${inv.guest_name}, you’re invited.`, details ? `${details}.` : null, 'Tap to open your card and RSVP.']
    .filter(Boolean)
    .join(' ')
  return { title, description }
}

export function fillMeta(html, { title, description, url, image }) {
  const set = (attr, name, value) =>
    (h) => h.replace(new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(")`), `$1${esc(value)}$2`)
  return [
    (h) => h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`),
    set('name', 'description', description),
    set('property', 'og:title', title),
    set('property', 'og:description', description),
    set('property', 'og:url', url),
    set('property', 'og:image', image),
    set('property', 'og:image:alt', 'An invitation card that says You’re invited'),
    set('name', 'twitter:title', title),
    set('name', 'twitter:description', description),
    set('name', 'twitter:image', image),
  ].reduce((h, f) => f(h), html)
}

export default async function handler(req) {
  const url = new URL(req.url)
  const token = url.searchParams.get('token') || ''
  const origin = url.origin
  const pageUrl = `${origin}/i/${encodeURIComponent(token)}`

  const [page, inv] = await Promise.all([fetch(`${origin}/index.html`), getInvite(token)])
  if (!page.ok) return new Response('Please refresh the page.', { status: 502 })

  const html = fillMeta(await page.text(), { ...metaFor(inv), url: pageUrl, image: `${origin}/og/invite.jpg` })
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600',
      'X-Robots-Tag': 'noindex', // personal invitations should not show up in search
    },
  })
}
