"use client";
import Link from "next/link";
import { ErrorState } from "@core/ui/error-state";

// State 7 for every My Horses screen: says what failed in plain words, offers Retry, and a way to tell us. What was
// typed on Edit horse stays on the phone (the offline outbox), so nothing is lost.
export function HorsesError({ what, reset }: { what: string; reset: () => void }) {
  return (
    <div className="grid gap-3 p-4">
      <ErrorState title={`We couldn't load ${what}.`} body="Your connection or our side stopped it. Anything you typed is kept on this phone." onRetry={reset} />
      <p className="text-[15px]">Keeps happening? <Link href="/support">Tell us in Help and support</Link>.</p>
    </div>
  );
}
