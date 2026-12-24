import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@features/admin-support";
import { REQUEST_ID_HEADER } from "@core/observability/request-id";

// Server and edge error reporting (Sentry). Does nothing without NEXT_PUBLIC_SENTRY_DSN.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NODE_ENV === "production") (await import("@core/observability/trace-console")).traceConsole();
    // Sentry's runtime module hooks can't load on Vercel's traced server bundle, so it logged a
    // "Channel-based integrations will not record spans" warning on every request. Those spans
    // never recorded on Vercel anyway; errors are still captured. Turn the hook off.
    Sentry.init({ ...sentryOptions(), enableRuntimeChannelInjection: false });
  } else if (process.env.NEXT_RUNTIME === "edge") Sentry.init(sentryOptions());
}

// The same number goes on the error report. "ref" is the code the error page shows the member.
export const onRequestError: typeof Sentry.captureRequestError = (error, request, context) =>
  Sentry.withScope((scope) => {
    const id = request.headers[REQUEST_ID_HEADER];
    const requestId = typeof id === "string" ? id : null;
    if (requestId) scope.setTag("request_id", requestId);
    console.error("request failed", { request_id: requestId, ref: (error as { digest?: string } | null)?.digest ?? null, route: context.routePath });
    return Sentry.captureRequestError(error, request, context);
  });
