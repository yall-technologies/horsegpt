"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@core/ui/icons";
import { AppBrowser } from "@features/app-store";

const CLOSE_ICON_SIZE = 22;
const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled])";

/** The pull-up Apps sheet: the same list as the Apps page, over whatever screen is open. */
export function AppsDockSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("[data-dock-close]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !panel) return;
      const stops = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const edge = e.shiftKey ? stops[0] : stops.at(-1);
      if (document.activeElement !== edge) return;
      e.preventDefault();
      (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden="true" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Apps"
        className="relative flex max-h-[86dvh] w-full flex-col rounded-t-[24px] border-t border-line bg-main shadow-[var(--shadow-pop)] md:mx-auto md:mb-6 md:max-w-[680px] md:rounded-[24px] md:border">
        <div className="flex items-center justify-between gap-3 border-b border-line py-2 pl-5 pr-3">
          <h2 className="text-[20px] font-bold">Apps</h2>
          <div className="flex items-center gap-1">
            <Link href="/apps" onClick={onClose} className="tap-link">All apps</Link>
            <button type="button" data-dock-close onClick={onClose} aria-label="Close apps" className="grid h-12 w-12 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink">
              <Icon name="close" size={CLOSE_ICON_SIZE} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          <AppBrowser onOpen={onClose} />
        </div>
      </div>
    </div>
  );
}
