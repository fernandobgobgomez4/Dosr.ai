// Remove this phone's session without asking the server (Settings' sign-out, lib/emailSignUp's
// rollback). supabase.auth.signOut({ scope: 'local' }) still calls the server's logout first and,
// offline, returns an error without removing anything, so this goes to auth-js's own remover.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export async function dropLocalSession(): Promise<void> {
  const auth = supabase.auth as unknown as { _removeSession?: () => Promise<void>; storageKey?: string };
  try {
    if (typeof auth._removeSession === 'function') {
      await auth._removeSession(); // clears storage and tells every listener SIGNED_OUT
    } else if (auth.storageKey) {
      const k = auth.storageKey;
      await AsyncStorage.multiRemove([k, `${k}-code-verifier`, `${k}-user`]);
    }
  } catch {
    // nothing more this phone can do; the sign-in screen still follows
  }
}
