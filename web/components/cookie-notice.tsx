"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";

const KEY = "hg-cookie-notice-ok";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
const seen = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return true; } };

// A short cookie notice on public pages. US-only service with no ad cookies, so it informs rather than asks.
// Hidden on the server and once dismissed (stored in this browser only).
export function CookieNotice() {
  const dismissed = useSyncExternalStore(subscribe, seen, () => true);
  if (dismissed) return null;
  const close = () => {
    try { localStorage.setItem(KEY, "1"); } catch { /* private mode: just hide for now */ }
    listeners.forEach((fn) => fn());
  };
  return (
    <section aria-label="Cookies" className="border-t border-line bg-card">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-[14px]">
        <p className="flex-1 min-w-[16rem]">
          We use cookies to keep you signed in and to see which features get used. No advertising cookies. <Link href="/legal/cookies">Cookie Policy</Link>
        </p>
        <button type="button" onClick={close} className="btn btn-secondary min-h-11">OK</button>
      </div>
    </section>
  );
}
