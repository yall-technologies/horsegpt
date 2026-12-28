"use client";
import { Field, Select } from "@/components/care/fields";
import type { ReminderType } from "../../data/item-types";

/** "What kind" from Admin's list. `label` is the words on screen, so a translated name fills the title. */
export function TypePicker({ types, id, picked, kind, onPick }: {
  types: ReminderType[]; id: string; picked: string; kind: string; onPick: (t: ReminderType | null, label: string) => void;
}) {
  return (
    <>
      <Field label="What kind" htmlFor={`${id}-type`}>
        <Select id={`${id}-type`} value={picked} onChange={(e) => onPick(types.find((t) => t.name === e.target.value) ?? null, e.target.selectedOptions[0]?.text ?? "")}>
          <option value="">Pick a kind (optional)</option>
          {types.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
        </Select>
      </Field>
      <input type="hidden" name="kind" value={kind} />
    </>
  );
}
