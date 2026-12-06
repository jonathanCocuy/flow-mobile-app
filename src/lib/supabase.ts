import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Disable Supabase trace propagation — no OTel runtime in this app.
// The extractor key is what supabase-js checks before injecting traceparent headers.
delete (globalThis as Record<symbol, unknown>)[
  Symbol.for('@supabase/supabase-js.traceContextExtractor')
];

// ── Storage adapter ───────────────────────────────────────────────────────────
// AsyncStorage, not expo-secure-store: a Supabase session (access + refresh
// token + user metadata) routinely exceeds the ~2048-byte value limit
// expo-secure-store enforces on Android, and that failure was being swallowed
// silently — the session looked saved but never actually persisted, so the
// app bounced back to the welcome screen after a seemingly successful
// sign-in/sign-up. This matches Supabase's own React Native guidance.
const SupabaseStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      return await AsyncStorage.getItem(key);
    } catch (e) {
      console.warn('[supabase storage] getItem failed', key, e);
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      await AsyncStorage.setItem(key, value);
    } catch (e) {
      console.warn('[supabase storage] setItem failed', key, e);
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      await AsyncStorage.removeItem(key);
    } catch (e) {
      console.warn('[supabase storage] removeItem failed', key, e);
    }
  },
};

// ── Supabase client ────────────────────────────────────────────────────────────
// Replace these with your project's URL and anon key from supabase.com/dashboard
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: SupabaseStorageAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});
