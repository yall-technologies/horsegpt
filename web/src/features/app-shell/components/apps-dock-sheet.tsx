"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@core/ui/icons";
import { QUICK_ACTIONS } from "@core/ui/quick-actions";
import { AppLibrary } from "./app-library";

// The Apps sheet that rises from the bottom bar: the things you start most, then every app as an icon.
export function AppsDockSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); back?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:justify-center">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} aria-hidden="true" />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Apps"
        className="hg-rise relative flex max-h-[88dvh] w-full flex-col rounded-t-[28px] bg-card shadow-[var(--shadow-pop)] outline-none md:mx-auto md:max-w-[760px] md:rounded-[28px]">
        <span aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-line-strong md:hidden" />
        <div className="flex items-center justify-between px-5 pb-2 pt-1 md:pt-4">
          <h2 className="text-[22px]">Apps</h2>
          <button type="button" onClick={onClose} aria-label="Close apps" className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink">
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8">
          <ul aria-label="Start something" className="mb-5 grid grid-cols-4 gap-2">
            {QUICK_ACTIONS.map((a) => (
              <li key={a.href}>
                <Link href={a.href} onClick={onClose} className="grid min-h-[68px] content-center justify-items-center gap-1 rounded-[16px] bg-soft px-1 text-center text-[12px] font-semibold text-ink no-underline hover:bg-line hover:text-ink">
                  <Icon name={a.icon} size={22} />{a.label}
                </Link>
              </li>
            ))}
          </ul>
          <AppLibrary onOpen={onClose} />
        </div>
      </div>
    </div>
  );
}
