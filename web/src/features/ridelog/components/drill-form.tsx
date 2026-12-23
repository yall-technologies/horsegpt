"use client";
import { useActionState } from "react";
import { Button, Card, Field } from "@core/ui";
import { saveDrillAction, type DrillResult } from "../actions/save-drill";

export function DrillForm({ horseUuid }: { horseUuid: string }) {
  const [state, action, busy] = useActionState(saveDrillAction, null as DrillResult | null);
  return (
    <Card>
      <form action={action} className="grid gap-4">
        <h2 className="text-[18px]">Log a drill</h2>
        <input type="hidden" name="horseUuid" value={horseUuid} />
        <Field label="Drill"><input name="drillLabel" className="input" placeholder="Circles, barrels, poles" required /></Field>
        <Field label="Minutes"><input name="minutes" type="number" inputMode="numeric" className="input" required /></Field>
        <Button type="submit" variant="primary" disabled={busy}>Save drill</Button>
        {state ? <p role="status" className="text-[15px]">{state.message}</p> : null}
      </form>
    </Card>
  );
}
