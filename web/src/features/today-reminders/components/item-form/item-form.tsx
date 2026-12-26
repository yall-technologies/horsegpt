"use client";
import { useActionState, useId, useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { AREAS } from "@/lib/areas";
import { addItemAction } from "../../actions/add-item";
import { saveItemAction } from "../../actions/save-item";
import { LOST, type SavedItem } from "../../domain/action-result";
import type { FormChoices, ReminderType } from "../../data/item-types";
import { AlertFields } from "./alert-fields";
import { HorsePicker } from "./horse-picker";
import { PeopleFields } from "./people-fields";
import type { StartValues } from "./start-values";
import { TypePicker } from "./type-picker";
import { DayFields, RepeatFields } from "./when-fields";

const TITLE_LIMIT = 200;
const NOTES_LIMIT = 2000;

/** The one form for a date: what, when, how often, which horses, who, and which alerts. Adds a new one, or changes `edit`. */
export function ItemForm({ start, choices, alertsMax, edit, onSaved }: {
  start: StartValues; choices: FormChoices; alertsMax: number; edit?: { id: string; at: string; repeats: boolean }; onSaved?: (r: SavedItem) => void;
}) {
  const id = useId();
  const [time, setTime] = useState(start.time);
  const [horses, setHorses] = useState(start.horses);
  const [people, setPeople] = useState(start.people.length);
  const [title, setTitle] = useState(start.title);
  const [area, setArea] = useState(start.area);
  // The picked type, the name it put in the title box, and its calendar kind.
  const [type, setType] = useState({ name: "", label: "", kind: "" });
  const types = edit ? [] : choices.types ?? [];
  const pickType = (t: ReminderType | null, label: string) => {
    if (!t) return setType({ ...type, name: "", kind: "" });
    if (!title || title === type.label) setTitle(label);
    setArea(t.area);
    setType({ name: t.name, label, kind: t.kind });
  };
  // A hand-picked area drops the type, so Done never writes a record in the wrong area.
  const pickArea = (slug: string) => { setArea(slug); setType({ ...type, name: "", kind: "" }); };
  const [r, action, pending] = useActionState<SavedItem | null, FormData>(async (prev, f) => {
    const out = await (edit ? saveItemAction(prev, f) : addItemAction(prev, f)).catch(() => LOST);
    if (out.ok) onSaved?.(out);
    return out;
  }, null);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="grid gap-5">
      {edit && <><input type="hidden" name="id" value={edit.id} /><input type="hidden" name="at" value={edit.at} /></>}
      {types.length > 0 && <TypePicker types={types} id={id} picked={type.name} kind={type.kind} onPick={pickType} />}
      <Field label="What is it" htmlFor={`${id}-title`}><TextInput id={`${id}-title`} name="title" required maxLength={TITLE_LIMIT} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Farrier visit, call the vet, entries close" autoComplete="off" /></Field>
      <DayFields v={start} id={id} onTime={setTime} />
      <RepeatFields v={start} id={id} />
      {choices.horses.length > 0 && <HorsePicker horses={choices.horses} picked={horses} onPick={setHorses} groups={choices.groups} hint="None picked: it isn't about one horse." />}
      <AlertFields v={start} id={id} allDay={!time} max={alertsMax} people={people} />
      <PeopleFields v={start} id={id} barns={choices.barns} hasHorse={horses.length > 0} onPeople={setPeople} />
      <div className="grid gap-4">
        <Field label="Area" htmlFor={`${id}-area`}><Select id={`${id}-area`} name="area" value={area} onChange={(e) => pickArea(e.target.value)}>{AREAS.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</Select></Field>
        <Field label="Notes (optional)" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={NOTES_LIMIT} defaultValue={start.notes} /></Field>
      </div>
      {edit?.repeats && (
        <Field label="Change which dates" htmlFor={`${id}-scope`} hint="Days already done keep their history.">
          <Select id={`${id}-scope`} name="scope" defaultValue="from" aria-describedby={`${id}-scope-hint`}><option value="one">Only this day</option><option value="from">This day and later</option><option value="all">Every date</option></Select>
        </Field>
      )}
      <Note r={r} />
      <div><Button type="submit" variant="primary" className="max-sm:w-full" disabled={pending}>{pending ? "Saving..." : edit ? "Save changes" : "Save date"}</Button></div>
    </form>
  );
}
