import type { ReactNode } from "react";
import { Icon, type IconName } from "@core/ui";

/** A closed box that opens on a tap, so a page stays short until somebody wants the form inside. */
export function Fold({ label, icon = "plus", open, id, children }: { label: string; icon?: IconName; open?: boolean; id?: string; children: ReactNode }) {
  return (
    <details id={id} open={open} className="rounded-[16px] border border-line bg-card">
      <summary className="flex min-h-14 cursor-pointer items-center gap-2 px-4 font-semibold"><Icon name={icon} size={18} />{label}</summary>
      <div className="grid gap-4 border-t border-line p-4">{children}</div>
    </details>
  );
}
