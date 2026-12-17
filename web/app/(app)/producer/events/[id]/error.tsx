"use client";
import { ErrorState } from "@/components/ui/error-state";
export default function EventError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState title="This part of your event didn't load" body="Nothing you saved is lost. Try again." onRetry={reset} />;
}
