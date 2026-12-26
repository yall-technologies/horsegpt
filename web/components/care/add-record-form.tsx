"use client";
import { useActionState, useId, useState } from "react";
import { addRecordAction, type FormResult } from "@/app/(app)/care/actions";
import { Button } from "@core/ui/button";
import type { AreaSlug } from "@/lib/areas";
import type { CareKind } from "@/lib/care-kinds";
import { VITALS, outOfRange, type VitalKey } from "@/lib/vitals-form";
import { Field, FormNote, Select, TextArea, TextInput } from "./fields";
import { HorseOptions } from "@/components/horses/horse-options";

export type HorseOption = { id: string; name: string };

const LABELS = {
  product: ["Product or name", "For example: West Nile, Adequan, Purina Strategy"],
  lot: ["Lot number", "On the vaccine box or the vet's bill"],
  givenBy: ["Who did it", "Your vet, farrier or you. Business name is fine."],
  dose: ["Dose and how often", "For example: 5 ml every 4 days"],
  amount: ["How much", "For example: 2 flakes, 1 lb, free choice"],
  result: ["Result", "For example: negative, 250 eggs per gram, 1,150 lb"],
  findings: ["Notes", "What was found or done"],
  until: ["Until", "Last day, if there is one"],
} as const;

// Log something that already happened, straight from a form (no chat needed).
export function AddRecordForm({ horses, kinds, area, defaultHorse, defaultKind, today, onDone }: {
  horses: HorseOption[]; kinds: CareKind[]; area: AreaSlug; defaultHorse?: string | null; defaultKind?: string | null; today: string; onDone?: (message: string) => void;
}) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    let r: FormResult;
    try { r = await addRecordAction(prev, fd); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again when you're back online." }; }
    if (r?.ok) onDone?.(r.message);
    return r;
  }, null);
  const first = kinds.find((k) => k.key === defaultKind) ?? kinds[0];
  const [kindKey, setKindKey] = useState(first?.key ?? "note");
  const kind = kinds.find((k) => k.key === kindKey) ?? first;
  const id = useId();
  const [vit, setVit] = useState<Partial<Record<VitalKey, string>>>({});
  const isVitals = kind?.key === "vitals";
  const off = isVitals ? outOfRange(vit) : [];
  const suggested = kind?.nextWeeks ? `${kind.nextWeeks}w` : kind?.nextMonths ? `${kind.nextMonths}m` : "";
  const nextWords = (v: string) => (v.endsWith("w") ? `In ${parseInt(v)} weeks` : `In ${parseInt(v)} months`);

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
          <Field key={v.key} label={v.label} hint={v.hint} htmlFor={`${id}-v-${v.key}`}>
            <TextInput id={`${id}-v-${v.key}`} name={`v_${v.key}`} inputMode="decimal" maxLength={7} autoComplete="off" aria-describedby={`${id}-v-${v.key}-hint`}
              value={vit[v.key] ?? ""} onChange={(e) => setVit((p) => ({ ...p, [v.key]: e.target.value }))} />
          </Field>
        ))}
        {(kind?.fields ?? []).filter((f) => f !== "findings" && !(isVitals && f === "result")).map((f) => (
          <Field key={f} label={LABELS[f][0]} hint={LABELS[f][1]} htmlFor={`${id}-${f}`}>
            <TextInput id={`${id}-${f}`} name={f} type={f === "until" ? "date" : "text"} maxLength={200} aria-describedby={`${id}-${f}-hint`}
              autoComplete="off" />
          </Field>
        ))}
        <Field label="Cost (optional)" htmlFor={`${id}-cost`} hint="In dollars. Only you and people you let see money can see it.">
          <TextInput id={`${id}-cost`} name="cost" inputMode="decimal" maxLength={12} aria-describedby={`${id}-cost-hint`} />
        </Field>
        <Field label="Next one due" htmlFor={`${id}-next`} hint="Puts it on the calendar with a reminder.">
          <Select key={kindKey} id={`${id}-next`} name="next" defaultValue={suggested} aria-describedby={`${id}-next-hint`}>
            <option value="">Not needed</option>
            {["4w", "5w", "6w", "8w", "3m", "6m", "12m"].map((v) => <option key={v} value={v}>{nextWords(v)}{v === suggested ? " (usual)" : ""}</option>)}
          </Select>
        </Field>
      </div>
      {off.length > 0 && (
        <p role="status" className="notice">
          Outside the normal range for an adult horse: {off.map((o) => `${o.label.replace(/ \(.*/, "").toLowerCase()} ${o.value}`).join(", ")}. It will still be saved. Call your vet if the horse seems off.
        </p>
      )}
      <Field label={LABELS.findings[0]} hint={LABELS.findings[1]} htmlFor={`${id}-findings`}>
        <TextArea id={`${id}-findings`} name="findings" maxLength={2000} aria-describedby={`${id}-findings-hint`} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : "Save record"}</Button>
      </div>
      <FormNote result={result} />
    </form>
  );
}
