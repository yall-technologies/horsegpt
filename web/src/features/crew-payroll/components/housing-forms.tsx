import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, dollarBox } from "@core/forms/show";
import { saveHousing } from "../actions/save-housing";
import { saveStay } from "../actions/save-stay";
import { FIELD } from "../config/limits";
import type { Housing, Stay } from "../services/rows";

export function HousingForm({ h, barnId }: { h?: Housing; barnId: string | null }) {
  const at = h?.id ?? "new";
  return (
    <ActionForm action={saveHousing} submit="Save" hidden={{ ...(h ? { id: h.id } : {}), ...(barnId ? { barn_id: barnId } : {}) }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Name" htmlFor={`h-name-${at}`}><TextInput id={`h-name-${at}`} name="name" required maxLength={FIELD.name} autoComplete="off" defaultValue={box(h?.name)} /></Field>
        <Field label="How many it sleeps" htmlFor={`h-beds-${at}`}><TextInput id={`h-beds-${at}`} name="beds" inputMode="numeric" required defaultValue={box(h?.beds ?? 1)} /></Field>
        <Field label="Last inspected" htmlFor={`h-seen-${at}`}><TextInput id={`h-seen-${at}`} type="date" name="inspected_on" defaultValue={box(h?.inspected_on)} /></Field>
      </div>
      <Field label="Notes" htmlFor={`h-notes-${at}`}><TextArea id={`h-notes-${at}`} name="notes" maxLength={FIELD.note} defaultValue={box(h?.notes)} /></Field>
    </ActionForm>
  );
}
export function StayForm({ home, s, crew = [], today }: { home: string; s?: Stay; crew?: { id: string; name: string }[]; today: string }) {
  const at = s?.id ?? home;
  return (
    <ActionForm action={saveStay} submit="Save" hidden={{ housing_id: home, ...(s ? { id: s.id } : {}) }} className="gap-4">
      {!s && <Field label="Who moves in" htmlFor={`s-who-${at}`}><Select id={`s-who-${at}`} name="crew_id" required defaultValue=""><option value="">Pick somebody</option>{crew.map((c) => <option key={c.id} value={c.id} data-no-translate>{c.name}</option>)}</Select></Field>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Moved in" htmlFor={`s-from-${at}`}><TextInput id={`s-from-${at}`} type="date" name="from_on" required defaultValue={s?.from_on ?? today} /></Field>
        <Field label="Moved out" htmlFor={`s-to-${at}`}><TextInput id={`s-to-${at}`} type="date" name="to_on" defaultValue={box(s?.to_on)} /></Field>
        <Field label="They pay a month ($)" htmlFor={`s-pay-${at}`} hint="Empty when it's free."><TextInput id={`s-pay-${at}`} name="charge" inputMode="decimal" autoComplete="off" defaultValue={s && s.charge_cents > 0 ? dollarBox(s.charge_cents) : ""} aria-describedby={`s-pay-${at}-hint`} /></Field>
      </div>
    </ActionForm>
  );
}
