"use client";
import { ErrorState } from "@core/ui/error-state";

export default function MedicineError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState title="Medicine didn't load" body="Doses you saved on this phone are still on it. Try again when you have signal." onRetry={reset} />;
}
