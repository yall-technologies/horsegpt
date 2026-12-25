"use client";
import { useId, useMemo, useState, useTransition } from "react";
import { useSubmit } from "./use-submit";
import { deletePlanAction, tickDoseAction, type ActionResult } from "@/app/(app)/health/actions";
import { saveDose } from "./save-dose";
import { useWaitingDoses } from "./use-waiting-doses";
import { startMedicineAction } from "@/app/(app)/health/meds-actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { doseTimes } from "@/lib/med-schedule";
import { FOLLOW_VET, MED_TEMPLATES, SOURCES, templateByKey, templateDefaults } from "@/lib/med-templates";
import { WITHDRAWAL_WARNING } from "@/lib/withdrawal";

export type DoseView = { originalAt: string; label: string; status: "open" | "done" | "skipped"; no: number; missed: boolean; by: string | null; givenAt: string | null; note: string | null };
export type PlanView = {
  id: string; horseId: string; horseName: string; drug: string; how: string; eventId: string | null; notes: string | null; dose: number | null; unit: string | null;
  doses: DoseView[]; total: number; given: number; missed: number; finished: boolean; next: { no: number; label: string }[];
  clearance: { message: string; clear: boolean; daysLeft: number }; stockName: string | null;
};
type HorseOpt = { id: string; name: string };

/** Start a medicine plan: pick a named series to fill the boxes, pick one or many horses, see the dose times before saving. */
export function PlanForm({ horses, defaultHorseId, today }: { horses: HorseOpt[]; defaultHorseId?: string; today: string }) {
  const { result, pending, onSubmit } = useSubmit((fd) => startMedicineAction(null, fd));
  const id = useId();
  const [v, setV] = useState({ drug: "", dose: "", unit: "", route: "", doses: "7", every: "24", date: today, time: "07:00", notes: "" });
  const [tpl, setTpl] = useState("");
  const [picked, setPicked] = useState<string[]>(defaultHorseId ? [defaultHorseId] : []);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((o) => ({ ...o, [k]: e.target.value }));
  const t = templateByKey(tpl);
  const times = useMemo(() => {
    const d = new Date(`${v.date}T${v.time || "07:00"}`);
    return Number.isNaN(+d) ? [] : doseTimes(d.toISOString(), Number(v.every), Number(v.doses));
  }, [v.date, v.time, v.every, v.doses]);
  const fmt = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Start a medication plan">
      <Field label="Start from a named series (optional)" htmlFor={`${id}-tpl`} hint="Fills in the boxes from the product label. You can change anything.">
        <Select id={`${id}-tpl`} value={tpl} aria-describedby={`${id}-tpl-hint`} onChange={(e) => {
          setTpl(e.target.value);
          const x = templateByKey(e.target.value);
          if (x) setV((o) => ({ ...o, ...templateDefaults(x) }));
        }}>
          <option value="">No, I will fill it in</option>
          {MED_TEMPLATES.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
        </Select>
      </Field>
      {t && (
        <div className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3">
          <p className="long-text">{t.label}</p>
          {t.warning && <p className="long-text font-semibold">{t.warning}</p>}
          <p className="long-text">{FOLLOW_VET}</p>
          <p className="text-[15px] text-muted">Label source: {t.sources.map((sid, i) => { const s = SOURCES.find((x) => x.id === sid)!; return <span key={sid}>{i > 0 && "; "}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></span>; })}</p>
        </div>
      )}
      <fieldset className="grid gap-2 rounded-[12px] border border-line p-3">
        <legend className="px-1 font-semibold">Which horses</legend>
        <div className="flex flex-wrap gap-2">
          {horses.map((h) => (
            <label key={h.id} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-3 text-[16px]">
              <input type="checkbox" name="horse" value={h.id} checked={picked.includes(h.id)} className="h-5 w-5"
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, h.id] : p.filter((x) => x !== h.id)))} />{h.name}
            </label>
          ))}
        </div>
        <p className="text-[15px] text-muted">Each horse gets its own plan and its own tick list.</p>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Medicine" htmlFor={`${id}-drug`} className="sm:col-span-2"><TextInput id={`${id}-drug`} name="drug" required maxLength={120} autoComplete="off" value={v.drug} onChange={set("drug")} /></Field>
        <Field label="Amount per dose" htmlFor={`${id}-dose`} hint="Optional"><TextInput id={`${id}-dose`} name="dose" inputMode="decimal" autoComplete="off" value={v.dose} onChange={set("dose")} aria-describedby={`${id}-dose-hint`} /></Field>
        <Field label="Unit" htmlFor={`${id}-unit`} hint="For example g, ml, tablet"><TextInput id={`${id}-unit`} name="unit" maxLength={20} autoComplete="off" value={v.unit} onChange={set("unit")} aria-describedby={`${id}-unit-hint`} /></Field>
        <Field label="How" htmlFor={`${id}-route`}>
          <Select id={`${id}-route`} name="route" value={v.route} onChange={set("route")}>
            <option value="">Not sure</option><option value="oral">By mouth</option><option value="im">Shot in the muscle</option><option value="iv">Into the vein</option>
            <option value="sq">Under the skin</option><option value="topical">On the skin</option><option value="joint">Into a joint</option><option value="eye">In the eye</option><option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Number of doses" htmlFor={`${id}-doses`}><TextInput id={`${id}-doses`} name="doses" type="number" min={1} max={1000} required value={v.doses} onChange={set("doses")} /></Field>
        <Field label="Hours apart" htmlFor={`${id}-every`} hint="12 is twice a day, 24 once a day, 96 every 4 days"><TextInput id={`${id}-every`} name="every" type="number" min={1} max={720} required value={v.every} onChange={set("every")} aria-describedby={`${id}-every-hint`} /></Field>
        <Field label="First dose: day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" required value={v.date} onChange={set("date")} /></Field>
        <Field label="First dose: time" htmlFor={`${id}-time`}><TextInput id={`${id}-time`} name="time" type="time" required value={v.time} onChange={set("time")} /></Field>
        <Field label="Remind me" htmlFor={`${id}-remind`}>
          <Select id={`${id}-remind`} name="remind" defaultValue="0"><option value="">No reminder</option><option value="0">At dose time</option><option value="15">15 minutes before</option><option value="60">1 hour before</option></Select>
        </Field>
      </div>
      {times.length > 0 && (
        <div className="rounded-[12px] border border-line bg-side p-3">
          <p className="font-semibold">Doses will be on:</p>
          <ol className="mt-1 grid gap-0.5 text-[16px]">
            {times.slice(0, 8).map((x, i) => <li key={x} className="num">{i + 1}. {fmt(x)}</li>)}
            {times.length > 8 && <li className="text-muted">...and {times.length - 8} more, the last on {fmt((times[times.length - 1] ?? ""))}</li>}
          </ol>
        </div>
      )}
      <Field label="Notes" htmlFor={`${id}-notes`} hint="With food, rest days, what your vet said"><TextArea id={`${id}-notes`} name="notes" maxLength={1000} value={v.notes} onChange={set("notes")} aria-describedby={`${id}-notes-hint`} /></Field>
      <div><Button type="submit" variant="primary" disabled={pending || picked.length === 0}>{pending ? "Starting..." : picked.length > 1 ? `Start plan for ${picked.length} horses` : "Start plan"}</Button></div>
      <Note r={result} />
    </form>
  );
}

/** Plans with their doses: next 3, missed flag, give with who, time and note, skip, and the competition clearance line. */
export function Plans({ plans, showHorse, myName }: { plans: PlanView[]; showHorse?: boolean; myName?: string | null }) {
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  const [giving, setGiving] = useState<string | null>(null);
  const waiting = new Set(useWaitingDoses().map((j) => `${j.dose.eventId}:${j.dose.originalAt}`));
  const [form, setForm] = useState({ by: myName ?? "", at: "", note: "", stock: true });
  const run = (fn: () => Promise<ActionResult>) => start(async () => { try { setResult(await fn()); } catch { setResult({ ok: false, message: "No signal. Nothing changed: try again." }); } });
  const localNow = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  return (
    <div className="grid gap-4">
      <ul className="grid gap-4">
        {plans.map((p) => {
          const left = p.total - p.given;
          return (
            <li key={p.id} className="rounded-[16px] border border-line bg-card p-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="long-text text-[18px]">{p.drug}{showHorse && <span className="font-normal text-muted"> for {p.horseName}</span>}</h3>
                  <p className="text-muted long-text">{p.how}</p>
                  {p.notes && <p className="long-text mt-1 text-[15.5px]">{p.notes}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.missed > 0 && <Badge tone="danger">{p.missed} missed</Badge>}
                  <Badge tone={left <= 0 ? "ok" : "teal"}>{p.given} of {p.total} given</Badge>
                </div>
              </div>
              {p.next.length > 0 && (
                <p className="num mt-3 rounded-[10px] bg-side p-3 text-[16px]"><span className="font-semibold">Next {p.next.length === 1 ? "dose" : `${p.next.length} doses`}: </span>{p.next.map((n) => `#${n.no} ${n.label}`).join("; ")}</p>
              )}
              {p.missed > 0 && <p role="alert" className="mt-2 rounded-[10px] border border-[#E7B8B1] bg-error-soft p-3 font-semibold">A dose is past due. Give it when you can, or skip it. Ask your vet if you are not sure what to do about a missed dose.</p>}
              <p className={`mt-2 rounded-[10px] border p-3 text-[16px] ${p.clearance.daysLeft > 0 ? "border-gold-line bg-gold-soft" : "border-line"}`}>
                <span className="font-semibold">Competition: </span>{p.clearance.message}
              </p>
              <ol className="mt-3 grid gap-2" aria-label={`Doses of ${p.drug}${showHorse ? ` for ${p.horseName}` : ""}`}>
                {p.doses.slice(0, 60).map((d) => {
                  const key = `${p.id}:${d.no}`;
                  return (
                    <li key={d.originalAt} className={`grid gap-2 rounded-[12px] border px-3 py-2 ${d.missed ? "border-error bg-error-soft" : "border-line"}`}>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <span className="num min-w-0 flex-1 text-[16px]">Dose {d.no}: {d.label}{d.missed && <span className="ml-2 font-semibold text-error">Missed</span>}</span>
                        {d.status === "open" && waiting.has(`${p.eventId}:${d.originalAt}`) ? <Badge tone="warn">Given, waiting for signal</Badge> : d.status === "open" ? (
                          <>
                            <Button variant="primary" size="sm" disabled={pending} aria-label={`Given: dose ${d.no} of ${p.drug}`}
                              onClick={() => { setGiving(giving === key ? null : key); setForm({ by: myName ?? "", at: localNow(), note: "", stock: true }); }}>Given</Button>
                            <Button variant="ghost" size="sm" disabled={pending} aria-label={`Skip: dose ${d.no} of ${p.drug}`}
                              onClick={() => run(() => tickDoseAction(p.eventId!, d.originalAt, "skip", p.horseId))}>Skip</Button>
                          </>
                        ) : (
                          <>
                            <Badge tone={d.status === "done" ? "ok" : "neutral"}>{d.status === "done" ? "Given" : "Skipped"}</Badge>
                            {d.status === "skipped" && (
                              <Button variant="ghost" size="sm" disabled={pending} aria-label={`Put back: dose ${d.no} of ${p.drug}`}
                                onClick={() => run(() => tickDoseAction(p.eventId!, d.originalAt, "reopen", p.horseId))}>Put back</Button>
                            )}
                          </>
                        )}
                      </div>
                      {d.status === "done" && (d.by || d.givenAt || d.note) && (
                        <p className="text-[15.5px] text-muted long-text">{[d.by ? `Given by ${d.by}` : null, d.givenAt, d.note].filter(Boolean).join(" · ")}</p>
                      )}
                      {giving === key && (
                        <div className="grid gap-3 rounded-[12px] bg-side p-3">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Who gave it" htmlFor={`${key}-by`}><TextInput id={`${key}-by`} value={form.by} maxLength={60} onChange={(e) => setForm({ ...form, by: e.target.value })} /></Field>
                            <Field label="When" htmlFor={`${key}-at`}><TextInput id={`${key}-at`} type="datetime-local" value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })} /></Field>
                          </div>
                          <Field label="Note (optional)" htmlFor={`${key}-note`} hint="Ate it fine, spit some out, swelling at the site"><TextInput id={`${key}-note`} value={form.note} maxLength={500} onChange={(e) => setForm({ ...form, note: e.target.value })} aria-describedby={`${key}-note-hint`} /></Field>
                          {p.stockName && (
                            <label className="flex min-h-12 items-center gap-2 text-[16px]"><input type="checkbox" className="h-5 w-5" checked={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.checked })} />Take it out of stock ({p.stockName})</label>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <Button variant="primary" disabled={pending} onClick={() => run(async () => {
                              const r = await saveDose({ eventId: p.eventId!, originalAt: d.originalAt, planId: p.id, doseNo: d.no, drug: p.drug, dose: p.dose, unit: p.unit, givenBy: form.by,
                                givenAt: form.at ? new Date(form.at).toISOString() : new Date().toISOString(), note: form.note, takeFromStock: form.stock && !!p.stockName, horseId: p.horseId }, `Dose ${d.no} of ${p.drug} for ${p.horseName}`);
                              if (r.ok) setGiving(null);
                              return r;
                            })}>{pending ? "Saving..." : "Save as given"}</Button>
                            <Button variant="ghost" onClick={() => setGiving(null)}>Cancel</Button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
              {p.doses.length > 60 && <p className="mt-2 text-muted">Showing the first 60 doses.</p>}
              {p.doses.length === 0 && <p className="mt-3 text-muted">The doses didn&apos;t load. Reload the page to try again.</p>}
              <div className="mt-3">
                <Button variant="danger" size="sm" disabled={pending} aria-label={`Remove plan: ${p.drug}`}
                  onClick={() => { if (window.confirm(`Remove the plan for ${p.drug}? Its doses leave the calendar. Doses already ticked stay on the record.`)) run(() => deletePlanAction(p.id, p.horseId)); }}>Remove plan</Button>
              </div>
            </li>
          );
        })}
      </ul>
      <Note r={result} />
    </div>
  );
}

export function WithdrawalNote() {
  return <p className="text-[15.5px] text-muted long-text">{WITHDRAWAL_WARNING}</p>;
}
