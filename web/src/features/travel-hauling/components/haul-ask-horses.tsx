"use client";
import { useState } from "react";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { HAUL_MAX } from "./haul-limits";

export type MyHorse = { id: string; name: string };

function HorseNotes({ prefix, suffix, name }: { prefix: string; suffix: string; name: string }) {
  return (
    <details>
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Feed and care for {name}</summary>
      <div className="grid gap-2 pt-1">
        <Field label="Feed (optional)" htmlFor={`${prefix}feed-${suffix}`}><TextArea id={`${prefix}feed-${suffix}`} name={`feed_${suffix}`} maxLength={HAUL_MAX.horseNote} /></Field>
        <Field label="Care needs (optional)" htmlFor={`${prefix}care-${suffix}`}><TextArea id={`${prefix}care-${suffix}`} name={`care_${suffix}`} maxLength={HAUL_MAX.horseNote} /></Field>
      </div>
    </details>
  );
}

/** Which horses want a place: the member's own, or one typed in. */
export function HaulAskHorses({ horses, prefix }: { horses: MyHorse[]; prefix: string }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [other, setOther] = useState("");
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">Which horses?</legend>
      {horses.map((h) => (
        <div key={h.id} className="grid gap-1">
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="horse" value={h.id} className="h-5 w-5 accent-[var(--color-teal)]"
              onChange={(e) => setPicked((p) => (e.target.checked ? [...p, h.id] : p.filter((x) => x !== h.id)))} />{h.name}
          </label>
          {picked.includes(h.id) && <HorseNotes prefix={prefix} suffix={h.id} name={h.name} />}
        </div>
      ))}
      <Field label="Another horse (optional)" htmlFor={`${prefix}other`}>
        <TextInput id={`${prefix}other`} name="other" maxLength={HAUL_MAX.horseName} value={other} onChange={(e) => setOther(e.target.value)} />
      </Field>
      {other.trim() && <HorseNotes prefix={prefix} suffix="other" name={other.trim()} />}
    </fieldset>
  );
}
