import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Place</p>
      <label className="grid gap-1">place_label<input className="input min-h-12" name="place_label" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
