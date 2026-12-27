"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { FormNote, TextInput } from "@/components/care/fields";
import { setStock } from "../actions/shop-stock-set";

export function StockForm({ variant, label, stock }: { variant: string; label: string; stock: number | null }) {
  const [state, run, pending] = useActionState(setStock, null);
  return (
    <form action={run} className="grid gap-1">
      <input type="hidden" name="variant" value={variant} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid w-40 gap-1 text-[14.5px]"><span className="long-text">{label}</span>
          <TextInput key={stock ?? "none"} name="stock" inputMode="numeric" defaultValue={stock ?? ""} placeholder="Not counted" aria-label={`How many of ${label}`} />
        </label>
        <Button type="submit" disabled={pending} aria-label={`Set stock of ${label}`}>Set stock</Button>
      </div>
      <FormNote result={state} />
    </form>
  );
}
