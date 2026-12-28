import type { ReactNode } from "react";
import { cx } from "@core/ui/cx";

/** One choice, closed until tapped, so a reason box only shows for the thing being done. */
export function AdminStep({ label, danger, children }: { label: string; danger?: boolean; children: ReactNode }) {
  return (
    <details className={cx("rounded-[12px] border px-3", danger ? "border-error" : "border-control-line")}>
      <summary className={cx("flex min-h-12 cursor-pointer items-center font-semibold", danger && "text-error")}>{label}</summary>
      <div className="grid gap-2 pb-3">{children}</div>
    </details>
  );
}
