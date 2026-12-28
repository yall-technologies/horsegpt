"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";
import { EASE, sexChoices } from "./animal-lines";

const WEIGHT_CHARS = 5;

/** How the birth went, and the young one to add to the list. */
export function BirthFields({ sexes }: { sexes: string[] }) {
  const id = useId();
  return (
    <>
      <Field label="How did it go?" htmlFor={`${id}-ease`}>
        <Select id={`${id}-ease`} name="ease" defaultValue="easy">{Object.entries(EASE).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select>
      </Field>
      <Field label="Young one's tag" htmlFor={`${id}-tag`} hint="Type a tag to add it to your list.">
        <TextInput id={`${id}-tag`} name="calf_tag" maxLength={TEXT.tag} autoComplete="off" aria-describedby={`${id}-tag-hint`} />
      </Field>
      <Field label="Its sex" htmlFor={`${id}-sex`}>
        <Select id={`${id}-sex`} name="calf_sex" defaultValue=""><option value="">Not set</option>{sexChoices(sexes).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select>
      </Field>
      <Field label="Its color" htmlFor={`${id}-color`}><TextInput id={`${id}-color`} name="calf_color" maxLength={TEXT.word} autoComplete="off" /></Field>
      <Field label="Birth weight (lb)" htmlFor={`${id}-weight`}><TextInput id={`${id}-weight`} name="calf_weight" inputMode="numeric" maxLength={WEIGHT_CHARS} autoComplete="off" /></Field>
    </>
  );
}
