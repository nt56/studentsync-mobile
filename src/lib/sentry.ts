import * as Sentry from "@sentry/react-native";

const SENSITIVE_URL = /([?&](token|code|access_token|refresh_token)=)[^&#]*/gi;
const EMAIL = /[^\s@"']+@[^\s@"']+\.[^\s@"']+/g;
// The same address inside a URL: a%40b.com
const ENCODED_EMAIL = /[^\s%"'&=?/]+%40[^\s%"'&]+\.[^\s%"'&]+/gi;

export function scrubString(value: string): string {
  return value
    .replace(EMAIL, "[email]")
    .replace(ENCODED_EMAIL, "[email]")
    .replace(SENSITIVE_URL, "$1[redacted]");
}

/** Removes emails, auth headers, request bodies and code/token URL parameters. */
export function scrubEvent<T extends Sentry.ErrorEvent>(event: T): T {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;
    if (event.request.url) event.request.url = scrubString(event.request.url);
    delete event.request.query_string;
  }
  if (event.user) event.user = { id: event.user.id };
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrubString(ex.value);
  }
  if (event.message) event.message = scrubString(event.message);
  // Free-form data attached by libraries can carry anything; drop it.
  delete event.extra;
  return event;
}

export function scrubBreadcrumb(
  crumb: Sentry.Breadcrumb,
): Sentry.Breadcrumb | null {
  if (crumb.category === "console") return null;
  if (crumb.data) {
    const data = { ...crumb.data };
    delete data.request_body;
    delete data.body;
    delete data.headers;
    if (typeof data.url === "string") data.url = scrubString(data.url);
    crumb.data = data;
  }
  if (crumb.message) crumb.message = scrubString(crumb.message);
  return crumb;
}

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

/** Does nothing unless a DSN is set. */
export function initSentry() {
  if (!dsn) return;
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: scrubBreadcrumb,
  });
}
