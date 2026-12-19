// Weddings this device has created/opened, so the admin link is never lost.
export interface SavedWedding {
  token: string
  names: string
  savedAt: number
}

const KEY = 'shaadi.weddings'
const DISMISS = 'shaadi.saveBannerDismissed.'

export function listSaved(): SavedWedding[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function rememberWedding(token: string, names: string) {
  try {
    const rest = listSaved().filter((w) => w.token !== token)
    localStorage.setItem(KEY, JSON.stringify([{ token, names, savedAt: Date.now() }, ...rest].slice(0, 10)))
  } catch {
    /* private mode: ignore */
  }
}

export function bannerDismissed(token: string): boolean {
  try {
    return localStorage.getItem(DISMISS + token) === '1'
  } catch {
    return false
  }
}

export function dismissBanner(token: string) {
  try {
    localStorage.setItem(DISMISS + token, '1')
  } catch {
    /* ignore */
  }
}

// ---- Setup questionnaire draft: closing the sheet never loses answers ----
const DRAFT = 'shaadi.setupDraft'

export function loadDraft<T>(): T | null {
  try {
    const raw = localStorage.getItem(DRAFT)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function saveDraft(draft: unknown) {
  try {
    localStorage.setItem(DRAFT, JSON.stringify(draft))
  } catch {
    /* ignore */
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT)
  } catch {
    /* ignore */
  }
}

// ---- "Ready to plan your own shaadi?" nudge: once per session ----
const NUDGE = 'shaadi.demoNudgeShown'

export function nudgeShown(): boolean {
  try {
    return sessionStorage.getItem(NUDGE) === '1'
  } catch {
    return false
  }
}

export function markNudgeShown() {
  try {
    sessionStorage.setItem(NUDGE, '1')
  } catch {
    /* ignore */
  }
}
