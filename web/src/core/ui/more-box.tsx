"use client";
import { useState, type ReactNode } from "react";
import { Icon } from "./icons";

/** A form that stays folded until it's wanted. Closing it clears it, so opening it again after a save gives a fresh form. `keep` is for a folded part of a bigger form: what was typed stays. */
export function MoreBox({ title, count, keep = false, children }: { title: string; count?: number; keep?: boolean; children: ReactNode }) {
  const [round, setRound] = useState(0);
  return (
    <details className="min-w-0 rounded-[14px] border border-line bg-card px-4 py-2" onToggle={(e) => { if (!keep && e.target === e.currentTarget && !e.currentTarget.open) setRound((n) => n + 1); }}>
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 font-semibold"><span className="min-w-0 long-text">{title}{count !== undefined && ` (${count})`}</span><Icon name="chevronDown" className="shrink-0 text-muted [details[open]>summary>&]:rotate-180" /></summary>
      <div key={round} className="pb-3 pt-2">{children}</div>
    </details>
  );
}
