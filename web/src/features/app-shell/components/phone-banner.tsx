"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useT } from "@core/i18n/client";
import { PHONE_BANNER_KEY as KEY } from "../config/phone-banner";

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

// Members who joined with an email only (Admin switch phone_signin): a small, dismissible nudge to add a cell number.
// The server sends it with the page, in the member's language, so its room is there from the first paint and nothing moves under a tap.
export function PhoneBanner() {
  const t = useT();
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  if (hidden) return null;
  const close = () => { try { localStorage.setItem(KEY, "1"); } catch { /* private mode */ } listeners.forEach((l) => l()); };
  return (
    <div role="region" aria-label={t("phoneBanner.label")} className="flex shrink-0 items-center gap-2 border-b border-line bg-side px-4 py-1 text-[15px] [html[data-phone-banner=off]_&]:hidden">
      <p className="min-w-0 flex-1">{t("phoneBanner.text")} <Link href="/account#cell" className="inline-flex min-h-12 items-center font-semibold text-teal underline underline-offset-[3px]">{t("phoneBanner.add")}</Link></p>
      <button type="button" onClick={close} className="min-h-12 shrink-0 px-2 font-semibold text-muted">{t("phoneBanner.later")}</button>
    </div>
  );
}
