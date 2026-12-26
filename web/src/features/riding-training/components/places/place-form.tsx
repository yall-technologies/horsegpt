"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { saveRidePlaceAction } from "../../actions/save-place";
import { GpsForm, type GpsSettings } from "./gps-form";

type Named = { id: string; name: string };

export function PlaceForm({ kinds, patterns, gps }: { kinds: Named[]; patterns: Named[]; gps: GpsSettings }) {
  const id = useId();
  return (
    <GpsForm action={saveRidePlaceAction} submit="Save this spot" gps={gps}>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Place name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={80} autoComplete="off" /></Field>
        <Field label="Kind of place" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind">{kinds.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select>
        </Field>
        <Field label="Pattern" htmlFor={`${id}-pattern`}>
          <Select id={`${id}-pattern`} name="pattern" defaultValue="">
            <option value="">No pattern</option>
            {patterns.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
      </div>
    </GpsForm>
  );
}
