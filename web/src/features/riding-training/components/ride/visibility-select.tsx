import { Field, Select } from "@/components/care/fields";
import { VISIBILITY, VISIBILITY_LABEL, type Visibility } from "../../domain/ride-rules";

/** Who sees a ride. current null: an older ride saved before riders could choose; it stays so unless one is picked. */
export function VisibilitySelect({ id, current, label = "Who can see it" }: { id: string; current: Visibility | null; label?: string }) {
  return (
    <Field label={label} htmlFor={id}>
      <Select id={id} name="visibility" key={current ?? ""} defaultValue={current ?? ""}>
        {current === null && <option value="">You and your horse&apos;s people</option>}
        {VISIBILITY.map((v) => <option key={v} value={v}>{VISIBILITY_LABEL[v]}</option>)}
      </Select>
    </Field>
  );
}
