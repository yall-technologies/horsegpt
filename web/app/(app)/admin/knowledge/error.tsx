"use client";
import { ErrorState } from "@core/ui";

export default function KnowledgeError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState title="Knowledge sources didn't load" body="Nothing was changed. Try again." onRetry={reset} />;
}
