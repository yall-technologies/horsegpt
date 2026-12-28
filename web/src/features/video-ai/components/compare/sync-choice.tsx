"use client";
import { Field, Select } from "@/components/care/fields";

/** Which moment the two runs are lined up on. */
export function SyncChoice({ id, value, choices, onChange }: { id: string; value: string; choices: { spot: string; name: string }[]; onChange: (v: string) => void }) {
  return (
    <Field label="Line the runs up at" htmlFor={id} hint={choices.length ? undefined : "Neither run has a moment marked on both, so set it by hand."}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {choices.map((c) => <option key={c.spot} value={c.spot}>{c.name}</option>)}
        <option value="hand">A moment I set by hand</option>
      </Select>
    </Field>
  );
}
