"use client";
import { useId, useState, useTransition } from "react";
import { useSubmit } from "./use-submit";
import { deletePlanAction, startPlanAction, tickDoseAction, type ActionResult } from "@/app/(app)/health/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type DoseView = { originalAt: string; label: string; status: "open" | "done" | "skipped"; no: number };
export type PlanView = { id: string; drug: string; how: string; eventId: string | null; doses: DoseView[]; total: number; given: number; notes: string | null };

export function PlanForm({ horseId, today }: { horseId: string; today: string }) {
  const { result, pending, onSubmit } = useSubmit((fd) => startPlanAction(null, fd));
  const id = useId();
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Start a medication plan">
      <input type="hidden" name="horse" value={horseId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Medicine" htmlFor={`${id}-drug`} className="sm:col-span-2"><TextInput id={`${id}-drug`} name="drug" required maxLength={120} autoComplete="off" /></Field>
        <Field label="Amount per dose" htmlFor={`${id}-dose`} hint="Optional"><TextInput id={`${id}-dose`} name="dose" inputMode="decimal" autoComplete="off" aria-describedby={`${id}-dose-hint`} /></Field>
        <Field label="Unit" htmlFor={`${id}-unit`} hint="For example g, ml, tablet"><TextInput id={`${id}-unit`} name="unit" maxLength={20} autoComplete="off" aria-describedby={`${id}-unit-hint`} /></Field>
        <Field label="How" htmlFor={`${id}-route`}>
          <Select id={`${id}-route`} name="route" defaultValue="">
            <option value="">Not sure</option><option value="oral">By mouth</option><option value="im">Shot in the muscle</option><option value="iv">Into the vein</option>
            <option value="sq">Under the skin</option><option value="topical">On the skin</option><option value="joint">Into a joint</option><option value="eye">In the eye</option><option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Number of doses" htmlFor={`${id}-doses`}><TextInput id={`${id}-doses`} name="doses" type="number" min={1} max={1000} defaultValue={7} required /></Field>
        <Field label="Hours apart" htmlFor={`${id}-every`} hint="12 is twice a day, 24 is once a day" ><TextInput id={`${id}-every`} name="every" type="number" min={1} max={720} defaultValue={24} required aria-describedby={`${id}-every-hint`} /></Field>
        <Field label="First dose: day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} required /></Field>
        <Field label="First dose: time" htmlFor={`${id}-time`}><TextInput id={`${id}-time`} name="time" type="time" defaultValue="07:00" required /></Field>
        <Field label="Remind me" htmlFor={`${id}-remind`}>
          <Select id={`${id}-remind`} name="remind" defaultValue="0"><option value="">No reminder</option><option value="0">At dose time</option><option value="15">15 minutes before</option><option value="60">1 hour before</option></Select>
        </Field>
      </div>
      <Field label="Notes" htmlFor={`${id}-notes`} hint="With food, rest days, what your vet said"><TextArea id={`${id}-notes`} name="notes" maxLength={1000} aria-describedby={`${id}-notes-hint`} /></Field>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Starting..." : "Start plan"}</Button></div>
      <Note r={result} />
    </form>
  );
}

export function Plans({ plans, horseId }: { plans: PlanView[]; horseId: string }) {
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>) => start(async () => { try { setResult(await fn()); } catch { setResult({ ok: false, message: "No signal. Nothing changed: try again." }); } });
  return (
    <div className="grid gap-4">
      <ul className="grid gap-4">
        {plans.map((p) => {
          const left = p.total - p.given;
          return (
            <li key={p.id} className="rounded-[16px] border border-line bg-card p-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="long-text text-[18px]">{p.drug}</h3>
                  <p className="text-muted long-text">{p.how}</p>
                  {p.notes && <p className="long-text mt-1">{p.notes}</p>}
                </div>
                <Badge tone={left <= 0 ? "ok" : "teal"}>{p.given} of {p.total} given</Badge>
              </div>
              <ol className="mt-3 grid gap-2" aria-label={`Doses of ${p.drug}`}>
                {p.doses.slice(0, 60).map((d) => (
                  <li key={d.originalAt} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] border border-line px-3 py-2">
                    <span className="num min-w-0 flex-1">Dose {d.no}: {d.label}</span>
                    {d.status === "open" ? (
                      <>
                        <Button variant="primary" size="sm" disabled={pending} aria-label={`Given: dose ${d.no} of ${p.drug}`}
                          onClick={() => run(() => tickDoseAction(p.eventId!, d.originalAt, "done", horseId))}>Given</Button>
                        <Button variant="ghost" size="sm" disabled={pending} aria-label={`Skip: dose ${d.no} of ${p.drug}`}
                          onClick={() => run(() => tickDoseAction(p.eventId!, d.originalAt, "skip", horseId))}>Skip</Button>
                      </>
                    ) : (
                      <>
                        <Badge tone={d.status === "done" ? "ok" : "neutral"}>{d.status === "done" ? "Given" : "Skipped"}</Badge>
                        {d.status === "skipped" && (
                          <Button variant="ghost" size="sm" disabled={pending} aria-label={`Put back: dose ${d.no} of ${p.drug}`}
                            onClick={() => run(() => tickDoseAction(p.eventId!, d.originalAt, "reopen", horseId))}>Put back</Button>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ol>
              {p.doses.length > 60 && <p className="mt-2 text-muted">Showing the first 60 doses.</p>}
              {p.doses.length === 0 && <p className="mt-3 text-muted">The doses didn&apos;t load. Reload the page to try again.</p>}
              <div className="mt-3">
                <Button variant="danger" size="sm" disabled={pending} aria-label={`Remove plan: ${p.drug}`}
                  onClick={() => { if (window.confirm(`Remove the plan for ${p.drug}? Its doses leave the calendar. Doses already ticked stay on the record.`)) run(() => deletePlanAction(p.id, horseId)); }}>Remove plan</Button>
              </div>
            </li>
          );
        })}
      </ul>
      <Note r={result} />
    </div>
  );
}
