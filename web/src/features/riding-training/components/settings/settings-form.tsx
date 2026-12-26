"use client";
import { useActionState, useId } from "react";
import { Field, FormNote, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { saveRideSettingsAction } from "../../actions/save-settings";
import type { FormResult } from "../../data/action-shared";
import type { RidePrefs } from "../../domain/ride-prefs";
import { VISIBILITY, VISIBILITY_LABEL } from "../../domain/ride-rules";
import { nearestChoice, spokenChoices } from "../../domain/ride-settings";
import { DAYS_PER_WEEK } from "../../domain/measures";
import type { Units } from "../../domain/ride-words";
import { ZoneField } from "./zone-field";

type Props = { prefs: RidePrefs; usual: { restDays: boolean; visibility: boolean }; units: Units; voice: boolean };
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
const Check = ({ name, label, on }: { name: string; label: string; on: boolean }) => (
  <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name={name} defaultChecked={on} className="h-5 w-5" />{label}</label>
);

export function SettingsForm({ prefs, usual, units, voice }: Props) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveRideSettingsAction, null);
  const id = useId();
  const choices = spokenChoices(units);
  // A new set of starting values (after a save) rebuilds the fields, so the form reset shows what was saved.
  return (
    <form action={action} className="grid gap-6">
      <div key={JSON.stringify([prefs, usual])} className="grid gap-6">
        <Field label="Who sees new rides" htmlFor={`${id}-v`} hint={usual.visibility ? "You haven't picked, so you have HorseGPT's starting choice." : "Your choice."}>
          <Select id={`${id}-v`} name="visibility" defaultValue={usual.visibility ? "" : prefs.visibility} aria-describedby={`${id}-v-hint`}>
            {usual.visibility && <option value="">{VISIBILITY_LABEL[prefs.visibility]} (starting choice)</option>}
            {VISIBILITY.map((v) => <option key={v} value={v}>{VISIBILITY_LABEL[v]}</option>)}
          </Select>
        </Field>
        <p className="text-[15px] text-muted">This is what the ride form starts on. A ride saved without that form (from the chat, a file, a plan or a sorted day) goes no further than your horse&apos;s people.</p>
        <Field label="Rest days a week that keep a streak" htmlFor={`${id}-r`} hint={usual.restDays ? "You haven't picked, so you have HorseGPT's starting choice." : "Your choice."}>
          <Select id={`${id}-r`} name="restDays" defaultValue={usual.restDays ? "" : prefs.restDays} aria-describedby={`${id}-r-hint`}>
            {usual.restDays && <option value="">{days(prefs.restDays)} (starting choice)</option>}
            {Array.from({ length: DAYS_PER_WEEK + 1 }, (_, n) => <option key={n} value={n}>{days(n)}</option>)}
          </Select>
        </Field>
        {voice && (
          <fieldset className="grid gap-3">
            <legend className="text-[17px] font-semibold">Spoken updates</legend>
            <Check name="spoken" label="Say how I'm doing while I ride" on={prefs.spoken} />
            <Field label="How often" htmlFor={`${id}-e`}>
              <Select id={`${id}-e`} name="every" defaultValue={nearestChoice(prefs.spokenEveryM, choices)}>
                {choices.map((c) => <option key={c.m} value={c.m}>{c.label}</option>)}
              </Select>
            </Field>
          </fieldset>
        )}
        <Check name="saver" label="Battery saver: read my position less often while tracking" on={prefs.batterySaver} />
        <ZoneField zoneM={prefs.zone?.m ?? null} units={units} />
      </div>
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
