import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Herd row</p>
      <label className="grid gap-1">animal_id<input className="input min-h-12" name="animal_id" /></label>
      <label className="grid gap-1">herd_label<input className="input min-h-12" name="herd_label" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
