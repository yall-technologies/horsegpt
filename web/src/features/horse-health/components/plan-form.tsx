"use client";
import { useId, useState } from "react";
import { useSubmit } from "@/components/health/use-submit";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { FOLLOW_VET, templateByKey, templateDefaults, type MedTemplate } from "@/lib/med-templates";
import { Button } from "@core/ui/button";
import { startMedicineAction } from "../actions/start-medicine";
import { labelSourcesOf } from "../domain/lists";
import { DOSES_MAX, EVERY_MAX, type Stage } from "../domain/stages";
import { DoseTimes } from "./dose-times";
import { HorseTicks } from "./horse-ticks";
import { PlanStages, type StageBoxes } from "./plan-stages";

const toStage = (s: StageBoxes): Stage => ({ dose: Number(s.dose) || null, doses: Number(s.doses), everyHours: Number(s.every) });
const ROUTES = [["", "Not sure"], ["oral", "By mouth"], ["im", "Shot in the muscle"], ["iv", "Into the vein"], ["sq", "Under the skin"], ["topical", "On the skin"], ["joint", "Into a joint"], ["eye", "In the eye"], ["other", "Other"]] as const;

/** Start a medicine: fill in from a label or by hand, for one or many horses, in one step or several, and see every dose before saving. */
export function PlanForm({ horses, defaultHorseId, today, medicines, stagesMax }: { horses: { id: string; name: string }[]; defaultHorseId?: string; today: string; medicines: MedTemplate[]; stagesMax: number }) {
  const id = useId();
  const [v, setV] = useState({ drug: "", dose: "", unit: "", route: "", doses: "7", every: "24", date: today, time: "07:00", notes: "" });
  const [tpl, setTpl] = useState("");
  const [later, setLater] = useState<StageBoxes[]>([]);
  const [picked, setPicked] = useState<string[]>(defaultHorseId ? [defaultHorseId] : []);
  // A warning is about the answers it was given for. Change the medicine, a horse or a time and the check runs again.
  const answers = JSON.stringify([v, later, picked]);
  const [askedFor, setAskedFor] = useState("");
  const { result, pending, onSubmit } = useSubmit(async (fd) => { const r = await startMedicineAction(null, fd); setAskedFor(r?.ask ? answers : ""); return r; });
  const asking = Boolean(result?.ask) && askedFor === answers;
  const box = (k: keyof typeof v) => ({ id: `${id}-${k}`, name: k, value: v[k], onChange: (e: { target: { value: string } }) => setV((o) => ({ ...o, [k]: e.target.value })) });
  const t = templateByKey(tpl, medicines);
  const pick = (key: string) => { setTpl(key); const x = templateByKey(key, medicines); if (x) setV((o) => ({ ...o, ...templateDefaults(x) })); };
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Start a medication plan">
      <Field label="Start from a named series (optional)" htmlFor={`${id}-tpl`} hint="Fills in the boxes from the product label. You can change anything.">
        <Select id={`${id}-tpl`} value={tpl} aria-describedby={`${id}-tpl-hint`} onChange={(e) => pick(e.target.value)}>
          <option value="">No, I will fill it in</option>{medicines.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
        </Select>
      </Field>
      {t && (
        <div className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3">
          <p className="long-text">{t.label}</p>{t.warning && <p className="long-text font-semibold">{t.warning}</p>}<p className="long-text">{FOLLOW_VET}</p>
          <p className="text-[15px] text-muted">Label source: {labelSourcesOf(t).map((s, i) => <span key={s.label}>{i > 0 && "; "}{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a> : s.label}</span>)}</p>
        </div>
      )}
      <HorseTicks horses={horses} picked={picked} onChange={setPicked} note="Each horse gets its own plan and its own tick list." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Medicine" htmlFor={`${id}-drug`} className="sm:col-span-2"><TextInput {...box("drug")} required maxLength={120} autoComplete="off" /></Field>
        <Field label="Amount per dose" htmlFor={`${id}-dose`} hint="Optional"><TextInput {...box("dose")} inputMode="decimal" autoComplete="off" aria-describedby={`${id}-dose-hint`} /></Field>
        <Field label="Unit" htmlFor={`${id}-unit`} hint="For example g, ml, tablet"><TextInput {...box("unit")} maxLength={20} autoComplete="off" aria-describedby={`${id}-unit-hint`} /></Field>
        <Field label="How" htmlFor={`${id}-route`}><Select {...box("route")}>{ROUTES.map(([k, words]) => <option key={k} value={k}>{words}</option>)}</Select></Field>
        <Field label="Number of doses" htmlFor={`${id}-doses`}><TextInput {...box("doses")} type="number" min={1} max={DOSES_MAX} required /></Field>
        <Field label="Hours apart" htmlFor={`${id}-every`} hint="12 is twice a day, 24 once a day, 96 every 4 days"><TextInput {...box("every")} type="number" min={1} max={EVERY_MAX} required aria-describedby={`${id}-every-hint`} /></Field>
        <Field label="First dose: day" htmlFor={`${id}-date`}><TextInput {...box("date")} type="date" required /></Field>
        <Field label="First dose: time" htmlFor={`${id}-time`}><TextInput {...box("time")} type="time" required /></Field>
        <Field label="Remind me" htmlFor={`${id}-remind`}>
          <Select id={`${id}-remind`} name="remind" defaultValue="0"><option value="">No reminder</option><option value="0">At dose time</option><option value="15">15 minutes before</option><option value="60">1 hour before</option></Select>
        </Field>
        <Field label="Doses on hand (optional)" htmlFor={`${id}-hand`} hint="We say when it's time for a refill."><TextInput id={`${id}-hand`} name="on_hand" inputMode="numeric" autoComplete="off" aria-describedby={`${id}-hand-hint`} /></Field>
      </div>
      {stagesMax > 1 && <PlanStages stages={later} unit={v.unit} most={stagesMax} onChange={setLater} />}
      <DoseTimes first={v} stages={[v, ...later].map(toStage)} unit={v.unit} />
      <Field label="Notes" htmlFor={`${id}-notes`} hint="With food, rest days, what your vet said"><TextArea {...box("notes")} maxLength={1000} aria-describedby={`${id}-notes-hint`} /></Field>
      <Note r={result?.ask && !asking ? null : result} />
      <div className="flex flex-wrap gap-2">
        {asking ? <Button type="submit" name="sure" value="1" variant="danger" disabled={pending}>{pending ? "Starting..." : "I've checked. Start it anyway"}</Button>
          : <Button type="submit" variant="primary" disabled={pending || picked.length === 0}>{pending ? "Starting..." : picked.length > 1 ? `Start plan for ${picked.length} horses` : "Start plan"}</Button>}
      </div>
    </form>
  );
}
