/** Where GitHub (through Supabase) sends the browser back to the app. */
export const OAUTH_REDIRECT = "studentsync://auth/callback";

export type OAuthRedirect =
  | { kind: "code"; code: string }
  | { kind: "cancelled" }
  | { kind: "error"; code: string };

function readParams(part: string | undefined, into: Record<string, string>) {
  if (!part) return;
  for (const pair of part.split("&")) {
    if (!pair) continue;
    const [k, v = ""] = pair.split("=");
    try {
      into[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " "));
    } catch {
      // A malformed pair is ignored rather than failing the whole sign-in.
    }
  }
}

/**
 * Reads the URL the browser returned to. With PKCE, success carries a
 * one-time `?code=`; failures carry `error` (and Supabase's `error_code`)
 * in the query or, for some providers, the fragment.
 */
export function parseOAuthRedirect(url: string): OAuthRedirect {
  const params: Record<string, string> = {};
  const [beforeHash, hash] = url.split("#", 2);
  readParams(beforeHash.split("?", 2)[1], params);
  readParams(hash, params);

  if (params.code && !params.error) return { kind: "code", code: params.code };
  // The person pressed "Cancel" on GitHub's consent page.
  if (params.error === "access_denied") return { kind: "cancelled" };
  return { kind: "error", code: params.error_code || params.error || "UNKNOWN" };
}
