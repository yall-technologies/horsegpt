import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { saveStop } from "../actions/save-stop";
import { NOTE_MAX, PLACE_MAX } from "../domain/lengths";
import type { Horse, Person } from "../domain/types";

export function AddStop({ page, day, horses, people }: { page: string; day: string; horses: Horse[]; people: Person[] }) {
  const here = horses.filter((h) => !h.archived);
  return (
    <Fold title="Add a stop">
      <DeskForm action={saveStop} submit="Add the stop" hidden={{ page, stop: crypto.randomUUID() }}>
        <TextField name="day" label="Day" type="date" required value={day} />
        {here.length > 0 && (
          <fieldset className="grid gap-1">
            <legend className="label">Horses at this stop</legend>
            <div className="max-h-64 overflow-y-auto rounded-[12px] border border-line px-3">
              {here.map((h) => <label key={h.id} className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" name="horse_ids" value={h.id} className="h-6 w-6 shrink-0 accent-[var(--color-teal)]" /><span className="long-text">{h.person ? `${h.name} (${h.person})` : h.name}</span></label>)}
            </div>
          </fieldset>
        )}
        {people.length > 0 && <PickField name="person_id" label="Who you are seeing" none="From the horse" choices={people.map((p) => ({ code: p.id, name: p.name }))} />}
        <TextField name="place" label="Place" hint="Leave empty to use the horse's place." max={PLACE_MAX} />
        <TextField name="starts_at" label="Time" type="time" />
        <TextField name="minutes" label="Minutes" hint="Leave empty for your usual." numbers />
        <TextField name="note" label="Note" max={NOTE_MAX} />
      </DeskForm>
    </Fold>
  );
}
