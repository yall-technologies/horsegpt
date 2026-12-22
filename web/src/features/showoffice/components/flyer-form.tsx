"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { saveFlyerAction, type FlyerResult } from "../actions/save-flyer";

export function FlyerForm() {
  const [state, action] = useActionState(saveFlyerAction, null as FlyerResult | null);
  return (
    <form action={action} className="grid gap-3">
      <label className="grid gap-1 text-[15px]">Flyer text
        <textarea name="flyerText" className="min-h-24 rounded-[12px] border border-line px-3 py-2" required />
      </label>
      <Button type="submit">Import flyer</Button>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
    </form>
  );
}
