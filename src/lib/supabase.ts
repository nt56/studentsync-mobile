import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

import { secureKv } from "@/lib/secure-kv";
import type { Database } from "@/types/database";

// Database types are generated from the local schema: `npm run db:types`.
export const supabase = createClient<Database>(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_KEY!,
  {
    auth: {
      // Encrypted: see secure-kv.ts.
      storage: secureKv,
      // PKCE is what GitHub sign-in needs (plan 02). Typed email codes don't care.
      flowType: "pkce",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

/**
 * A short-lived client that keeps its session in memory only. Used to check a
 * password without replacing the signed-in session (see changePassword).
 */
export function createThrowawayClient() {
  return createClient<Database>(
    process.env.EXPO_PUBLIC_SUPABASE_URL!,
    process.env.EXPO_PUBLIC_SUPABASE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "studentsync-throwaway",
      },
    },
  );
}

// The old client kept its session unencrypted in AsyncStorage. Delete it
// (not copy it): people sign in again once.
void AsyncStorage.getAllKeys()
  .then((keys) => {
    const old = keys.filter((k) => /^sb-.*-auth-token/.test(k));
    return old.length ? AsyncStorage.multiRemove(old) : undefined;
  })
  .catch(() => {});

// React Native cannot tell supabase-js when the app is in the foreground, so
// token refresh is paused and resumed here. Register this only once.
AppState.addEventListener("change", (state) => {
  if (state === "active") void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
