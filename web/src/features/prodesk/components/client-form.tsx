"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { saveClientAction, type ClientResult } from "../actions/save-client";

export function ClientForm() {
  const [state, action] = useActionState(saveClientAction, null as ClientResult | null);
  return (
    <form action={action} className="grid gap-3">
      <label className="grid gap-1 text-[15px]">Client UUID<input name="clientUuid" className="min-h-12 rounded-[12px] border border-line px-3" required /></label>
      <label className="grid gap-1 text-[15px]">Role
        <select name="roleKind" className="min-h-12 rounded-[12px] border border-line px-3" required>
          <option value="vet">Vet</option>
          <option value="farrier">Farrier</option>
          <option value="trainer">Trainer</option>
          <option value="hauler">Hauler</option>
        </select>
      </label>
      <Button type="submit">Save client</Button>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
    </form>
  );
}
