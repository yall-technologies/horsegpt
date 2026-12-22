"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { saveDrillAction, type DrillResult } from "../actions/save-drill";

export function DrillForm({ horseUuid }: { horseUuid: string }) {
  const [state, action] = useActionState(saveDrillAction, null as DrillResult | null);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="horseUuid" value={horseUuid} />
      <label className="grid gap-1 text-[15px]">Drill<input name="drillLabel" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Minutes<input name="minutes" type="number" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <Button type="submit">Save drill</Button>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
    </form>
  );
}
