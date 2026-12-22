"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { cascadeUploadAction, type CascadeResult } from "../actions/cascade-upload";

export function CascadeForm({ horseUuid }: { horseUuid: string }) {
  const [state, action] = useActionState(cascadeUploadAction, null as CascadeResult | null);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="horseUuid" value={horseUuid} />
      <label className="grid gap-1 text-[15px]">Show title<input name="showTitle" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Producer<input name="producerLabel" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Result date<input name="resultOn" type="date" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Place<input name="place" type="number" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Money cents<input name="moneyCents" type="number" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <input type="hidden" name="roundLabel" value="1" />
      <Button type="submit">Cascade Equi-Stat upload</Button>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
    </form>
  );
}
