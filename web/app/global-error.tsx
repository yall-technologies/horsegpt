"use client";
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { useNoteError } from "@core/observability/use-note-error";

// Last-resort error screen for the whole app; reports the error to Sentry.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useNoteError(error);
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "Inter, Arial, sans-serif", background: "#F8F4EA", color: "#14201F", padding: 32 }}>
        <h1 style={{ fontSize: 22 }}>Something went wrong</h1>
        <p>HorseGPT hit a problem loading this page. It&rsquo;s been reported.</p>
        <button onClick={() => reset()} style={{ marginTop: 16, padding: "12px 20px", borderRadius: 10, background: "#095751", color: "#fff", border: 0, fontWeight: 600 }}>
          Try again
        </button>
      </body>
    </html>
  );
}
