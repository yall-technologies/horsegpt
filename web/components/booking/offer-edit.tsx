"use client";
import { useState } from "react";
import { Icon } from "@/components/ui";
import { OfferForm } from "./offer-form";

// "Edit" on one of my offers opens the same form, filled in, right under it.
export function OfferEdit({ initial, title }: { initial: { fields: Record<string, string>; sameHours: boolean }; title: string }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={`Edit ${title}`}
        className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-line px-4 font-semibold">
        <Icon name="pencil" size={18} />Edit
      </button>
    );
  }
  return (
    <div className="basis-full rounded-[14px] border border-line p-4" aria-label={`Edit ${title}`} role="region">
      <OfferForm initial={initial} onDone={() => setOpen(false)} />
    </div>
  );
}
