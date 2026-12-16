"use client";
import { ErrorState } from "@/components/ui/error-state";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="p-4">
      <ErrorState title="This page didn’t load."
        body="Something on our side or your connection stopped this page. Try again; if it keeps happening, email support@horsegpt.com."
        onRetry={reset} />
    </div>
  );
}
