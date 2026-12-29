import * as Sentry from "@sentry/nextjs";
import { sentryServerOptions } from "@features/admin-support";

// Server and edge error reporting (Sentry). Does nothing without NEXT_PUBLIC_SENTRY_DSN.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Sentry's runtime module hooks can't load on Vercel's traced server bundle, so it logged a
    // "Channel-based integrations will not record spans" warning on every request. Those spans
    // never recorded on Vercel anyway; errors are still captured. Turn the hook off.
    const options = sentryServerOptions();
    Sentry.init({
      ...options,
      enableRuntimeChannelInjection: false,
      // "Http" also counts every request the server answers; keep it for errors only.
      integrations: (all) => options.integrations(all).map((i) => (i.name === "Http" ? Sentry.httpIntegration({ sessions: false, disableIncomingRequestSpans: true }) : i)),
    });
  } else if (process.env.NEXT_RUNTIME === "edge") Sentry.init(sentryServerOptions());
}

export const onRequestError = Sentry.captureRequestError;
