import type { Metadata } from "next";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { ChallengeButtons } from "../components/challenges/challenge-buttons";
import { ChallengeForm } from "../components/challenges/challenge-form";
import { listChallenges, type Challenge } from "../data/challenges";
import { loadRideRules } from "../data/load-rules";
import { getUnits } from "../data/units";
import { amountWords, challengeState, measureLabel } from "../domain/challenges";
import type { Units } from "../domain/ride-words";

export const challengesMetadata: Metadata = { title: "Challenges" };

function Group({ title, empty, list, units, today }: { title: string; empty: string; list: Challenge[]; units: Units; today: string }) {
  return (
    <section aria-label={title} className="grid content-start gap-3">
      <h2>{title}</h2>
      {list.length === 0 && <p className="text-muted">{empty}</p>}
      <ul className="grid gap-3">
        {list.map((c) => (
          <li key={c.id}>
            <Card className="grid gap-2">
              <h3 className="long-text"><Link href={`/ride/challenges/${c.id}`} className="inline-flex min-h-12 items-center">{c.title}</Link></h3>
              <p className="text-[15px] text-muted">
                {measureLabel(c.measure, units)}{c.target ? `, target ${amountWords(c.measure, c.target, units)}` : ""}. {longDate(c.starts_on)} to {longDate(c.ends_on)}.
                {c.visibility === "private" ? " Only you can join." : ""}
              </p>
              <ChallengeButtons id={c.id} title={c.title} joined={c.joined} mine={c.mine} over={challengeState(c, today) === "over"} />
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function ChallengesPage() {
  const header = <PageHeader title="Challenges" sub="Ride with others toward the same number. No prizes and no money, just riding." />;
  const { on } = await loadRideRules();
  if (!on.challenges) return <>{header}<EmptyState title="This is switched off right now" body="Challenges aren't available at the moment." /></>;
  const [all, units, tz] = await Promise.all([listChallenges(), getUnits(), getTz()]);
  const today = todayIn(tz);
  const current = all.rows.filter((c) => challengeState(c, today) !== "over");
  const past = all.rows.filter((c) => challengeState(c, today) === "over" && (c.joined || c.mine));
  return (
    <>
      {header}
      {all.failed ? <ErrorState title="Challenges didn't load." body="Reload the page to try again." /> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Group title="Challenges you're in" empty="You're not in one yet. Join one, or make your own below." list={current.filter((c) => c.joined)} units={units} today={today} />
          <Group title="Open to join" empty="Nothing to join right now. Make one and others can ride along." list={current.filter((c) => !c.joined)} units={units} today={today} />
          {past.length > 0 && <Group title="Past challenges" empty="" list={past} units={units} today={today} />}
        </div>
      )}
      <Card className="mt-6"><h2 className="mb-3">Make a challenge</h2><ChallengeForm units={units} today={today} /></Card>
    </>
  );
}
