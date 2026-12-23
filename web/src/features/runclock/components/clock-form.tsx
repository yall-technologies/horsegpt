"use client";
import { useActionState } from "react";
import { Button, Card, UnitField } from "@core/ui";
import { saveClockAction, type ClockResult } from "../actions/save-clock";

export function ClockForm({ horseUuid }: { horseUuid: string }) {
  const [state, action, busy] = useActionState(saveClockAction, null as ClockResult | null);
  return (
    <Card>
      <form action={action} className="grid gap-4">
        <h2 className="text-[18px]">Save a practice run</h2>
        <input type="hidden" name="horseUuid" value={horseUuid} />
        <div className="grid grid-cols-2 gap-3">
          <UnitField name="practiceMs" label="Run time" unit="seconds" required />
          <UnitField name="splitMs" label="First barrel" unit="seconds" />
        </div>
        <Button type="submit" variant="primary" disabled={busy}>Save run</Button>
        {state ? <p role="status" className="text-[15px]">{state.message}</p> : null}
      </form>
    </Card>
  );
}
