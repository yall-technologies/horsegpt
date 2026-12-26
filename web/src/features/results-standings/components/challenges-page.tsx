import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { Field, TextInput } from "@/components/care/fields";
import { day } from "@/components/results/format";
import { ResultsTabs } from "@/components/results/results-tabs";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { startChallenge } from "../actions/start-challenge";
import { myChallenges } from "../data/challenges";
import { PHASE_LABEL, phaseOf } from "../domain/challenge";
import { JoinChallenge } from "./join-challenge";

const NAME_MAX = 80;
const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto grid max-w-[1000px] gap-5">
    <PageHeader title="Challenges" sub="You against your friends or your barn, scored from real results. Points only: no money and no prize." />
    <ResultsTabs current="challenges" />
    {children}
  </div>
);

export async function ChallengesPage({ searchParams }: { searchParams: Promise<{ join?: string; q?: string; side?: string; n?: string }> }) {
  const q = await searchParams;
  if (!(await readLiveFlag("results_challenges"))) return <Frame><EmptyState icon="trophy" title="This is switched off right now" body="Season standings are open." action={{ label: "Standings", href: "/standings" }} /></Frame>;
  if (q.join) return <Frame><JoinChallenge code={q.join} q={(q.q ?? "").trim()} side={q.side} name={q.n} /></Frame>;
  const [mine, today] = await Promise.all([myChallenges(), getTz().then(todayIn)]);
  return (
    <Frame>
      {!mine ? <ErrorState title="Your challenges didn't load" body="Try again in a minute." /> : mine.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="challenges">
          {mine.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 px-4 py-2 md:px-5">
              <Link href={`/results/challenges/${c.id}`} className="inline-flex min-h-12 min-w-0 basis-full items-center font-semibold underline long-text sm:flex-1 sm:basis-0">{c.name}</Link>
              <span className="text-[14.5px] text-muted num">{day(c.starts_on)} to {day(c.ends_on)}</span><Badge tone={phaseOf(c, today) === "on" ? "teal" : "neutral"}>{PHASE_LABEL[phaseOf(c, today)]}</Badge>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="start-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <h2 id="start-h">Start a challenge</h2>
        <ActionForm action={startChallenge} submit="Start it">
          <Field label="Name" htmlFor="ch-name"><TextInput id="ch-name" name="name" maxLength={NAME_MAX} required placeholder="Our barn, this winter" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First day" htmlFor="ch-from"><TextInput id="ch-from" name="from" type="date" required defaultValue={today} /></Field>
            <Field label="Last day" htmlFor="ch-to"><TextInput id="ch-to" name="to" type="date" required /></Field>
          </div>
        </ActionForm>
        <p className="text-[15px] text-muted">You get a link to send. Everyone who joins picks one horse or rider with published results.</p>
      </section>
    </Frame>
  );
}
