import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Chore</p>
      <label className="grid gap-1">Barn<input className="input min-h-12" name="barn_label" /></label>
      <label className="grid gap-1">Title<input className="input min-h-12" name="title" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
