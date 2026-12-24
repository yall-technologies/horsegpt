"use client";
import { useId, useState } from "react";
import { useSubmit } from "./use-submit";
import { logShotAction } from "@/app/(app)/health/meds-actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { COGGINS_STATE_NOTE, CORE, RISK_BASED } from "@/lib/vaccines";

type Horse = { id: string; name: string };
export type ShotKind = "vaccine" | "deworm" | "fecal_count" | "coggins";
const LABEL: Record<ShotKind, string> = { vaccine: "Vaccine", deworm: "Deworming", fecal_count: "Fecal egg count", coggins: "Coggins test" };

/** Log a vaccine, deworming, fecal egg count or Coggins for one or many horses. The next due date is worked out and put on the calendar. */
export function LogShotForm({ horses, today, defaultHorse, defaultKind = "vaccine" }: { horses: Horse[]; today: string; defaultHorse?: string; defaultKind?: ShotKind }) {
  const { result, pending, onSubmit } = useSubmit((fd) => logShotAction(null, fd));
  const id = useId();
  const [kind, setKind] = useState<ShotKind>(defaultKind);
  const [picked, setPicked] = useState<string[]>(defaultHorse ? [defaultHorse] : []);
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Log a vaccine, deworming, egg count or Coggins">
      <Field label="What are you logging" htmlFor={`${id}-kind`}>
        <Select id={`${id}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value as ShotKind)}>
          {(Object.keys(LABEL) as ShotKind[]).map((k) => <option key={k} value={k}>{LABEL[k]}</option>)}
        </Select>
      </Field>
      <fieldset className="grid gap-2 rounded-[12px] border border-line p-3">
        <legend className="px-1 font-semibold">Which horses</legend>
        <div className="flex flex-wrap gap-2">
          {horses.map((h) => (
            <label key={h.id} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-3 text-[16px]">
              <input type="checkbox" name="horse" value={h.id} className="h-5 w-5" checked={picked.includes(h.id)}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, h.id] : p.filter((x) => x !== h.id)))} />{h.name}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Day it was done" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required /></Field>
      {kind === "vaccine" && (
        <fieldset className="grid gap-2 rounded-[12px] border border-line p-3">
          <legend className="px-1 font-semibold">Which vaccines were in it</legend>
          <p className="text-[15px] text-muted">A combination shot covers several: tick each one.</p>
          <p className="font-semibold">Core (AAEP)</p>
          <div className="flex flex-wrap gap-2">{CORE.map((v) => <Tick key={v.key} k={v.key} name={v.name} />)}</div>
          <p className="mt-1 font-semibold">Risk-based (your vet decides)</p>
          <div className="flex flex-wrap gap-2">{RISK_BASED.map((v) => <Tick key={v.key} k={v.key} name={v.name} />)}</div>
        </fieldset>
      )}
      {kind === "fecal_count" && (
        <Field label="Eggs per gram (EPG)" htmlFor={`${id}-epg`} hint="From the lab report. Use 0 if no eggs were found."><TextInput id={`${id}-epg`} name="epg" inputMode="numeric" required autoComplete="off" aria-describedby={`${id}-epg-hint`} /></Field>
      )}
      {(kind === "vaccine" || kind === "deworm") && (
        <Field label={kind === "vaccine" ? "Product name (optional)" : "Dewormer used"} htmlFor={`${id}-product`} hint={kind === "deworm" ? "For example Quest Plus, Zimecterin Gold" : "For example Fluvac Innovator"}>
          <TextInput id={`${id}-product`} name="product" maxLength={120} autoComplete="off" aria-describedby={`${id}-product-hint`} />
        </Field>
      )}
      {kind === "vaccine" && <Field label="Lot number (optional)" htmlFor={`${id}-lot`}><TextInput id={`${id}-lot`} name="lot" maxLength={60} autoComplete="off" /></Field>}
      {kind === "coggins" && (
        <Field label="Result" htmlFor={`${id}-result`}>
          <Select id={`${id}-result`} name="result" defaultValue="" required>
            <option value="" disabled>Pick the result</option>
            <option value="negative">Negative</option><option value="positive">Positive</option><option value="pending">Pending</option>
          </Select>
        </Field>
      )}
      <Field label="Who did it (optional)" htmlFor={`${id}-by`}><TextInput id={`${id}-by`} name="givenBy" maxLength={80} autoComplete="off" /></Field>
      <Field label="Notes (optional)" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={500} rows={2} /></Field>
      {kind === "coggins" && <p className="long-text rounded-[12px] border border-gold-line bg-gold-soft p-3">{COGGINS_STATE_NOTE} A negative test gets a reminder 12 months from the test day.</p>}
      <div><Button type="submit" variant="primary" disabled={pending || picked.length === 0}>{pending ? "Saving..." : `Save ${LABEL[kind].toLowerCase()}`}</Button></div>
      <Note r={result} />
    </form>
  );
}

function Tick({ k, name }: { k: string; name: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-3 text-[16px]">
      <input type="checkbox" name="vaccine" value={k} className="h-5 w-5" />{name}
    </label>
  );
}
