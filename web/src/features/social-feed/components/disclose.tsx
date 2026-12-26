"use client";
import { useState, type ReactNode } from "react";

/** A word that opens something under it. What's inside isn't on the page until it is opened. */
export function Disclose({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={open ? "basis-full" : undefined}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={className}>{label}</button>
      {open && children}
    </div>
  );
}
