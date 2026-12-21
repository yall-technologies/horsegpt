import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <Card>
      <form action={saveRecordAction} className="grid gap-2">
        <p>Coggins and photo</p>
      <label className="grid gap-1">animal_id<input className="input min-h-12" name="animal_id" /></label>
      <label className="grid gap-1">kind<input className="input min-h-12" name="kind" /></label>
      <label className="grid gap-1">title<input className="input min-h-12" name="title" /></label>
      <label className="grid gap-1">body<input className="input min-h-12" name="body" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
      </form>
    </Card>
  );
}
