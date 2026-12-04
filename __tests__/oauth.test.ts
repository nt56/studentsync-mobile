import { parseOAuthRedirect } from "@/lib/oauth";

describe("parseOAuthRedirect", () => {
  it("reads the PKCE code", () => {
    expect(parseOAuthRedirect("studentsync://auth/callback?code=abc-123")).toEqual({
      kind: "code",
      code: "abc-123",
    });
  });

  it("treats access_denied as a quiet cancel", () => {
    expect(
      parseOAuthRedirect(
        "studentsync://auth/callback?error=access_denied&error_description=The+user+denied",
      ),
    ).toEqual({ kind: "cancelled" });
  });

  it("prefers Supabase's error_code, from the query or the fragment", () => {
    expect(
      parseOAuthRedirect("studentsync://auth/callback?error=server_error&error_code=bad_oauth_state"),
    ).toEqual({ kind: "error", code: "bad_oauth_state" });
    expect(
      parseOAuthRedirect("studentsync://auth/callback#error=server_error&error_code=flow_state_expired"),
    ).toEqual({ kind: "error", code: "flow_state_expired" });
  });

  it("never trusts a code that arrives with an error", () => {
    expect(parseOAuthRedirect("studentsync://auth/callback?code=x&error=server_error").kind).toBe(
      "error",
    );
  });

  it("reports a URL with neither as an unknown error", () => {
    expect(parseOAuthRedirect("studentsync://auth/callback")).toEqual({
      kind: "error",
      code: "UNKNOWN",
    });
  });

  it("survives malformed encoding", () => {
    expect(parseOAuthRedirect("studentsync://auth/callback?code=ok&bad=%E0%A4%A")).toEqual({
      kind: "code",
      code: "ok",
    });
  });
});
