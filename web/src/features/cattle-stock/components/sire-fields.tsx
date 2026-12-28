"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";

/** The father: picked from the list, or typed when he isn't on it. */
export function SireFields({ sires }: { sires: { id: string; label: string }[] }) {
  const id = useId();
  const [sire, setSire] = useState("");
  return (
    <>
      {sires.length > 0 && (
        <Field label="Sire" htmlFor={`${id}-sire`}>
          <Select id={`${id}-sire`} name="sire" value={sire} onChange={(e) => setSire(e.target.value)}>
            <option value="">Not on the list</option>
            {sires.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
        </Field>
      )}
      {!sire && <Field label="Sire's name (optional)" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="sire_name" maxLength={TEXT.name} autoComplete="off" /></Field>}
    </>
  );
}
