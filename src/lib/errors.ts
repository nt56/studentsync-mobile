import type { AuthError } from "@supabase/supabase-js";

/** What the app decides on. Never branch on `message`. */
export interface AppError {
  code: string;
  message: string;
  fieldErrors: Record<string, string> | null;
  retryable: boolean;
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email or password is wrong.",
  email_not_confirmed: "Confirm your email first. We sent you a code.",
  weak_password:
    "Choose a stronger password: 8 or more characters with upper case, lower case and a number.",
  same_password: "Choose a password different from your current one.",
  otp_expired: "That code is wrong or has expired. Ask for a new one.",
  over_email_send_rate_limit:
    "Too many emails sent. Wait a few minutes and try again.",
  over_request_rate_limit: "Too many attempts. Try again in a few minutes.",
  over_sms_send_rate_limit: "Too many attempts. Try again in a few minutes.",
  user_banned: "This account is no longer available.",
  reauthentication_needed: "Enter your current password to continue.",
  current_password_mismatch: "Your current password is wrong.",
  // What Supabase Auth actually returns for a wrong current_password.
  current_password_invalid: "Your current password is wrong.",
  session_expired: "Your session expired. Sign in again.",
  session_not_found: "Your session expired. Sign in again.",
  refresh_token_already_used: "Your session expired. Sign in again.",
  // Stable codes raised by our SQL functions (private.raise_error).
  NOT_AUTHENTICATED: "Your session expired. Sign in again.",
  NOT_ALLOWED: "This account can no longer be changed.",
  VALIDATION: "Some details aren't valid. Check them and try again.",
  GOOGLE_UNAVAILABLE: "Google sign-in isn't available on this phone. Try another way.",
  // Supabase Auth codes for an OAuth sign-in it couldn't finish.
  bad_oauth_callback: "Sign-in didn't finish. Try again.",
  bad_oauth_state: "Sign-in didn't finish. Try again.",
  flow_state_expired: "Sign-in took too long. Try again.",
  flow_state_not_found: "Sign-in didn't finish. Try again.",
  NETWORK: "No internet connection.",
  UNKNOWN: "Something went wrong. Try again.",
};

// Codes that mean "try again later", so the UI can offer a retry.
const RETRYABLE = new Set(["NETWORK", "UNKNOWN"]);

// supabase-js reports a dead network as AuthRetryableFetchError (status 0) or
// a TypeError("Network request failed") from fetch.
function isNetworkError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; status?: number; message?: string };
  if (e.name === "AuthRetryableFetchError" && (e.status === 0 || e.status === undefined))
    return true;
  if (e.name === "TypeError" && /network request failed|failed to fetch/i.test(e.message ?? ""))
    return true;
  return /network request failed/i.test(e.message ?? "") && !("code" in e && e.code);
}

export function toAppError(err: unknown): AppError {
  if (isNetworkError(err)) return make("NETWORK");
  const e = (err ?? {}) as Partial<AuthError> & {
    hint?: string;
    code?: string;
    status?: number;
    message?: string;
  };

  // Database errors carry a stable code in `hint` (Phase 0 rule). Auth errors
  // carry it in `code`. SQLSTATE codes (5 chars, such as 42501) are the fallback.
  // PostgREST puts free text in `hint` for its own errors, so only a bare
  // identifier counts as one of our stable codes.
  const code = e.hint && /^[A-Za-z0-9_]+$/.test(e.hint) ? e.hint : e.code;
  if (code) {
    // VALIDATION messages are written for people in our own SQL, and they say
    // which rule failed, so they are shown as they are. Code still decides.
    if (code === "VALIDATION" && e.hint === code && e.message)
      return { ...make(code), message: e.message };
    if (MESSAGES[code]) return make(code);
    if (/^[0-9A-Z]{5}$/.test(code)) return make(code === "42501" ? "FORBIDDEN" : "UNKNOWN", code);
    // A new, unmapped code: keep it so callers can still branch on it.
    return make(code);
  }
  if (e.status === 429) return make("over_request_rate_limit");
  return make("UNKNOWN");
}

function make(code: string, _raw?: string): AppError {
  return {
    code,
    message:
      code === "FORBIDDEN"
        ? "You don't have permission to do that."
        : (MESSAGES[code] ?? MESSAGES.UNKNOWN),
    fieldErrors: null,
    retryable: RETRYABLE.has(code),
  };
}

/** Wraps a thrown or returned error for an RTK Query `queryFn`. */
export function toApiResult(err: unknown) {
  return { error: toAppError(err) };
}

type ApiResult<T> = { data: T } | { error: AppError };

/**
 * Runs a `queryFn` body and turns anything it throws into an AppError.
 * supabase-js returns most errors, but rethrows some (for example a storage
 * failure while saving the session); without this RTK Query would hand the
 * screen a raw SerializedError with no `code`.
 */
export async function attempt<T>(fn: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
  try {
    return await fn();
  } catch (err) {
    return toApiResult(err);
  }
}
