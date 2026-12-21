import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Brand mark</p>
      <label className="grid gap-1">brand_label<input className="input min-h-12" name="brand_label" /></label>
      <label className="grid gap-1">animal_id<input className="input min-h-12" name="animal_id" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
