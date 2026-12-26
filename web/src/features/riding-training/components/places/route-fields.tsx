"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { VISIBILITY, VISIBILITY_LABEL } from "../../domain/ride-rules";

/** Name, about and who can see it: the same for a drawn route and one from a ride. */
export function RouteFields({ visibility, defaultName }: { visibility: string; defaultName: string }) {
  const id = useId();
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Route name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={80} defaultValue={defaultName} autoComplete="off" /></Field>
      <Field label="Who can see it" htmlFor={`${id}-vis`} hint="Shared routes leave out your hidden zone.">
        <Select id={`${id}-vis`} name="visibility" defaultValue={visibility}>
          {VISIBILITY.map((v) => <option key={v} value={v}>{VISIBILITY_LABEL[v]}</option>)}
        </Select>
      </Field>
      <Field label="About (optional)" htmlFor={`${id}-about`} className="md:col-span-2"><TextArea id={`${id}-about`} name="about" maxLength={500} /></Field>
    </div>
  );
}
