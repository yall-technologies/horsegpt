"use client";
import { useActionState } from "react";
import { Button, Card, Field } from "@core/ui";
import { savePickAction, type PickResult } from "../actions/save-pick";

export function PickForm() {
  const [state, action, busy] = useActionState(savePickAction, null as PickResult | null);
  return (
    <Card>
      <form action={action} className="grid gap-4">
        <h2 className="text-[18px]">Make a pick</h2>
        <Field label="Race"><input name="raceLabel" className="input" required /></Field>
        <Field label="Your horse"><input name="pickLabel" className="input" required /></Field>
        <Field label="Points"><input name="points" type="number" inputMode="numeric" className="input" /></Field>
        <Button type="submit" variant="primary" disabled={busy}>Save pick</Button>
        {state ? <p role="status" className="text-[15px]">{state.message}</p> : null}
      </form>
    </Card>
  );
}
