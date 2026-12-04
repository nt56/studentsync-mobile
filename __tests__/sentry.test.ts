jest.mock("@sentry/react-native", () => ({ init: jest.fn() }));
import { scrubBreadcrumb, scrubEvent, scrubString } from "@/lib/sentry";

it("removes request bodies, headers and emails from events", () => {
  const event = scrubEvent({
    type: undefined,
    request: {
      url: "https://x.test/verify?code=123456&a=1",
      data: { password: "p" },
      headers: { Authorization: "Bearer t" },
    },
    user: { id: "u1", email: "a@b.com" },
    exception: { values: [{ value: "failed for a@b.com" }] },
  } as never) as any;
  expect(event.request.data).toBeUndefined();
  expect(event.request.headers).toBeUndefined();
  expect(event.request.url).toContain("code=[redacted]");
  expect(event.user).toEqual({ id: "u1" });
  expect(event.exception.values[0].value).toBe("failed for [email]");
});

it("drops console breadcrumbs and scrubs urls", () => {
  expect(scrubBreadcrumb({ category: "console", message: "x" })).toBeNull();
  const c = scrubBreadcrumb({
    category: "fetch",
    data: { url: "https://x.test/?token=abc", body: "secret" },
  })!;
  expect(c.data!.url).toBe("https://x.test/?token=[redacted]");
  expect(c.data!.body).toBeUndefined();
});

it("scrubs URL-encoded emails and drops extra data", () => {
  expect(scrubString("https://x.test/auth/v1/otp?email=ada%40college.edu&x=1")).toBe(
    "https://x.test/auth/v1/otp?email=[email]&x=1",
  );
  const event = scrubEvent({ type: undefined, extra: { email: "a@b.com" } } as never) as any;
  expect(event.extra).toBeUndefined();
});
