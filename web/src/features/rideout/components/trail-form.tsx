"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { saveTrailAction, type TrailResult } from "../actions/save-trail";

export function TrailForm({ horseUuid }: { horseUuid: string }) {
  const [state, action] = useActionState(saveTrailAction, null as TrailResult | null);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="horseUuid" value={horseUuid} />
      <label className="grid gap-1 text-[15px]">GPS points JSON
        <textarea name="gpsJson" className="min-h-24 rounded-[12px] border border-line px-3 py-2" required />
      </label>
      <Button type="submit">Save trail ride</Button>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
    </form>
  );
}
