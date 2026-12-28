"use client";
import { Field, Select, TextInput } from "@/components/care/fields";
import type { DayType } from "../../data/log-options";
import { KIND_LABEL } from "../../domain/ride-core";

const OWN = "own:new";

/** What kind of session: the day types, an older session's own kind, or one the member names. */
export function DayTypeField({ id, dayTypes, value, onChange, oldKind }: { id: string; dayTypes: DayType[]; value: string; onChange: (v: string) => void; oldKind?: string }) {
  return (
    <div className="grid content-start gap-3">
      <Field label="What kind of session" htmlFor={id}>
        <Select id={id} name="dayType" value={value} onChange={(e) => onChange(e.target.value)}>
          {oldKind && <option value={`kind:${oldKind}`}>{KIND_LABEL[oldKind] ?? "Session"}</option>}
          {dayTypes.filter((d) => d.key !== oldKind).map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          <option value={OWN}>Something else (name it)</option>
        </Select>
      </Field>
      {value === OWN && (
        <Field label="Name it" htmlFor={`${id}-own`}>
          <TextInput id={`${id}-own`} name="dayTypeName" required maxLength={60} autoComplete="off" />
        </Field>
      )}
    </div>
  );
}
