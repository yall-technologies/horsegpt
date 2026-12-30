"use client";
import { useActionState, useId, useState } from "react";
import { addRecordAction, type FormResult } from "@/app/(app)/care/actions";
import { Button } from "@core/ui/button";
import type { AreaSlug } from "@/lib/areas";
import type { CareKind } from "@/lib/care-kinds";
import { VITALS, outOfRange, usualWords, vitalProblem, type VitalKey } from "@/lib/vitals-form";
import type { VitalRanges } from "@/lib/vitals-spec";
import { NotesBox, OnlyMeBox, RecordBoxes, type BodySpot } from "@features/horse-health";
import { Field, FormNote, Select, TextInput } from "./fields";
import { HorseOptions } from "@/components/horses/horse-options";

export type HorseOption = { id: string; name: string };

const NEXT_UNITS: Record<string, string> = { d: "days", w: "weeks", m: "months" };
const NEXT_CHOICES = ["4w", "5w", "6w", "8w", "3m", "6m", "12m"];

// Log something that already happened, straight from a form (no chat needed).
export function AddRecordForm({ horses, kinds, area, defaultHorse, defaultKind, today, spots, ranges, onDone }: {
  horses: HorseOption[]; kinds: CareKind[]; area: AreaSlug; defaultHorse?: string | null; defaultKind?: string | null; today: string; spots?: BodySpot[]; ranges?: VitalRanges; onDone?: (message: string) => void;
}) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    let r: FormResult;
    try { r = await addRecordAction(prev, fd); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again when you're back online." }; }
    if (r?.ok && !r.warn) onDone?.(r.message); // a warning stays on the form: closing it for a short message at the top would hide it
    return r;
  }, null);
  const first = kinds.find((k) => k.key === defaultKind) ?? kinds[0];
  const [kindKey, setKindKey] = useState(first?.key ?? "note");
  const kind = kinds.find((k) => k.key === kindKey) ?? first;
  const id = useId();
  const [vit, setVit] = useState<Partial<Record<VitalKey, string>>>({});
  const isVitals = kind?.key === "vitals";
  const off = isVitals ? outOfRange(vit, ranges) : [];
  const unclear = isVitals && VITALS.some((v) => vitalProblem(v.key, vit[v.key]));
  const suggested = kind?.nextDays ? `${kind.nextDays}d` : kind?.nextWeeks ? `${kind.nextWeeks}w` : kind?.nextMonths ? `${kind.nextMonths}m` : "";
  const nextWords = (v: string) => `In ${parseInt(v)} ${NEXT_UNITS[v.slice(-1)] ?? "months"}`;
  const choices = NEXT_CHOICES.includes(suggested) || !suggested ? NEXT_CHOICES : [suggested, ...NEXT_CHOICES];

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="area" value={area} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Horse" htmlFor={`${id}-horse`}>
          <Select id={`${id}-horse`} name="horse" defaultValue={defaultHorse ?? horses[0]?.id ?? ""}>
            <HorseOptions horses={horses} />
            <option value="">All horses or the whole barn</option>
          </Select>
        </Field>
        <Field label="What happened" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" value={kindKey} onChange={(e) => setKindKey(e.target.value)}>
            {kinds.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </Select>
        </Field>
        <Field label="Date" htmlFor={`${id}-date`}>
          <TextInput id={`${id}-date`} name="date" type="date" required defaultValue={today} max={today} />
        </Field>
        {isVitals && VITALS.map((v) => (
          <Field key={v.key} label={v.label} hint={usualWords(v.key, ranges)} htmlFor={`${id}-v-${v.key}`}>
            <TextInput id={`${id}-v-${v.key}`} name={`v_${v.key}`} inputMode="decimal" maxLength={14} autoComplete="off" aria-describedby={`${id}-v-${v.key}-hint`}
              aria-invalid={vitalProblem(v.key, vit[v.key]) ? true : undefined} value={vit[v.key] ?? ""} onChange={(e) => setVit((p) => ({ ...p, [v.key]: e.target.value }))} />
            {vitalProblem(v.key, vit[v.key]) && <p role="alert" className="text-[15px] font-semibold text-error">{vitalProblem(v.key, vit[v.key])}</p>}
          </Field>
        ))}
        <RecordBoxes key={kindKey} kind={kind ?? null} spots={spots ?? []} id={id} skip={isVitals ? ["result"] : []} />
        <Field label="Cost (optional)" htmlFor={`${id}-cost`} hint="In dollars. Only you and people you let see money can see it.">
          <TextInput id={`${id}-cost`} name="cost" inputMode="decimal" maxLength={12} aria-describedby={`${id}-cost-hint`} />
        </Field>
        <Field label="Next one due" htmlFor={`${id}-next`} hint="Puts it on the calendar with a reminder.">
          <Select key={kindKey} id={`${id}-next`} name="next" defaultValue={suggested} aria-describedby={`${id}-next-hint`}>
            <option value="">Not needed</option>
            {choices.map((v) => <option key={v} value={v}>{nextWords(v)}{v === suggested ? " (usual)" : ""}</option>)}
          </Select>
        </Field>
      </div>
      {off.length > 0 && (
        <p role="status" className="notice">
          Outside the normal range for an adult horse: {off.map((o) => `${o.label.replace(/ \(.*/, "").toLowerCase()} ${o.value}`).join(", ")}. It will still be saved. Call your vet if the horse seems off.
        </p>
      )}
      <NotesBox id={id} />
      <OnlyMeBox />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" icon="check" disabled={pending || unclear}>{pending ? "Saving…" : "Save record"}</Button>
      </div>
      <FormNote result={result} />
    </form>
  );
}
