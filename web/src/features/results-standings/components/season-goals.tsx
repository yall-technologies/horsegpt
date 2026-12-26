import { ActionForm } from "@/components/community/action-form";
import { Field, Select, TextInput } from "@/components/care/fields";
import { count, usd } from "@/components/results/format";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { saveGoal } from "../actions/save-goal";
import { myGoals } from "../data/goals";
import { GOAL_KIND, doneOf, shareOf, type Goal } from "../domain/goals";
import type { Season, SeasonKind } from "../domain/season";

const figure = (g: Goal, n: number) => (g.kind === "money" ? usd(n) : count(n));

function GoalRow({ g, s, at }: { g: Goal; s: Season; at: Record<string, string> }) {
  const done = doneOf(g.kind, s);
  const share = shareOf(done, g.target);
  return (
    <li className="grid gap-2 px-4 py-3 md:px-5">
      <p className="flex flex-wrap items-center justify-between gap-x-4 text-[17px]"><span className="font-semibold">{GOAL_KIND[g.kind]}</span>
        <span className="num"><strong>{figure(g, done)}</strong> / {figure(g, g.target)}</span></p>
      <div role="progressbar" aria-label={GOAL_KIND[g.kind]} aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} className="h-3 rounded-full bg-soft"><div className="h-3 rounded-full bg-teal" style={{ width: `${share}%` }} /></div>
      <div className="flex flex-wrap items-center justify-between gap-2">{share === 100 ? <Badge tone="ok">You did it</Badge> : <span className="text-[15px] text-muted num">{share}%</span>}
        <ActionForm action={saveGoal} hidden={{ ...at, kind: g.kind, drop: "1" }} submit={<>Take away<span className="sr-only"> {GOAL_KIND[g.kind]}</span></>} variant="ghost" /></div>
    </li>
  );
}

/** My goals for a season, each with how far along I am. Only I see them. */
export async function SeasonGoals({ season, by, recap }: { season: number; by: SeasonKind; recap: Season }) {
  if (!(await readLiveFlag("results_goals"))) return null;
  const goals = await myGoals(season, by);
  const at = { season: String(season), by };
  return (
    <section aria-labelledby="goal-h" className="grid gap-2">
      <h2 id="goal-h">My goals</h2>
      {!goals ? <ErrorState title="Your goals didn't load" body="Try again in a minute." /> : (
        <>
          {goals.length > 0 && <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="goals">{goals.map((g) => <GoalRow key={g.kind} g={g} s={recap} at={at} />)}</ul>}
          <div className="rounded-[16px] border border-line bg-card p-4 md:p-5">
            <ActionForm key={JSON.stringify(goals)} action={saveGoal} hidden={at} submit="Save this goal" variant="secondary">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="What to reach" htmlFor="goal-kind"><Select id="goal-kind" name="kind">{Object.entries(GOAL_KIND).map(([k, words]) => <option key={k} value={k}>{words}</option>)}</Select></Field>
                <Field label="How many" htmlFor="goal-target"><TextInput id="goal-target" name="target" inputMode="numeric" autoComplete="off" required /></Field>
              </div>
            </ActionForm>
            <p className="mt-3 text-[15px] text-muted">Only you see your goals. They count the published runs on the pages you claimed.</p>
          </div>
        </>
      )}
    </section>
  );
}
