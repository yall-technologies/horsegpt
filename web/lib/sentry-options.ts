import { scrubUrl } from "./analytics-core.ts";

// Shared Sentry settings. Off when NEXT_PUBLIC_SENTRY_DSN isn't set (local and tests).
// No personal data: no IPs, cookies, request bodies or headers; invite/auth codes scrubbed from URLs.
type Ev = { request?: { url?: string; cookies?: unknown; headers?: unknown; data?: unknown; query_string?: unknown }; user?: unknown; breadcrumbs?: { data?: { url?: string; to?: string; from?: string } }[] };

export function scrubSentryEvent<T extends Ev>(event: T): T {
  if (event.request) {
    if (event.request.url) event.request.url = scrubUrl(event.request.url);
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
  }
  delete event.user;
  for (const b of event.breadcrumbs ?? []) {
    if (!b.data) continue;
    for (const k of ["url", "to", "from"] as const) if (typeof b.data[k] === "string") b.data[k] = scrubUrl(b.data[k]!);
  }
  return event;
}

export function sentryOptions() {
  return {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    beforeSend: (event: any) => scrubSentryEvent(event),
  };
}
