import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

type Props = { defaultAnimalId?: string };

export function RecordForm({ defaultAnimalId = "" }: Props) {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Brand mark</p>
        <label className="grid gap-1">Brand<input className="input min-h-12" name="brand_label" required /></label>
        <label className="grid gap-1">Horse UUID (optional)<input className="input min-h-12" name="animal_id" defaultValue={defaultAnimalId} /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
