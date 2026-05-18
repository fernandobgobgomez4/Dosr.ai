import 'react-native-url-polyfill/auto'
import { createClient } from '@supabase/supabase-js'
import { Platform } from 'react-native'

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
})