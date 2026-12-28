"use client";
import { useActionState, useId } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, Select } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { moveRideAction } from "../../actions/move-ride";
import type { FormResult } from "../../data/action-shared";

export function MoveForm({ logId, horses, current }: { logId: string; horses: { id: string; name: string }[]; current: string | null }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(moveRideAction, null);
  const id = useId();
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={logId} />
      <Field label="Move this ride to" htmlFor={id}>
        <Select id={id} name="horse" key={current ?? ""} defaultValue={current ?? ""}>
          <HorseOptions horses={horses} />
          <option value="">No horse</option>
        </Select>
      </Field>
      <Button type="submit" size="sm" className="justify-self-start" disabled={pending}>Move ride</Button>
      <FormNote result={result} />
    </form>
  );
}
