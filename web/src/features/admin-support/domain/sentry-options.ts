import type { BrowserOptions, ErrorEvent, Event } from "@sentry/nextjs";
import { scrubText } from "./analytics-core.ts";

type Integration = Extract<BrowserOptions["integrations"], unknown[]>[number];

// Shared Sentry settings. Off when NEXT_PUBLIC_SENTRY_DSN isn't set (local and tests).
// Only error reports go out, plus the feedback a member sends: no page speed, no visit counts.
// No personal data: no IPs, cookies, request bodies or headers; codes are cleaned out of every address.

function clean(value: unknown): unknown {
  if (typeof value === "string") return scrubText(value);
  if (Array.isArray(value)) return value.map(clean);
  if (value && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]));
  return value;
}

/** Sentry's own working notes: never sent, and not plain data. */
const NOT_SENT = "sdkProcessingMetadata";

export function scrubSentryEvent<T extends Event>(event: T): T {
  if (event.request) event.request = { url: event.request.url, method: event.request.method };
  delete event.user;
  // Every piece of text, whatever its name, so a field Sentry adds later is covered too.
  const cleaned = Object.entries(event).map(([k, v]) => [k, k === NOT_SENT ? v : clean(v)]);
  return Object.assign(event, Object.fromEntries(cleaned));
}

/** Sentry only runs beforeSend on errors. This does the same for the feedback a member sends, without the trail of taps. */
const cleanFeedback: Integration = {
  name: "CleanFeedback",
  processEvent(event) {
    if (event.type !== "feedback") return event;
    delete event.breadcrumbs;
    return scrubSentryEvent(event);
  },
};

/** Parts Sentry adds by itself that report visits and page speed when nothing is wrong. */
const NOT_ERRORS = new Set(["BrowserTracing", "BrowserSession", "ProcessSession"]);

/** What Sentry may gather by itself. Anything left out here is gathered, so types fail until every kind is named. */
const NOTHING_PERSONAL = {
  userInfo: false, // the IP address
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  databaseQueryData: false,
  stackFrameVariables: false,
  queues: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
} satisfies Omit<Required<NonNullable<BrowserOptions["dataCollection"]>>, "frameContextLines">;

export function sentryOptions() {
  return {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    dataCollection: NOTHING_PERSONAL,
    sendClientReports: false,
    // No tracesSampleRate here: any number, even 0, switches Sentry's page speed recording on.
    integrations: (all: Integration[]) => [...all.filter((i) => !NOT_ERRORS.has(i.name)), cleanFeedback],
    beforeSend: (event: ErrorEvent) => scrubSentryEvent(event),
  };
}

/**
 * The same on the server. There, Sentry would take a speed rate from the SENTRY_TRACES_SAMPLE_RATE setting, or do what the
 * caller's request asks for; a fixed "never" wins over both.
 */
export const sentryServerOptions = () => ({ ...sentryOptions(), tracesSampler: () => 0 });
