"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@core/ui/icons";
import { useDismiss } from "@core/ui/use-dismiss";

/** A "more" button with its choices under it. Closes on Escape or a tap outside. */
export function MenuBox({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useDismiss(box, open, () => setOpen(false));
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
        className="grid h-12 w-12 place-items-center rounded-full text-ink hover:bg-soft"><Icon name="more" size={22} /></button>
      {open && <div id={id} className="absolute right-0 top-full z-20 grid w-[min(20rem,80vw)] gap-0.5 rounded-[14px] border border-line bg-card p-1.5 shadow-lg">{children}</div>}
    </div>
  );
}
