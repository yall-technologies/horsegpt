import Link from "next/link";
import { Field } from "@core/ui/field";

export type HorseOption = { id: string; label: string };

// Pick one of your horses. With none yet, it says so and links to where a horse is added.
export function HorseField({ name = "animal_id", label = "Horse", horses, defaultId, none }: {
  name?: string; label?: string; horses: readonly HorseOption[]; defaultId?: string; none?: string;
}) {
  if (horses.length === 0 && !none) {
    return <p className="text-[15px] text-muted">You have no horses yet. <Link className="font-semibold text-teal underline" href="/profiles">Add a horse</Link> first.</p>;
  }
  return (
    <Field label={label}>
      <select className="input" name={name} defaultValue={defaultId || (none ? "" : horses[0]?.id)} required={!none}>
        {none ? <option value="">{none}</option> : null}
        {horses.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
      </select>
    </Field>
  );
}
