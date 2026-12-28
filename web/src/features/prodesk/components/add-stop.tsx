import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { saveStop } from "../actions/save-stop";
import { NOTE_MAX, PLACE_MAX } from "../domain/lengths";
import { HOURS_AND_MINUTES } from "../domain/stops";
import type { Horse, Person, StopRow } from "../domain/types";

/** A new stop, or ?stop= to change one that is on the day. */
export function AddStop({ page, day, horses, people, stop: s }: { page: string; day: string; horses: Horse[]; people: Person[]; stop?: StopRow }) {
  const here = horses.filter((h) => !h.archived || s?.horse_ids.includes(h.id));
  // What the stop already has stays ticked even when its name can't be shown, so saving another box never takes it off.
  const unseen = (s?.horse_ids ?? []).filter((id) => !horses.some((h) => h.id === id));
  const choices = [...(s?.person_id && !people.some((p) => p.id === s.person_id) ? [{ code: s.person_id, name: "The person already on this stop" }] : []), ...people.map((p) => ({ code: p.id, name: p.name }))];
  const ticks = [...here.map((h) => ({ id: h.id, name: h.person ? `${h.name} (${h.person})` : h.name })), ...unseen.map((id) => ({ id, name: "A horse already on this stop" }))];
  return (
    <Fold key={s?.id ?? "new"} title={s ? "Change this stop" : "Add a stop"} open={Boolean(s)}>
      <DeskForm action={saveStop} submit={s ? "Save the stop" : "Add the stop"} hidden={{ page, stop: s?.id ?? crypto.randomUUID(), change: s ? "1" : undefined }} keep={Boolean(s)} go={Boolean(s)}>
        <TextField name="day" label="Day" type="date" required value={s?.day ?? day} />
        {ticks.length > 0 && (
          <fieldset className="grid gap-1">
            <legend className="label">Horses at this stop</legend>
            <div className="max-h-64 overflow-y-auto rounded-[12px] border border-line px-3">
              {ticks.map((h) => <label key={h.id} className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" name="horse_ids" value={h.id} defaultChecked={s?.horse_ids.includes(h.id)} className="h-6 w-6 shrink-0 accent-[var(--color-teal)]" /><span className="long-text">{h.name}</span></label>)}
            </div>
          </fieldset>
        )}
        {choices.length > 0 && <PickField name="person_id" label="Who you are seeing" none="From the horse" choices={choices} value={s?.person_id} />}
        <TextField name="place" label="Place" hint="Leave empty to use the horse's place." max={PLACE_MAX} value={s?.place} />
        <TextField name="starts_at" label="Time" type="time" value={s?.starts_at?.slice(0, HOURS_AND_MINUTES)} />
        <TextField name="minutes" label="Minutes" hint="Leave empty for your usual." numbers value={s?.minutes} />
        <TextField name="note" label="Note" max={NOTE_MAX} value={s?.note} />
      </DeskForm>
    </Fold>
  );
}
