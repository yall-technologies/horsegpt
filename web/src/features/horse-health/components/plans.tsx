"use client";
import { useState, useTransition } from "react";
import { Note } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { removePlanAction } from "../actions/remove-plan";
import type { AskFirst } from "../actions/start-medicine";
import type { PlanView } from "../domain/plan-view";
import { DoseRow, type RunAction } from "./dose-row";
import { SupplyLine } from "./supply-line";

const DOSES_SHOWN = 60;

/** Medicine plans with their doses: what's next, what was missed, what's on hand, and when the horse is clear to compete. */
export function Plans({ plans, showHorse, myName }: { plans: PlanView[]; showHorse?: boolean; myName?: string | null }) {
  const [result, setResult] = useState<AskFirst>(null);
  const [busy, start] = useTransition();
  const run: RunAction = (fn) => start(async () => { try { setResult(await fn()); } catch { setResult({ ok: false, message: "No signal. Nothing changed: try again." }); } });
  return (
    <div className="grid gap-4">
      <ul className="grid gap-4">{plans.map((p) => <PlanCard key={p.id} plan={p} showHorse={showHorse} busy={busy} run={run} myName={myName ?? null} />)}</ul>
      <Note r={result} />
    </div>
  );
}

function PlanCard({ plan: p, showHorse, busy, run, myName }: { plan: PlanView; showHorse?: boolean; busy: boolean; run: RunAction; myName: string | null }) {
  const remove = () => { if (window.confirm(`Remove the plan for ${p.drug}? Its doses leave the calendar. Doses already ticked stay on the record.`)) run(() => removePlanAction(p.id, p.horseId)); };
  return (
    <li id={`plan-${p.id}`} className="scroll-mt-4 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="long-text text-[18px]">{p.drug}{showHorse && <span className="font-normal text-muted"> for {p.horseName}</span>}</h3>
          <p className="text-muted long-text">{p.how}</p>
          {p.notes && <p className="long-text mt-1 text-[15.5px]">{p.notes}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {p.step && <Badge>Step {p.step.no} of {p.step.of}</Badge>}
          {p.missed > 0 && <Badge tone="danger">{p.missed} missed</Badge>}
          <Badge tone={p.given >= p.total ? "ok" : "teal"}>{p.given} of {p.total} given</Badge>
        </div>
      </div>
      {p.next.length > 0 && <p className="num mt-3 rounded-[10px] bg-side p-3 text-[16px]"><span className="font-semibold">Next {p.next.length === 1 ? "dose" : `${p.next.length} doses`}: </span>{p.next.map((n) => `#${n.no} ${n.label}`).join("; ")}</p>}
      {p.missed > 0 && <p role="alert" className="mt-2 rounded-[10px] border border-error-line bg-error-soft p-3 font-semibold">A dose is past due. Give it when you can, or skip it. Never give two at once to catch up. Ask your vet if you are not sure what to do about a missed dose.</p>}
      <SupplyLine plan={p} />
      <p className={`mt-2 rounded-[10px] border p-3 text-[16px] ${p.clearance.daysLeft > 0 ? "border-gold-line bg-gold-soft" : "border-line"}`}><span className="font-semibold">Competition: </span>{p.clearance.message}</p>
      <ol className="mt-3 grid gap-2" aria-label={`Doses of ${p.drug}${showHorse ? ` for ${p.horseName}` : ""}`}>
        {p.doses.slice(0, DOSES_SHOWN).map((d) => <DoseRow key={d.originalAt} plan={p} dose={d} busy={busy} run={run} myName={myName} />)}
      </ol>
      {p.doses.length > DOSES_SHOWN && <p className="mt-2 text-muted">Showing the first {DOSES_SHOWN} doses.</p>}
      {p.doses.length === 0 && <p className="mt-3 text-muted">The doses didn&apos;t load. Reload the page to try again.</p>}
      <div className="mt-3"><Button variant="danger" size="sm" disabled={busy} aria-label={`Remove plan: ${p.drug}`} onClick={remove}>Remove plan</Button></div>
    </li>
  );
}
