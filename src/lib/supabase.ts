import type { SupabaseClient } from '@supabase/supabase-js'

let client: Promise<SupabaseClient> | null = null

/**
 * Lazily created so a missing env var shows a friendly error instead of a blank page.
 * The library itself is loaded on first use, so the demo and first paint don't download it.
 */
export function supabase(): Promise<SupabaseClient> {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) {
    return Promise.reject(new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'))
  }
  client = import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
  )
  client.catch(() => {
    client = null // a failed download (offline) can be retried
  })
  return client
}
