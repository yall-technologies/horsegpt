"use client";
import { useActionState } from "react";
import { Button, Card, Field } from "@core/ui";
import { saveFlyerAction, type FlyerResult } from "../actions/save-flyer";

export function FlyerForm() {
  const [state, action, busy] = useActionState(saveFlyerAction, null as FlyerResult | null);
  return (
    <Card>
      <form action={action} className="grid gap-4">
        <Field label="Your flyer"><textarea name="flyerText" className="input min-h-28" placeholder="Paste the words from your flyer" required /></Field>
        <Button type="submit" variant="primary" disabled={busy}>Use this flyer</Button>
        {state ? <p role="status" className="text-[15px]">{state.message}</p> : null}
      </form>
    </Card>
  );
}
