import { Field, Select } from "@/components/care/fields";
import { myBarns } from "@/lib/data/barn-team";
import { farmEditor } from "@/lib/data/land-rights";

/** Whose record is this: the member's own, or a farm's that they help run, so the farm's team sees it too. Hidden when there is no farm to pick. */
export async function FarmPick({ value, id }: { value?: string | null; id: string }) {
  const barns = (await myBarns()).rows.filter((b) => farmEditor(b) || b.barn_id === value);
  if (!barns.length) return value ? <input type="hidden" name="farm_id" value={value} /> : null;
  return (
    <Field label="Who can see it" htmlFor={id} hint="Pick a farm to share this with the people who work there.">
      <Select id={id} name="farm_id" defaultValue={value ?? ""}>
        <option value="">Just me</option>
        {barns.map((b) => <option key={b.barn_id} value={b.barn_id}>{`People at ${b.name}`}</option>)}
      </Select>
    </Field>
  );
}
