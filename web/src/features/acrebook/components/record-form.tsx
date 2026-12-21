import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Parcel</p>
      <label className="grid gap-1">parcel_label<input className="input min-h-12" name="parcel_label" /></label>
      <label className="grid gap-1">kind<input className="input min-h-12" name="kind" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
