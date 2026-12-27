"use client";
import { useActionState, useState } from "react";
import { Button } from "@core/ui";
import { FormNote, Select } from "@/components/care/fields";
import { setReorder } from "../actions/shop-reorder-set";

export function ReorderForm({ product, days }: { product: string; days: number | null }) {
  const [state, run, pending] = useActionState(setReorder, null);
  const [every, setEvery] = useState(String(days ?? 0));
  return (
    <form action={run} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <input type="hidden" name="product" value={product} />
      <label className="grid gap-1 font-semibold">Remind me to buy again
        <Select name="days" value={every} onChange={(e) => setEvery(e.target.value)}>
          <option value="0">No reminder</option>
          <option value="14">Every 2 weeks</option>
          <option value="30">Every month</option>
          <option value="60">Every 2 months</option>
          <option value="90">Every 3 months</option>
          <option value="180">Every 6 months</option>
        </Select>
      </label>
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save reminder"}</Button></div>
      <FormNote result={state} />
    </form>
  );
}
