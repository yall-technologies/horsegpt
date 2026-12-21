import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Parcel</p>
        <label className="grid gap-1">Parcel<input className="input min-h-12" name="parcel_label" required /></label>
        <label className="grid gap-1">Kind
          <select className="input min-h-12" name="kind" defaultValue="ranch" required>
            <option value="ranch">Ranch</option>
            <option value="pasture">Pasture</option>
            <option value="arena">Arena</option>
          </select>
        </label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
