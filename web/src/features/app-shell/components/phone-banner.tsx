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
    <div role="region" aria-label="Add your cell number" className="flex shrink-0 print:hidden items-center gap-2 border-b border-line bg-side px-4 py-1 text-[15px]">
      <p className="min-w-0 flex-1">Add your cell number so you can sign in with a text code. <Link href="/account#cell" className="inline-flex min-h-12 items-center font-semibold text-teal underline underline-offset-[3px]">Add it</Link></p>
      <button type="button" onClick={close} className="min-h-12 shrink-0 px-2 font-semibold text-muted">Not now</button>
    </div>
  );
}
