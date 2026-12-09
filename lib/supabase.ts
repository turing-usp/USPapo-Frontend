/** The Supabase client. EXPO_PUBLIC_* values are inlined at build time (the anon key is public; RLS protects the data). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

declare const process: { env: Record<string, string | undefined> };

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anonKey) {
  throw new Error('Defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY no .env antes do build.');
}

/** The project URL and public key, for the few calls outside the client (lib/auth.ts: googleAtivo). */
export const SUPABASE_URL = url;
export const SUPABASE_ANON_KEY = anonKey;

export const supabase = createClient(url, anonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // Web: only Google's PKCE `?code=` (native OAuth returns through a deep link instead). A
    // fragment session is a recovery link, which lib/auth opens itself.
    detectSessionInUrl: Platform.OS === 'web' ? () => false : false,
    flowType: 'pkce',
  },
});

// Token refresh runs only while the app is in front (a timer in the background wastes battery and
// fails offline); it restarts, with a refresh if due, when the app comes back.
AppState.addEventListener('change', (estado) => {
  if (estado === 'active') void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
