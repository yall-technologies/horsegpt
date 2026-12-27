"use client";
import { useId } from "react";
import { Field, Select } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { SaveForm } from "@features/money";
import { clockToldAction } from "../actions/clock-told-action";
import { TOLD_HOW, TOLD_KEYS } from "../domain/clock";

/** "I told them": how, then the clock stops and the claim is written down. */
export function ToldForm({ clockId, about }: { clockId: string; about: string }) {
  const id = useId();
  return (
    <Sheet label={<>I told them<span className="sr-only" data-no-translate>: {about}</span></>} title="I told the insurer" icon="check">
      <SaveForm action={clockToldAction} name="I told the insurer" label="Stop the clock">
        <input type="hidden" name="id" value={clockId} />
        <p>This writes a claim down, so you can build its packet.</p>
        <Field label="How did you tell them?" htmlFor={id}>
          <Select id={id} name="how">{TOLD_KEYS.map((k) => <option key={k} value={k}>{TOLD_HOW[k]}</option>)}</Select>
        </Field>
      </SaveForm>
    </Sheet>
  );
}
