"use client";
import { useState, type ReactNode } from "react";
import { Icon } from "@core/ui/icons";

/** A form that stays folded until it's wanted. Whether it starts open is settled once, so saving never shuts it on what it just said. */
export function Fold({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  const [start] = useState(open);
  return (
    <details open={start} className="rounded-[16px] border border-line bg-card">
      <summary className="flex min-h-14 cursor-pointer items-center gap-2 px-4 font-semibold"><Icon name="plus" size={18} className="text-teal" />{title}</summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}
