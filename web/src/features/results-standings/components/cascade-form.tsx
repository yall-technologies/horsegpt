"use client";
import { useActionState } from "react";
import { Button, Card, Field, UnitField } from "@core/ui";
import { cascadeUploadAction, type CascadeResult } from "../actions/cascade-upload";

export function CascadeForm({ horseUuid }: { horseUuid: string }) {
  const [state, action, busy] = useActionState(cascadeUploadAction, null as CascadeResult | null);
  return (
    <Card>
      <form action={action} className="grid gap-4">
        <h2 className="text-[18px]">Add a result</h2>
        <input type="hidden" name="horseUuid" value={horseUuid} />
        <input type="hidden" name="roundLabel" value="1" />
        <Field label="Show"><input name="showTitle" className="input" required /></Field>
        <Field label="Producer"><input name="producerLabel" className="input" required /></Field>
        <Field label="Date"><input name="resultOn" type="date" className="input" required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Place"><input name="place" type="number" min={1} inputMode="numeric" className="input" required /></Field>
          <UnitField name="moneyCents" label="Money won" unit="dollars" required />
        </div>
        <Button type="submit" variant="primary" disabled={busy}>Save result</Button>
        {state ? <p role="status" className="text-[15px]">{state.message}</p> : null}
      </form>
    </Card>
  );
}
