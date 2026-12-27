import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { pickBook } from "@features/money/server";
import { daysBetween, longDate, todayIn } from "@/lib/care-dates";
import { applicationsOf } from "../data/applications";
import { myAnswers, programs } from "../data/programs";
import { fitOf, isPast, KINDS, nextDue, type Program } from "../domain/program";
import { StartFromProgram } from "./application-forms";
import { FitBadge, StatusBadge } from "./badges";
import { CheckForm } from "./check-form";
import { Own } from "./facts";
import { Failed, FundFrame, FundGate } from "./frame";

const BACK = { href: "/fund/programs", label: "All programs" };

function Dates({ p, today }: { p: Program; today: string }) {
  const due = nextDue(p, today);
  return (
    <div className="grid gap-1">
      {due && <p className="font-semibold"><span>Last day</span> <span className="num">{longDate(due)}</span></p>}
      {isPast(p, today) && <p className="font-semibold">This year&apos;s date has passed. Check the official page for the next one.</p>}
      {p.dueWords && <p className="long-text">{p.dueWords}</p>}
    </div>
  );
}
/** Where the facts come from and when someone last read that page. */
function Source({ p, today, staleDays }: { p: Program; today: string; staleDays: number }) {
  const old = !p.checkedOn || daysBetween(p.checkedOn, today) > staleDays;
  return (
    <div className="grid justify-items-start gap-2">
      <ButtonLink href={p.link} target="_blank" rel="noreferrer" variant="secondary">Official page</ButtonLink>
      <p className="text-muted"><a href={p.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center">Where these facts come from</a>{p.checkedOn && <> <span>Read on</span> <span className="num">{longDate(p.checkedOn)}</span></>}</p>
      {old && <p className="font-semibold">Nobody has checked this against the official page in a while. Look there first.</p>}
    </div>
  );
}

async function One({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const [{ state, rows }, answers, tz, { farmfund_stale_days: staleDays }, { book }] = await Promise.all([programs(), myAnswers(), getTz(), liveNumbers(["farmfund_stale_days"] as const), pickBook(undefined)]);
  if (state !== "ok") return <FundFrame title="Program" back={BACK}><Failed what="This program didn't load." /></FundFrame>;
  const p = rows.find((x) => x.key === key);
  if (!p) notFound();
  const today = todayIn(tz), mine = answers.of.get(p.id) ?? {}, fit = fitOf(p.questions, mine);
  const started = (await applicationsOf(book)).rows.filter((a) => a.programId === p.id);
  return (
    <FundFrame title={p.name} back={BACK} sub={p.agency} action={<Badge>{KINDS[p.kind]}</Badge>}>
      <section aria-label="About it" className="grid gap-3"><p className="long-text">{p.summary}</p>{p.pays && <p className="long-text font-semibold">{p.pays}</p>}<Dates p={p} today={today} /><Source p={p} today={today} staleDays={staleDays} /></section>
      {p.questions.length > 0 && (
        <section aria-labelledby="p-fit" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <div className="flex flex-wrap items-center gap-2"><h2 id="p-fit" className="text-[19px]">Could it fit you?</h2><FitBadge fit={fit.state} /></div>
          {answers.failed && <p role="alert">Your earlier answers didn&apos;t load. Reload the page before you save.</p>}
          {fit.state === "may" && <p>Nothing you answered is against it. The agency decides, so ask them.</p>}
          {fit.against.length > 0 && <div><p className="font-semibold">Ask the office about this first:</p><ul className="list-disc pl-5">{fit.against.map((q) => <li key={q.key} className="long-text">{q.why}</li>)}</ul></div>}
          <CheckForm key={JSON.stringify(mine)} programId={p.id} questions={p.questions} answers={mine} />
        </section>
      )}
      {p.papers.length > 0 && <section aria-labelledby="p-papers"><h2 id="p-papers" className="mb-2 text-[19px]">Papers it asks for</h2><ul className="list-disc pl-5">{p.papers.map((x) => <li key={x.key} className="long-text">{x.label}</li>)}</ul></section>}
      {p.afterLoss ? (
        <section aria-labelledby="p-loss" className="grid justify-items-start gap-2"><h2 id="p-loss" className="text-[19px]">Lost something?</h2><p>Log the loss with its day and photos first. It sets your last day.</p><ButtonLink href="/fund/losses" variant="primary">Log a loss</ButtonLink></section>
      ) : null}
      <section aria-labelledby="p-start" className="grid gap-3"><h2 id="p-start" className="text-[19px]">Your application</h2>
        {started.length > 0 && <ul className="grid gap-2">{started.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-3"><Link href={`/fund/applications/${a.id}`} className="long-text inline-flex min-h-12 items-center font-semibold"><Own>{a.name}</Own></Link><StatusBadge status={a.status} /></li>)}</ul>}
        <StartFromProgram programId={p.id} due={nextDue(p, today)} />
      </section>
    </FundFrame>
  );
}
export const ProgramPage = ({ params }: { params: Promise<{ key: string }> }) => <FundGate>{() => <One params={params} />}</FundGate>;
