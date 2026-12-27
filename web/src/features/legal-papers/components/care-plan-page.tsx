import "server-only";
import { notFound } from "next/navigation";
import { Badge, EmptyState } from "@core/ui";
import { carePlans } from "../data/care-plans";
import { PRINT_STYLE } from "../config/print-style";
import { planState, type CarePlan } from "../domain/care-plan";
import { isUuid } from "../domain/form";
import { CarePlanForm } from "./care-plan-form";
import { PlanShareForm, PlanStep } from "./care-plan-tools";
import { Failed, PapersFrame, partOn } from "./frame";
import { boxClass, Part } from "./part";
import { PrintButton } from "./print";

const back = { href: "/deal-papers/care-plans", label: "Care plans" };
const CENTS = 100;
const dollars = (cents: number) => (cents / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD" });
const factsOf = (p: CarePlan): [string, string | null][] => [
  ["Who takes the horse", p.guardian_name], ["Their phone or email", p.guardian_contact], ["Second choice", p.backup_name], ["Second choice's phone or email", p.backup_contact], ["Money set aside", p.money_cents === null ? null : dollars(p.money_cents)],
  ["Where the money is", p.money_where], ["Daily care", p.care], ["Wishes", p.wishes], ["Where the horse's papers are", p.papers_at],
];

/** One care plan: to read and print, and for its writer to change and share. */
export async function CarePlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [found, on] = await Promise.all([carePlans(id), partOn("papers_care_plans")]);
  if (found.state !== "ok") return <PapersFrame title="Care plan" back={back}><Failed what="This plan didn't load" /></PapersFrame>;
  const p = found.rows[0];
  if (!p) return <EmptyState icon="search" title="Plan not found" body="Only its writer and the person it's shared with can open it." action={{ label: "Care plans", href: back.href }} />;
  return (
    <PapersFrame title="Care plan" sub={p.mine ? <Badge tone={p.answer === "yes" ? "ok" : "neutral"}>{planState(p)}</Badge> : p.writer && <><span>From</span> <span>{p.writer}</span></>} back={back}>
      <style>{PRINT_STYLE}</style>
      <article className="sheet grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-6" aria-label="The plan">
        <h2 className="long-text text-[19px]">{p.horse}</h2>
        <dl className="grid gap-3">{factsOf(p).filter(([, v]) => v).map(([label, v]) => <div key={label}><dt className="text-[14.5px] text-muted">{label}</dt><dd className="long-text whitespace-pre-line" data-no-translate>{v}</dd></div>)}</dl>
        <p className="border-t border-line pt-3">This plan is not a will or a trust. It counts only when an attorney puts it in one.</p>
      </article>
      <div className="no-print"><PrintButton label="Print this plan" /></div>
      {p.mine ? <Writer p={p} on={on} /> : <Guardian p={p} />}
    </PapersFrame>
  );
}
function Writer({ p, on }: { p: CarePlan; on: boolean }) {
  return (
    <div className="no-print grid grid-cols-[minmax(0,1fr)] gap-6">
      {p.still_owner && on && !p.shared_at && <Part id="share" title="Share it" sub="They can read the whole plan and answer yes or no. Print a copy too: a shared plan goes away if your account is deleted."><div className={boxClass}><PlanShareForm plan={p.id} /></div></Part>}
      {p.shared_at && <Part id="shared" title="Shared with" sub={p.guardian_member ?? "Somebody who has left HorseGPT"}><PlanStep plan={p.id} step="unshare" /></Part>}
      {p.still_owner && on && <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">Change the plan</summary><div className={`mt-2 ${boxClass}`}><CarePlanForm key={p.updated_at} plan={p} horses={[]} /></div></details>}
      <PlanStep plan={p.id} step="drop" />
    </div>
  );
}
const Guardian = ({ p }: { p: CarePlan }) => (
  <Part id="answer" title="Will you take this horse?" sub={p.answer === "yes" ? "You said yes. You can still change your mind." : "Your answer goes to the person who wrote this plan."} className="no-print">
    <div className="flex flex-wrap gap-3">{p.answer !== "yes" && <PlanStep plan={p.id} step="yes" seen={p.updated_at} />}<PlanStep plan={p.id} step="no" /></div>
  </Part>
);
