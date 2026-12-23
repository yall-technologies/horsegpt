import type { ReactNode } from "react";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";

// The search box at the top of a list: one field, one button.
export function SearchRow({ id, label, placeholder, defaultValue }: { id: string; label: string; placeholder: string; defaultValue?: string }) {
  return (
    <div className="flex gap-2">
      <label htmlFor={id} className="sr-only">{label}</label>
      <input id={id} name="q" type="search" defaultValue={defaultValue} className="input min-w-0 flex-1" maxLength={80} placeholder={placeholder} autoComplete="off" />
      <Button type="submit" variant="primary">Search</Button>
    </div>
  );
}

// Filters stay folded behind one row until someone wants them; the row says how many are on.
export function FilterFold({ on = 0, children }: { on?: number; children: ReactNode }) {
  return (
    <details className="group rounded-[var(--radius-card)] bg-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
        <Icon name="filter" size={18} />Filters{on > 0 ? <span className="font-normal text-muted">{on} on</span> : null}
        <Icon name="chevronDown" size={18} className="ml-auto text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid grid-cols-1 gap-3 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </details>
  );
}
