"use client";
import { Field, Select } from "@/components/care/fields";
import { AUDIENCES, AUDIENCE_WORDS, isAudience, type Audience } from "../domain/run-types";

type Props = { id: string; value: Audience; onChange: (v: Audience) => void; canShare: boolean; hasHorse: boolean };

/** Who sees a run. Riders under 13 with no parent linked keep Only me; the horse's team needs a horse. */
export function AudienceField({ id, value, onChange, canShare, hasHorse }: Props) {
  const hint = canShare ? AUDIENCE_WORDS[value].help : "Riders under 13 need a parent linked before sharing a run.";
  return (
    <Field label="Who sees this run" htmlFor={id} hint={hint}>
      <Select id={id} value={value} onChange={(e) => { if (isAudience(e.target.value)) onChange(e.target.value); }}>
        {AUDIENCES.map((a) => <option key={a} value={a} disabled={(a !== "only_me" && !canShare) || (a === "team" && !hasHorse)}>{AUDIENCE_WORDS[a].name}</option>)}
      </Select>
    </Field>
  );
}
