import Link from "next/link";
import { getTz } from "@core/config/tz";
import { US_STATES, isState } from "@core/config/states";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { Field, Select } from "@/components/care/fields";
import { longDate, todayIn } from "@/lib/care-dates";
import { myAnswers, programs } from "../data/programs";
import { fitOf, inState, isPast, KIND_KEYS, KINDS, nextDue, type Answers, type Program } from "../domain/program";
import { FitBadge } from "./badges";
import { Failed, FundFrame, FundGate } from "./frame";

type Search = Promise<{ kind?: string; state?: string }>;

function ProgramCard({ p, answers, today }: { p: Program; answers: Answers | undefined; today: string }) {
  const due = nextDue(p, today), fit = fitOf(p.questions, answers ?? {});
  return (
    <li className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2"><Badge>{KINDS[p.kind]}</Badge>{p.who === "youth" && <Badge tone="teal">Youth</Badge>}{p.states.length > 0 && <Badge><span data-no-translate>{p.states.join(", ")}</span></Badge>}{answers && p.questions.length > 0 && <FitBadge fit={fit.state} />}</div>
      <h2 className="text-[18px]"><Link href={`/fund/programs/${p.key}`} className="long-text inline-flex min-h-12 items-center">{p.name}</Link></h2>
      <p className="long-text">{p.summary}</p>
      {p.pays && <p className="long-text font-semibold">{p.pays}</p>}
      <p className="long-text text-muted">{due ? <><span>Last day</span> <span className="num">{longDate(due)}</span></> : isPast(p, today) ? <span>This year&apos;s date has passed.</span> : p.dueWords}</p>
    </li>
  );
}

async function List({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams, kind = KIND_KEYS.find((k) => k === sp.kind) ?? null, state = sp.state && isState(sp.state) ? sp.state : null;
  const [{ state: got, rows }, answers, tz] = await Promise.all([programs(), myAnswers(), getTz()]);
  const shown = rows.filter((p) => (!kind || p.kind === kind) && inState(p, state)), today = todayIn(tz);
  return (
    <FundFrame title="Programs" sub="Answer a few questions to see what may fit. The agency decides." tab="programs">
      <form method="get" action="/fund/programs" aria-label="Narrow the list" className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Kind of help" htmlFor="f-kind"><Select id="f-kind" name="kind" defaultValue={kind ?? ""}><option value="">All kinds</option>{KIND_KEYS.map((k) => <option key={k} value={k}>{KINDS[k]}</option>)}</Select></Field>
        <Field label="Your state" htmlFor="f-state"><Select id="f-state" name="state" defaultValue={state ?? ""}><option value="">All states</option>{US_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</Select></Field>
        <Button type="submit">Show these</Button>
      </form>
      {got !== "ok" ? <Failed what="The programs didn't load." /> : shown.length === 0 ? <EmptyState icon="search" title="Nothing on the list fits that" body="Pick another kind or all states." /> : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Programs">{shown.map((p) => <ProgramCard key={p.id} p={p} answers={answers.of.get(p.id)} today={today} />)}</ul>
      )}
      <p className="text-muted">Programs run by a single state are not on this list yet. Ask your state&apos;s department of agriculture about those.</p>
    </FundFrame>
  );
}
export const ProgramsPage = ({ searchParams }: { searchParams: Search }) => <FundGate>{() => <List searchParams={searchParams} />}</FundGate>;
