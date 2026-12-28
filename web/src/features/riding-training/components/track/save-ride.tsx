"use client";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { Field, FormNote, Select, TextArea } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { Button } from "@core/ui/button";
import { NOTES_CHARS } from "../../config/limits";
import { saveTrackedRideAction } from "../../actions/tracked-ride";
import type { FormResult } from "../../data/action-shared";
import type { DayType } from "../../data/log-options";
import { clock, distWords, speedWords, type RideStats, type Units } from "../../domain/ride-core";
import type { Visibility } from "../../domain/ride-rules";
import { ridesToSave, toSend } from "../../domain/send-ride";
import { elapsedMs, type Tracked } from "../../domain/tracker-state";
import { RideExtras } from "../ride/billing-fields";
import { DayTypeField } from "../ride/day-type-field";
import { HowPicker } from "../ride/how-picker";
import { VisibilitySelect } from "../ride/visibility-select";
import { Discard } from "./discard";
import type { Horse } from "./horse-pick";

const KEPT = "No signal, so the ride isn't saved yet. It's kept on this phone: tap Save again when you're back online.";
export type SaveChoices = { dayTypes: DayType[]; visibility: Visibility };

/** The finished ride: check the horse, say how it went, save. Several horses save as a ride each. */
export function SaveRide({ ride, stats, horses, units, choices, onSaved, onDiscard }: {
  ride: Tracked; stats: RideStats; horses: Horse[]; units: Units; choices: SaveChoices; onSaved: () => void; onDiscard: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const legs = useMemo(() => ridesToSave(ride), [ride]);
  const [main, setMain] = useState<string[]>(() => legs.map((l) => l.horses[0] ?? ""));
  const [day, setDay] = useState(ride.routeId ? "trail" : "ride");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<FormResult>(null);
  const name = (h: string) => horses.find((x) => x.id === h)?.name ?? "";

  const save = async (f: FormData) => {
    setSaving(true);
    const sent = legs.map((l, i) => ({ ...l, horses: [...new Set([main[i] ?? "", ...l.horses.slice(1)])].filter(Boolean) }));
    let r: FormResult;
    try { r = await saveTrackedRideAction(toSend(ride, sent), f); } catch { r = { ok: false, message: KEPT }; }
    setSaving(false);
    setResult(r);
    if (!r?.ok) return;
    onSaved();
    router.push(sent.length > 1 ? "/ride" : `/ride/${r.id}?saved=1`);
  };

  return (
    <form action={save} className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
      <h2>Save this ride</h2>
      <p className="text-muted">{clock(elapsedMs(ride, ride.startedAt))} riding · {distWords(stats.distanceM, units)} · top speed {speedWords(stats.maxMps, units)}</p>
      {legs.length > 1 && <p>You rode more than one horse, so this saves as {legs.length} rides.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {legs.map((l, i) => (
          <Field key={i} label={legs.length > 1 ? `Horse for ride ${i + 1} (${clock(l.activeMs)})` : "Main horse"} htmlFor={`${id}-horse-${i}`}>
            <Select id={`${id}-horse-${i}`} value={main[i] ?? ""} onChange={(e) => setMain(main.map((m, n) => (n === i ? e.target.value : m)))}>
              <option value="">No horse picked</option>
              <HorseOptions horses={horses} />
            </Select>
            {l.horses.length > 1 && <p className="text-[15px] text-muted">Came along, saved as rides too: {l.horses.slice(1).map(name).filter(Boolean).join(", ")}</p>}
          </Field>
        ))}
      </div>
      {main.some((m) => !m) && horses.length > 0 && <p className="text-[15px] text-muted">A ride with no horse waits on My day until you pick one.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <DayTypeField id={`${id}-day`} dayTypes={choices.dayTypes} value={day} onChange={setDay} />
        <VisibilitySelect id={`${id}-see`} current={choices.visibility} />
      </div>
      <HowPicker />
      <RideExtras />
      <Field label="Notes (optional)" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={NOTES_CHARS} /></Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" icon="check" disabled={saving}>{saving ? "Saving…" : "Save ride"}</Button>
        <Discard what="ride" onDiscard={onDiscard} />
      </div>
      <FormNote result={result} />
    </form>
  );
}
