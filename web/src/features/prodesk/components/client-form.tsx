"use client";
import { useActionState } from "react";
import { PersonPicker } from "@/components/people/person-picker";
import { Button, Card, Field } from "@core/ui";
import { saveClientAction, type ClientResult } from "../actions/save-client";

export function ClientForm() {
  const [state, action, busy] = useActionState(saveClientAction, null as ClientResult | null);
  return (
    <Card>
      <form action={action} className="grid gap-4">
        <h2 className="text-[18px]">Add a client</h2>
        <PersonPicker idPrefix="client" label="Client" fieldName="clientHandle" hint="Type a name, then tap the person." />
        <Field label="You are their">
          <select name="roleKind" className="input" required>
            <option value="vet">Vet</option>
            <option value="farrier">Farrier</option>
            <option value="trainer">Trainer</option>
            <option value="hauler">Hauler</option>
          </select>
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>Save client</Button>
        {state ? <p role="status" className="text-[15px]">{state.message}</p> : null}
      </form>
    </Card>
  );
}
