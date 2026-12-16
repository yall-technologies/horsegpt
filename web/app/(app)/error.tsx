"use client";
import { ErrorState } from "@/components/ui/error-state";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="p-4">
      <ErrorState title="This page didn’t load."
        body="It may be a weak signal or a problem on our side. Try again; if it keeps happening, email support@horsegpt.com."
        onRetry={reset} />
    </div>
  );
}
