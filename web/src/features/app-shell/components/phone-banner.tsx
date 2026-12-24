"use client";
import Link from "next/link";
import { useDismissed } from "@core/ui/dismissed";

// Members who joined with an email only (Admin switch phone_signin): a small, dismissible nudge to add a cell number.
export function PhoneBanner() {
  const { hidden, close } = useDismissed("phone-banner");
  if (hidden) return null;
  return (
    <div role="region" aria-label="Add your cell number" data-dismiss="phone-banner" className="flex shrink-0 items-center gap-2 border-b border-line bg-side px-4 py-1 text-[15px]">
      <p className="min-w-0 flex-1">Add your cell number so you can sign in with a text code. <Link href="/account#cell" className="inline-flex min-h-12 items-center font-semibold text-teal underline underline-offset-[3px]">Add it</Link></p>
      <button type="button" onClick={() => close()} className="min-h-12 shrink-0 px-2 font-semibold text-muted">Not now</button>
    </div>
  );
}
