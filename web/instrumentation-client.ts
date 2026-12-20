import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@features/admin-support";

// Browser error reporting (Sentry). No session replay. Does nothing without NEXT_PUBLIC_SENTRY_DSN.
Sentry.init(sentryOptions());
