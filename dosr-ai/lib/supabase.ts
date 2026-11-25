import 'react-native-url-polyfill/auto'
import { createClient } from '@supabase/supabase-js'
import { Platform } from 'react-native'
import { noteRequestFailure } from './syncHealth'

// Remembers why the last database/storage request failed (status + Postgres/PostgREST
// code only, never the message or body), so lib/syncHealth.ts can tell "offline at the
// gym" from a real bug when a sync keeps failing. Responses pass through untouched.
const trackedFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url
  const tracked = url.includes('/rest/v1/') || url.includes('/storage/v1/')
  try {
    const res = await fetch(input, init)
    if (tracked && !res.ok) {
      let code: string | undefined
      try {
        const body = await res.clone().json()
        if (typeof body?.code === 'string' || typeof body?.code === 'number') code = String(body.code).slice(0, 16)
      } catch {
        // not JSON: the status is enough
      }
      noteRequestFailure({ network: false, status: res.status, code })
    }
    return res
  } catch (e) {
    if (tracked) noteRequestFailure({ network: true })
    throw e
  }
}

const supabaseUrl = 'https://jkyqoatqlfdmfvhnebfj.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpreXFvYXRxbGZkbWZ2aG5lYmZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc5NjQ2MzMsImV4cCI6MjA5MzU0MDYzM30.skecbIhzqw-ZlqGhuCLdhQQJ7M5_EFhE5ABgoudd8NM'

const authStorage = Platform.OS === 'web' ? undefined : (() => {
  const AsyncStorage = require('@react-native-async-storage/async-storage').default
  return AsyncStorage
})()

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: authStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: { fetch: trackedFetch },
})