"use client";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { Icon } from "@core/ui/icons";
import { QUICK_ACTIONS } from "@core/ui/quick-actions";
import { useDismiss } from "@core/ui/use-dismiss";

// The + button in the laptop top bar. On phones the same actions sit at the top of the Apps sheet.
export function QuickMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  return (
    <div ref={box} className="relative hidden md:block">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Quick actions" aria-expanded={open} aria-haspopup="menu"
        className="grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-soft">
        <Icon name="plus" size={22} />
      </button>
      {open && (
        <div role="menu" aria-label="Quick actions"
          className="absolute right-0 top-full z-30 mt-2 w-52 rounded-[16px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {QUICK_ACTIONS.map((a) => (
            <Link key={a.href} role="menuitem" href={a.href} onClick={close}
              className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] text-ink no-underline hover:bg-soft hover:text-ink">
              <Icon name={a.icon} size={20} className="text-muted" />{a.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
