"use client";
import { ErrorState } from "@core/ui/error-state";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="p-4">
      <ErrorState title="This page didn’t load."
        body={<>Something on our side or your connection stopped this page. Try again; if it keeps happening, email support@horsegpt.com{error.digest ? <> and mention code <span className="font-semibold">{error.digest}</span></> : null}.</>}
        onRetry={reset} />
    </div>
  );
}
