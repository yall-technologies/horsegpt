import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Tank</p>
      <label className="grid gap-1">Stallion<input className="input min-h-12" name="stallion_id" /></label>
      <label className="grid gap-1">Tank<input className="input min-h-12" name="tank_label" /></label>
      <label className="grid gap-1">Straws<input className="input min-h-12" name="straw_count" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
