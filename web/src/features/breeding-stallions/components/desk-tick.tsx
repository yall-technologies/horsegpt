import type { ReactNode } from "react";

export function DeskTick({ name, value, checked, children }: { name: string; value?: string; checked?: boolean; children: ReactNode }) {
  return (
    <label className="flex min-h-12 items-center gap-3">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="h-5 w-5 shrink-0 accent-[var(--color-teal)]" />
      <span>{children}</span>
    </label>
  );
}
