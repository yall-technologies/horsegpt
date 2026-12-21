"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { savePickAction, type PickResult } from "../actions/save-pick";

export function PickForm() {
  const [state, action] = useActionState(savePickAction, null as PickResult | null);
  return (
    <form action={action} className="grid gap-3">
      <label className="grid gap-1 text-[15px]">Race<input name="raceLabel" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Pick<input name="pickLabel" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Points<input name="points" type="number" className="min-h-12 rounded-[12px] border border-line px-3" /></label>
      <Button type="submit">Save pick</Button>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
    </form>
  );
}
