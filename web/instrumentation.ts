import * as Sentry from "@sentry/nextjs";
import type { Instrumentation } from "next";
import { noteError } from "@core/observability/note-error";
import { sentryOptions } from "@features/admin-support";

// Server and edge error reporting (Sentry). Does nothing without NEXT_PUBLIC_SENTRY_DSN.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Sentry's runtime module hooks can't load on Vercel's traced server bundle, so it logged a
    // "Channel-based integrations will not record spans" warning on every request. Those spans
    // never recorded on Vercel anyway; errors are still captured. Turn the hook off.
    Sentry.init({ ...sentryOptions(), enableRuntimeChannelInjection: false });
  } else if (process.env.NEXT_RUNTIME === "edge") Sentry.init(sentryOptions());
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  Sentry.captureRequestError(error, request, context);
  await noteError(error, request.path);
};
