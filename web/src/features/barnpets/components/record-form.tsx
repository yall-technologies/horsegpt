import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

type Props = { defaultAnimalId?: string };

export function RecordForm({ defaultAnimalId = "" }: Props) {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Barn pet</p>
        <label className="grid gap-1">Horse UUID<input className="input min-h-12" name="animal_id" defaultValue={defaultAnimalId} required /></label>
        <label className="grid gap-1">Pet<input className="input min-h-12" name="pet_kind" required /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
