"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";

/** A mother or father: one of your animals, or a name typed in. Posts `name` or `name_name`. */
export function ParentField({ label, name, parents, picked, typed }: { label: string; name: "sire" | "dam"; parents: { id: string; label: string }[]; picked?: string | null; typed?: string | null }) {
  const id = useId();
  const [pick, setPick] = useState(picked ?? "");
  const lost = picked && !parents.some((p) => p.id === picked) ? picked : null;
  return (
    <div className="grid content-start gap-3">
      <Field label={label} htmlFor={id}>
        <Select id={id} name={name} value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Not on your list</option>
          {lost && <option value={lost}>{`The ${label.toLowerCase()} set now`}</option>}
          {parents.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
      </Field>
      {!pick && (
        <Field label={`${label}'s name, if not on your list`} htmlFor={`${id}-n`}>
          <TextInput id={`${id}-n`} name={`${name}_name`} maxLength={TEXT.name} defaultValue={typed ?? ""} autoComplete="off" />
        </Field>
      )}
    </div>
  );
}
