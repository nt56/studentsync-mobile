import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import * as WebBrowser from "expo-web-browser";

import { attempt, toApiResult, type AppError } from "@/lib/errors";
import { OAUTH_REDIRECT, parseOAuthRedirect } from "@/lib/oauth";
import { clearSecureKv } from "@/lib/secure-kv";
import { createThrowawayClient, supabase } from "@/lib/supabase";
import type { SignUpForm } from "@/lib/validators";
import type { RootState } from "../index";
import { recoveryFinished, recoveryStarted } from "../slices/auth-slice";
import { baseApi } from "./base-api";

type Ok = { data: null };
const ok: Ok = { data: null };

/** Social sign-in that the person backed out of is not an error. */
export type SocialResult = { cancelled: boolean };

const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
/** Without a web client ID there is nothing to sign in with: hide the button. */
export const googleSignInEnabled = !!googleWebClientId;

let googleConfigured = false;
function configureGoogle() {
  if (googleConfigured) return;
  GoogleSignin.configure({
    // Supabase checks the ID token's audience against this (web) client ID.
    webClientId: googleWebClientId,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  });
  googleConfigured = true;
}

const appError = (code: string): { error: AppError } => toApiResult({ code });

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signIn: build.mutation<null, { email: string; password: string }>({
      queryFn: ({ email, password }) =>
        attempt(async () => {
          const { error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          return error ? toApiResult(error) : ok;
        }),
      invalidatesTags: ["Me"],
    }),

    /**
     * Google's own sheet on the phone signs a token; Supabase checks it against
     * the client IDs set on the Google provider. No browser, no redirect.
     */
    signInWithGoogle: build.mutation<SocialResult, void>({
      queryFn: () =>
        attempt<SocialResult>(async () => {
          configureGoogle();
          try {
            await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
            const response = await GoogleSignin.signIn();
            if (!isSuccessResponse(response)) return { data: { cancelled: true } };
            const token = response.data.idToken;
            if (!token) return appError("GOOGLE_UNAVAILABLE");
            // The free library can't pass a nonce, so the provider has
            // "Skip nonce check" on (see the plan's trade-off note).
            const { error } = await supabase.auth.signInWithIdToken({
              provider: "google",
              token,
            });
            return error ? toApiResult(error) : { data: { cancelled: false } };
          } catch (err) {
            if (isErrorWithCode(err)) {
              if (err.code === statusCodes.SIGN_IN_CANCELLED || err.code === statusCodes.IN_PROGRESS)
                return { data: { cancelled: true } };
              if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
                return appError("GOOGLE_UNAVAILABLE");
            }
            throw err;
          }
        }),
      invalidatesTags: ["Me"],
    }),

    /**
     * PKCE in four steps:
     *   1. supabase-js stores a secret verifier and gives us GitHub's URL
     *      (carrying only the verifier's hash).
     *   2. The in-app browser shows GitHub; it returns to OAUTH_REDIRECT
     *      with a one-time `code`.
     *   3. exchangeCodeForSession sends the code AND the verifier.
     *   4. Only this phone has the verifier, so an intercepted link is useless.
     */
    signInWithGitHub: build.mutation<SocialResult, void>({
      queryFn: () =>
        attempt<SocialResult>(async () => {
          const { data, error } = await supabase.auth.signInWithOAuth({
            provider: "github",
            options: { redirectTo: OAUTH_REDIRECT, skipBrowserRedirect: true },
          });
          if (error) return toApiResult(error);

          const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT);
          if (result.type !== "success") return { data: { cancelled: true } };

          const redirect = parseOAuthRedirect(result.url);
          if (redirect.kind === "cancelled") return { data: { cancelled: true } };
          if (redirect.kind === "error") return appError(redirect.code);
          const exchanged = await supabase.auth.exchangeCodeForSession(redirect.code);
          return exchanged.error
            ? toApiResult(exchanged.error)
            : { data: { cancelled: false } };
        }),
      invalidatesTags: ["Me"],
    }),

    /** Sign-up metadata is read by the Phase 0 trigger that creates the profile. */
    signUp: build.mutation<null, SignUpForm>({
      queryFn: (form) =>
        attempt(async () => {
          const { error } = await supabase.auth.signUp({
            email: form.email.trim(),
            password: form.password,
            options: {
              data: {
                first_name: form.firstName.trim(),
                last_name: form.lastName.trim(),
                gender: form.gender,
                date_of_birth: form.dateOfBirth,
                phone: form.phone.trim(),
                ...(form.collegeId ? { college_id: form.collegeId } : {}),
              },
            },
          });
          // An existing email returns no error (and no leak): the app goes to the
          // code screen either way.
          return error ? toApiResult(error) : ok;
        }),
    }),

    verifySignUp: build.mutation<null, { email: string; code: string }>({
      queryFn: ({ email, code }) =>
        attempt(async () => {
          const { error } = await supabase.auth.verifyOtp({
            email: email.trim(),
            token: code,
            type: "email",
          });
          return error ? toApiResult(error) : ok;
        }),
      invalidatesTags: ["Me"],
    }),

    resendSignUpCode: build.mutation<null, { email: string }>({
      queryFn: ({ email }) =>
        attempt(async () => {
          const { error } = await supabase.auth.resend({
            type: "signup",
            email: email.trim(),
          });
          return error ? toApiResult(error) : ok;
        }),
    }),

    requestPasswordReset: build.mutation<null, { email: string }>({
      queryFn: ({ email }) =>
        attempt(async () => {
          const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
          return error ? toApiResult(error) : ok;
        }),
    }),

    /**
     * Verify the code (that creates a recovery session), set the password,
     * end other devices.
     *
     * A code works once. If setting the password then fails (offline, a
     * password the server refuses), the recovery session is kept and
     * `recovering` stays on, so pressing the button again retries only the
     * password step. Leaving the screen ends that session (reset-password.tsx).
     */
    resetPassword: build.mutation<
      { othersSignedOut: boolean },
      { email: string; code: string; newPassword: string }
    >({
      queryFn: ({ email, code, newPassword }, api) =>
        attempt(async () => {
          // Reuse a recovery session from an earlier try only for the same email.
          let verified = false;
          if ((api.getState() as RootState).auth.recovering) {
            const { data: current } = await supabase.auth.getSession();
            verified =
              current.session?.user.email?.toLowerCase() === email.trim().toLowerCase();
          }
          if (!verified) {
            // Hold the router on this screen: verifying signs the person in.
            api.dispatch(recoveryStarted());
            const result = await supabase.auth.verifyOtp({
              email: email.trim(),
              token: code,
              type: "recovery",
            });
            if (result.error) {
              api.dispatch(recoveryFinished());
              return toApiResult(result.error);
            }
          }
          const updated = await supabase.auth.updateUser({ password: newPassword });
          if (updated.error) return toApiResult(updated.error);
          const others = await supabase.auth.signOut({ scope: "others" });
          api.dispatch(recoveryFinished());
          return { data: { othersSignedOut: !others.error } };
        }),
      invalidatesTags: ["Me"],
    }),

    /**
     * Supabase skips its current-password check for sessions that started
     * from a typed code (every app sign-up), so the app checks it itself: a
     * throwaway, memory-only client signs in with it. That session is ended
     * straight away; the signed-in session on this phone is untouched.
     */
    changePassword: build.mutation<
      { othersSignedOut: boolean },
      { currentPassword: string; newPassword: string }
    >({
      queryFn: ({ currentPassword, newPassword }) =>
        attempt(async () => {
          const { data: auth } = await supabase.auth.getSession();
          const email = auth.session?.user.email;
          if (!email) return appError("session_not_found");

          const checker = createThrowawayClient();
          const check = await checker.auth.signInWithPassword({ email, password: currentPassword });
          if (check.error) {
            return check.error.code === "invalid_credentials"
              ? appError("current_password_invalid")
              : toApiResult(check.error);
          }
          await checker.auth.signOut({ scope: "local" }).catch(() => {});

          const { error } = await supabase.auth.updateUser({
            password: newPassword,
            current_password: currentPassword,
          });
          if (error) return toApiResult(error);
          const others = await supabase.auth.signOut({ scope: "others" });
          return { data: { othersSignedOut: !others.error } };
        }),
    }),

    /**
     * Local scope: ends this phone only, and works offline. If supabase-js
     * can't remove the stored session, it is wiped directly, so a later launch
     * can never sign the person back in.
     */
    signOut: build.mutation<null, void>({
      queryFn: () =>
        attempt(async () => {
          let removed = false;
          try {
            removed = !(await supabase.auth.signOut({ scope: "local" })).error;
          } catch {
            removed = false;
          }
          if (!removed) await clearSecureKv().catch(() => {});
          // The next Google sign-in shows the account chooser again.
          if (googleSignInEnabled) {
            configureGoogle();
            await GoogleSignin.signOut().catch(() => {});
          }
          return ok;
        }),
    }),
  }),
});

export const {
  useSignInMutation,
  useSignInWithGoogleMutation,
  useSignInWithGitHubMutation,
  useSignUpMutation,
  useVerifySignUpMutation,
  useResendSignUpCodeMutation,
  useRequestPasswordResetMutation,
  useResetPasswordMutation,
  useChangePasswordMutation,
  useSignOutMutation,
} = authApi;
