import { Field, Select } from "@/components/care/fields";
import { GIVES } from "../domain/sponsor-rules";

/** The two pickers a sponsor and a sponsor spot share: which class, and what the money is for. */
export function ClassAndGives({ idPrefix, classes, classId, gives }: { idPrefix: string; classes: { id: string; name: string }[]; classId?: string | null; gives?: string | null }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Class (optional)" htmlFor={`${idPrefix}-class`}>
        <Select id={`${idPrefix}-class`} name="class" defaultValue={classId ?? ""}>
          <option value="">The whole event</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label="What the money is for (optional)" htmlFor={`${idPrefix}-gives`}>
        <Select id={`${idPrefix}-gives`} name="gives_for" defaultValue={gives ?? ""}>
          <option value="">Not said</option>
          {GIVES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
      </Field>
    </div>
  );
}
