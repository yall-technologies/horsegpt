"use client";
import { ErrorState } from "@core/ui/error-state";
import { useNoteError } from "@core/observability/use-note-error";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useNoteError(error);
  return (
    <div className="p-4">
      <ErrorState title="This page didn’t load."
        body="Something on our side or your connection stopped this page. Try again; if it keeps happening, email support@horsegpt.com."
        onRetry={reset} />
    </div>
  );
}
