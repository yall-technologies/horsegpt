import { Field, Select } from "@/components/care/fields";

export type PickOption = { id: string; label: string };

/** One "which horse" box of the pick form. */
export function PickSelect({ id, name, label, hint, value, options, onPick }: {
  id: string; name: string; label: string; hint?: string; value: string; options: PickOption[]; onPick: (horse: string) => void;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Select id={id} name={name} defaultValue={value} onChange={(e) => onPick(e.target.value)} aria-describedby={hint ? `${id}-hint` : undefined}>
        <option value="">No pick</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </Select>
    </Field>
  );
}
