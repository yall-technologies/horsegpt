"use client";
import { useEffect, useRef, type ReactNode } from "react";

// The phone's slide-out menu frame: dims the page, holds focus, closes on Escape or a tap outside.
export function Drawer({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); back?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 md:hidden">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label}
        className="hg-slide-in absolute inset-y-0 left-0 w-[84%] max-w-[320px] rounded-r-[28px] bg-card shadow-[var(--shadow-pop)]">
        {children}
      </div>
    </div>
  );
}
