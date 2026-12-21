import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Coggins and photo</p>
      <label className="grid gap-1">Horse<input className="input min-h-12" name="animal_id" /></label>
      <label className="grid gap-1">Kind<input className="input min-h-12" name="kind" /></label>
      <label className="grid gap-1">Title<input className="input min-h-12" name="title" /></label>
      <label className="grid gap-1">Notes<input className="input min-h-12" name="body" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
