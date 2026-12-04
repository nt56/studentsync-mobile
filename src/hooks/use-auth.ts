import { supabase } from "@/lib/supabase";
import { baseApi } from "@/store/api/base-api";
import { useSignOutMutation } from "@/store/api/auth-api";
import { useGetMeQuery } from "@/store/api/profile-api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { signedIn, signedOut } from "@/store/slices/auth-slice";
import * as Sentry from "@sentry/react-native";
import { useCallback, useEffect } from "react";

/**
 * Feeds the auth slice from supabase-js. Mount exactly ONCE, in the root layout.
 *
 * onAuthStateChange fires INITIAL_SESSION on launch (from the encrypted
 * storage), then SIGNED_IN, TOKEN_REFRESHED and SIGNED_OUT. The callback only
 * dispatches: calling supabase-js from inside it can deadlock.
 */
export function useAuthListener() {
  const dispatch = useAppDispatch();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        dispatch(signedIn(session.user.id));
        Sentry.setUser({ id: session.user.id });
      } else {
        dispatch(signedOut());
        dispatch(baseApi.util.resetApiState());
        Sentry.setUser(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [dispatch]);
}

/** The signed-in user's profile. Skipped while signed out. */
export function useMe() {
  const userId = useAppSelector((s) => s.auth.userId);
  const status = useAppSelector((s) => s.auth.status);
  return useGetMeQuery(userId ?? "", { skip: status !== "signedIn" || !userId });
}

/** Ends this phone's session and clears everything cached for the account. */
export function useSignOut() {
  const [signOutMutation, { isLoading }] = useSignOutMutation();
  const dispatch = useAppDispatch();
  const signOut = useCallback(async () => {
    // Offline is fine: the local session is removed before the server is asked.
    await signOutMutation().unwrap().catch(() => {});
    dispatch(signedOut());
    dispatch(baseApi.util.resetApiState());
  }, [signOutMutation, dispatch]);
  return { signOut, isSigningOut: isLoading };
}
