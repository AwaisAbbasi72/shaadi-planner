import { supabase } from './supabase'
import type { NewWedding, WeddingBundle } from './types'

function fail(error: { message: string }): never {
  throw new Error(error.message)
}

export async function createWedding(payload: NewWedding): Promise<string> {
  const { data, error } = await supabase().rpc('create_wedding', { payload })
  if (error) fail(error)
  return data as string
}

/** Returns null when the token doesn't match a wedding. */
export async function getWedding(adminToken: string): Promise<WeddingBundle | null> {
  const { data, error } = await supabase().rpc('get_wedding', { p_admin_token: adminToken })
  if (error) fail(error)
  return (data as WeddingBundle | null) ?? null
}
