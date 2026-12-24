"use client";
import Link from "next/link";
import { useDismissed } from "@core/ui/dismissed";

// A short cookie notice on public pages. US-only service with no ad cookies, so it informs rather than asks.
export function CookieNotice() {
  const { hidden, close } = useDismissed("cookie-notice");
  if (hidden) return null;
  return (
    <section aria-label="Cookies" data-dismiss="cookie-notice" className="border-t border-line bg-card">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-[14px]">
        <p className="flex-1 min-w-[16rem]">
          We use cookies to keep you signed in and to see which features get used. No advertising cookies. <Link href="/legal/cookies">Cookie Policy</Link>
        </p>
        <div className="flex gap-3">
          <button type="button" onClick={() => close("0")} className="btn btn-secondary min-h-11">Decline</button>
          <button type="button" onClick={() => close("1")} className="btn btn-secondary min-h-11">Accept</button>
        </div>
      </div>
    </section>
  );
}
