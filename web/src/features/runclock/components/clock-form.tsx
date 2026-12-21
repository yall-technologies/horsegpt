"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { saveClockAction, type ClockResult } from "../actions/save-clock";

export function ClockForm({ horseUuid }: { horseUuid: string }) {
  const [state, action] = useActionState(saveClockAction, null as ClockResult | null);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="horseUuid" value={horseUuid} />
      <label className="grid gap-1 text-[15px]">Practice ms<input name="practiceMs" type="number" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Split ms<input name="splitMs" type="number" className="min-h-12 rounded-[12px] border border-line px-3" /></label>
      <Button type="submit">Save practice run</Button>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
    </form>
  );
}
