"use client";
import { ErrorState } from "@core/ui/error-state";

/** What a barn screen shows when it breaks: nothing saved is lost, and a try again button. */
export default function BarnScreenError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState title="This barn screen didn't load" body="Nothing you saved is lost. It may be a weak signal. Try again." onRetry={reset} />;
}
