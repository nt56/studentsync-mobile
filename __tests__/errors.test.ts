import { attempt, toAppError } from "@/lib/errors";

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

describe("database and auth codes added in plan 02", () => {
  it("shows our own VALIDATION message, written for people in SQL", () => {
    const e = toAppError({ code: "PT400", hint: "VALIDATION", message: "You must be at least 16 years old." });
    expect(e).toMatchObject({ code: "VALIDATION", message: "You must be at least 16 years old." });
  });

  it("maps the code Supabase really returns for a wrong current password", () => {
    expect(toAppError({ code: "current_password_invalid" }).message).toBe(
      "Your current password is wrong.",
    );
  });

  it("maps NOT_ALLOWED and NOT_AUTHENTICATED from hint", () => {
    expect(toAppError({ code: "PT403", hint: "NOT_ALLOWED", message: "x" }).code).toBe("NOT_ALLOWED");
    expect(toAppError({ code: "PT401", hint: "NOT_AUTHENTICATED", message: "x" }).code).toBe(
      "NOT_AUTHENTICATED",
    );
  });
});

describe("attempt", () => {
  it("passes results through", async () => {
    await expect(attempt(async () => ({ data: 1 }))).resolves.toEqual({ data: 1 });
  });

  it("turns a thrown error into an AppError instead of a raw message", async () => {
    const result = await attempt(async () => {
      throw new Error("SQLCipher is not available");
    });
    expect(result).toEqual({ error: expect.objectContaining({ code: "UNKNOWN" }) });
    expect(JSON.stringify(result)).not.toContain("SQLCipher");
  });
});
