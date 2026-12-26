"use client";
import { useId, useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { useSubmit } from "@/components/health/use-submit";
import { Note } from "@/components/riding/dialog";
import { COGGINS_STATE_NOTE, type Vaccine } from "@/lib/vaccines";
import { Button } from "@core/ui/button";
import { logShotAction } from "../actions/log-shot";
import { COGGINS_RESULTS } from "@/lib/care-fields";
import { SHOT_KINDS, type ShotKind } from "../domain/shot-entry";
import { HorseTicks } from "./horse-ticks";
import { VaccineTicks } from "./vaccine-ticks";

/** Log a vaccine, deworming, fecal egg count or Coggins for one or many horses. The next due date is worked out and put on the calendar. */
export function ShotForm({ horses, today, vaccines, cogginsMonths }: { horses: { id: string; name: string }[]; today: string; vaccines: Vaccine[]; cogginsMonths: number }) {
  const { result, pending, onSubmit } = useSubmit((fd) => logShotAction(null, fd));
  const id = useId();
  const [kind, setKind] = useState<ShotKind>("vaccine");
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Log a vaccine, deworming, egg count or Coggins">
      <Field label="What are you logging" htmlFor={`${id}-kind`}>
        <Select id={`${id}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value as ShotKind)}>
          {(Object.keys(SHOT_KINDS) as ShotKind[]).map((k) => <option key={k} value={k}>{SHOT_KINDS[k]}</option>)}
        </Select>
      </Field>
      <HorseTicks horses={horses} picked={picked} onChange={setPicked} />
      <Field label="Day it was done" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required /></Field>
      {kind === "vaccine" && <VaccineTicks vaccines={vaccines} />}
      {kind === "fecal_count" && <Field label="Eggs per gram (EPG)" htmlFor={`${id}-epg`} hint="From the lab report. Use 0 if no eggs were found."><TextInput id={`${id}-epg`} name="epg" inputMode="numeric" required autoComplete="off" aria-describedby={`${id}-epg-hint`} /></Field>}
      {kind === "coggins" && (
        <Field label="What the lab said" htmlFor={`${id}-result`}><Select id={`${id}-result`} name="result" required defaultValue=""><option value="" disabled>Pick what the paper says</option>{COGGINS_RESULTS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
      )}
      {(kind === "vaccine" || kind === "deworm") && (
        <Field label={kind === "vaccine" ? "Product name (optional)" : "Dewormer used"} htmlFor={`${id}-product`} hint={kind === "deworm" ? "For example Quest Plus, Zimecterin Gold" : "For example Fluvac Innovator"}>
          <TextInput id={`${id}-product`} name="product" maxLength={120} autoComplete="off" aria-describedby={`${id}-product-hint`} />
        </Field>
      )}
      {kind === "vaccine" && <Field label="Lot number (optional)" htmlFor={`${id}-lot`}><TextInput id={`${id}-lot`} name="lot" maxLength={60} autoComplete="off" /></Field>}
      <Field label="Who did it (optional)" htmlFor={`${id}-by`}><TextInput id={`${id}-by`} name="givenBy" maxLength={80} autoComplete="off" /></Field>
      <Field label="Notes (optional)" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={500} rows={2} /></Field>
      {kind === "coggins" && <p className="long-text rounded-[12px] border border-gold-line bg-gold-soft p-3">{COGGINS_STATE_NOTE} The reminder is set for {cogginsMonths} months from the test day.</p>}
      <div><Button type="submit" variant="primary" disabled={pending || picked.length === 0}>{pending ? "Saving..." : `Save ${SHOT_KINDS[kind].toLowerCase()}`}</Button></div>
      <Note r={result} />
    </form>
  );
}
