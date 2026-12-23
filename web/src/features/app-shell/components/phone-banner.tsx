"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";

const KEY = "hg-phone-banner-off";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

// Members who joined with an email only (Admin switch phone_signin): a small, dismissible nudge to add a cell number.
export function PhoneBanner() {
  const hidden = useSyncExternalStore(subscribe, read, () => true);
  if (hidden) return null;
  const close = () => { try { localStorage.setItem(KEY, "1"); } catch { /* private mode */ } listeners.forEach((l) => l()); };
  return (
    <div role="region" aria-label="Add your cell number" className="mx-3 mt-2 flex shrink-0 items-center gap-1 rounded-full bg-soft pl-4 pr-1 text-[14px] md:mx-6">
      <p className="min-w-0 flex-1">Sign in by text next time. <Link href="/account#cell" className="inline-flex min-h-11 items-center font-semibold text-teal-ink">Add your cell</Link></p>
      <button type="button" onClick={close} className="min-h-11 shrink-0 rounded-full px-3 font-semibold text-muted">Not now</button>
    </div>
  );
}
