import { toAppError } from "@/lib/errors";

describe("toAppError", () => {
  it("maps auth error codes, not messages", () => {
    const e = toAppError({ code: "invalid_credentials", message: "whatever" });
    expect(e.code).toBe("invalid_credentials");
    expect(e.message).toBe("That email or password is wrong.");
    expect(e.retryable).toBe(false);
  });

  it("prefers the database hint over the code", () => {
    const e = toAppError({ code: "P0001", hint: "weak_password", message: "x" });
    expect(e.code).toBe("weak_password");
  });

  it("keeps an unmapped stable code so callers can branch on it", () => {
    expect(toAppError({ hint: "EVENT_FULL" }).code).toBe("EVENT_FULL");
  });

  it("maps permission errors by SQLSTATE", () => {
    expect(toAppError({ code: "42501", message: "denied" }).code).toBe("FORBIDDEN");
  });

  it("treats network failures as retryable", () => {
    const retry = toAppError({ name: "AuthRetryableFetchError", status: 0, message: "x" });
    expect(retry).toMatchObject({ code: "NETWORK", retryable: true });
    expect(toAppError(new TypeError("Network request failed")).code).toBe("NETWORK");
  });

  it("maps a bare 429 to the rate-limit message", () => {
    expect(toAppError({ status: 429, message: "x" }).code).toBe("over_request_rate_limit");
  });

  it("falls back to UNKNOWN without leaking the raw message", () => {
    const e = toAppError(new Error("secret internals"));
    expect(e.code).toBe("UNKNOWN");
    expect(e.message).not.toContain("secret");
  });
});

it("ignores free-text PostgREST hints", () => {
  const e = toAppError({ code: "PGRST201", hint: "Try changing 'colleges' to one of the following" });
  expect(e.code).toBe("PGRST201");
});
