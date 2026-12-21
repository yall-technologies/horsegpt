import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Tank</p>
      <label className="grid gap-1">stallion_id<input className="input min-h-12" name="stallion_id" /></label>
      <label className="grid gap-1">tank_label<input className="input min-h-12" name="tank_label" /></label>
      <label className="grid gap-1">straw_count<input className="input min-h-12" name="straw_count" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
