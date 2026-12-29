"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { analyticsChoice, onAnalyticsChoice, saveAnalyticsChoice } from "@core/privacy/analytics-choice";

const seen = () => analyticsChoice() !== null;

// A short cookie notice on public pages. US-only service with no ad cookies, so it informs rather than asks.
// Hidden on the server and once answered (stored in this browser only). Decline stops usage tracking at once, and a
// member can change the answer later in Settings.
export function CookieNotice() {
  const dismissed = useSyncExternalStore(onAnalyticsChoice, seen, () => true);
  if (dismissed) return null;
  return (
    <section aria-label="Cookies" className="border-t border-line bg-card">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-[14px]">
        <p className="flex-1 min-w-[16rem]">
          We use cookies to keep you signed in and to see which features get used. No advertising cookies. <Link href="/legal/cookies">Cookie Policy</Link>
        </p>
        <div className="flex gap-3">
          <button type="button" onClick={() => saveAnalyticsChoice("off")} className="btn btn-secondary min-h-11">Decline</button>
          <button type="button" onClick={() => saveAnalyticsChoice("on")} className="btn btn-secondary min-h-11">Accept</button>
        </div>
      </div>
    </section>
  );
}
