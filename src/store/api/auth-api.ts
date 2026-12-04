import { toApiResult } from "@/lib/errors";
import { supabase } from "@/lib/supabase";
import type { SignUpForm } from "@/lib/validators";
import { recoveryFinished, recoveryStarted } from "../slices/auth-slice";
import { baseApi } from "./base-api";

type Ok = { data: null };
const ok: Ok = { data: null };

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signIn: build.mutation<null, { email: string; password: string }>({
      async queryFn({ email, password }) {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        return error ? toApiResult(error) : ok;
      },
      invalidatesTags: ["Me"],
    }),

    /** Sign-up metadata is read by the Phase 0 trigger that creates the profile. */
    signUp: build.mutation<null, SignUpForm>({
      async queryFn(form) {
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
      },
    }),

    verifySignUp: build.mutation<null, { email: string; code: string }>({
      async queryFn({ email, code }) {
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: code,
          type: "email",
        });
        return error ? toApiResult(error) : ok;
      },
      invalidatesTags: ["Me"],
    }),

    resendSignUpCode: build.mutation<null, { email: string }>({
      async queryFn({ email }) {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email: email.trim(),
        });
        return error ? toApiResult(error) : ok;
      },
    }),

    requestPasswordReset: build.mutation<null, { email: string }>({
      async queryFn({ email }) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
        return error ? toApiResult(error) : ok;
      },
    }),

    /** Verify the code (a recovery session), set the password, end other devices. */
    resetPassword: build.mutation<
      null,
      { email: string; code: string; newPassword: string }
    >({
      async queryFn({ email, code, newPassword }, api) {
        // Verifying the code signs the person in. Hold the router on the reset
        // screen (`recovering`) until the new password is set.
        api.dispatch(recoveryStarted());
        try {
          const verified = await supabase.auth.verifyOtp({
            email: email.trim(),
            token: code,
            type: "recovery",
          });
          if (verified.error) return toApiResult(verified.error);
          const updated = await supabase.auth.updateUser({
            password: newPassword,
          });
          if (updated.error) {
            // The code is spent; don't leave a half-finished session behind.
            await supabase.auth.signOut({ scope: "local" });
            return toApiResult(updated.error);
          }
          await supabase.auth.signOut({ scope: "others" });
          return ok;
        } finally {
          api.dispatch(recoveryFinished());
        }
      },
      invalidatesTags: ["Me"],
    }),

    changePassword: build.mutation<
      null,
      { currentPassword: string; newPassword: string }
    >({
      async queryFn({ currentPassword, newPassword }) {
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
          current_password: currentPassword,
        });
        if (error) return toApiResult(error);
        await supabase.auth.signOut({ scope: "others" });
        return ok;
      },
    }),

    /** Local scope: ends this phone only, and works offline. */
    signOut: build.mutation<null, void>({
      async queryFn() {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        return error ? toApiResult(error) : ok;
      },
    }),
  }),
});

export const {
  useSignInMutation,
  useSignUpMutation,
  useVerifySignUpMutation,
  useResendSignUpCodeMutation,
  useRequestPasswordResetMutation,
  useResetPasswordMutation,
  useChangePasswordMutation,
  useSignOutMutation,
} = authApi;
