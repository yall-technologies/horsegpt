import "server-only";
import Link from "next/link";
import { Badge, EmptyState } from "@core/ui";
import { carePlans } from "../data/care-plans";
import { ownHorses } from "../data/own-horses";
import { isUnder18 } from "../data/under-18";
import { planState, type CarePlan } from "../domain/care-plan";
import { shortName } from "../domain/horse-words";
import { CarePlanForm } from "./care-plan-form";
import { AdultsOnly, Failed, PapersFrame, PartOff, partOn } from "./frame";
import { boxClass, Part } from "./part";

/** The member's care plans, the ones shared with them, and a new one. */
export async function CarePlansPage({ searchParams }: { searchParams: Promise<{ horse?: string }> }) {
  const [{ horse }, plans, own, on, young] = await Promise.all([searchParams, carePlans(), ownHorses(), partOn("papers_care_plans"), isUnder18()]);
  const mine = plans.rows.filter((p) => p.mine), theirs = plans.rows.filter((p) => !p.mine);
  const left = own.rows.filter((h) => !mine.some((p) => p.animal_id === h.id)).map((h) => ({ id: h.id, name: shortName(h) }));
  return (
    <PapersFrame title="Care plans" sub="Who takes each horse if something happens to you, and the money set aside." tab="plans">
      {plans.state !== "ok" || own.state !== "ok" ? <Failed what="Your care plans didn't load" /> : <>
        {theirs.length > 0 && <Part id="theirs" title="Shared with you"><PlanList label="Shared with you" rows={theirs} /></Part>}
        {mine.length > 0 && <Part id="mine" title="Your plans"><PlanList label="Your plans" rows={mine} /></Part>}
        {!plans.rows.length && !young && <EmptyState icon="horse" title="No care plans yet" body="Write one for each horse, then take it to the attorney who does your will." />}
        {!on ? <PartOff name="Writing care plans" /> : young ? <AdultsOnly /> : left.length > 0 ? <Part id="new-plan" title="Write a care plan"><div className={boxClass}><CarePlanForm horses={left} horse={horse} /></div></Part>
          : !own.rows.length && <p>Add a horse you own first. <Link href="/horses" className="font-semibold text-teal-dark underline underline-offset-4">Go to your horses</Link></p>}
      </>}
    </PapersFrame>
  );
}
const PlanList = ({ label, rows }: { label: string; rows: CarePlan[] }) => (
  <ul className="grid gap-2" aria-label={label}>{rows.map((p) => (
    <li key={p.id} className={`relative ${boxClass}`}>
      <Link href={`/deal-papers/care-plans/${p.id}`} className="font-semibold text-ink long-text after:absolute after:inset-0 after:content-['']">{p.horse}</Link>
      {p.mine ? <p><Badge tone={p.answer === "yes" ? "ok" : "neutral"}>{planState(p)}</Badge></p> : p.writer && <p className="text-muted"><span>From</span> <span>{p.writer}</span></p>}
    </li>))}</ul>
);
