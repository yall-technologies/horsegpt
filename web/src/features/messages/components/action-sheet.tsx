"use client";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { useDismiss } from "@core/ui/use-dismiss";

// The fold-out behind a message's "more" button. Closes on Escape, a tap outside, or once one of its own links or
// buttons is used, so it never stays open over the send box (on phones the send box steps aside while it is open).
// Works as a plain fold-out before scripts load.
export function ActionSheet({ summary, label, children, className }: { summary: ReactNode; label: string; children: ReactNode; className: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => { if (ref.current) ref.current.open = false; }, []);
  useDismiss(ref, open, close);
  return (
    <details ref={ref} data-action-sheet className="group relative" onToggle={(e) => setOpen(e.currentTarget.open)}
      onClick={(e) => {
        const t = e.target as HTMLElement;
        const hit = t.closest("a, button[type=submit]");
        if (hit && t.closest("details") === ref.current) setTimeout(close, 0);
      }}>
      <summary aria-label={label} className={className}>{summary}</summary>
      {children}
    </details>
  );
}
