import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { BadgeList } from "../components/goals/badge-list";
import { DoneList, GoalList } from "../components/goals/goal-card";
import { StreakCards } from "../components/goals/streak-cards";
import { GoalForm } from "../components/ride/goal-form";
import { loadAllGoals } from "../data/all-goals";
import { loadAllRides } from "../data/all-logs";
import { loadBadges } from "../data/badges";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { loadRidePrefs } from "../data/prefs";
import { getUnits } from "../data/units";
import { groupGoals } from "../domain/all-goals";
import { levelFor } from "../domain/level";
import { counts } from "../domain/streaks";

export const goalsMetadata: Metadata = { title: "Goals and badges" };

export async function GoalsPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [rules, prefs, all, rides, horses, units, types, levels] = await Promise.all([
    loadRideRules(), loadRidePrefs(), loadAllGoals(), loadAllRides(), listHorses(), getUnits(), rideList("goal_type"), rideList("level"),
  ]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const g = groupGoals(all.goals);
  const badges = rules.on.badges ? await loadBadges() : null;
  const logs = rides.rows;
  const level = rules.on.badges && !rides.failed ? levelFor(logs.filter(counts).length, rules.pointsEach, levels.rows) : null;
  return (
    <>
      <PageHeader title="Goals and badges" sub="Set a goal, keep your streak going, and collect badges as you ride." />
      {rides.failed ? <div className="mb-5"><ErrorState title="Your streak didn't load." body="Reload the page to try again." /></div>
        : <StreakCards logs={logs} today={today} restDays={prefs.restDays} level={level} />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid min-w-0 content-start gap-5">
          <section aria-labelledby="open-h" className="grid content-start gap-3">
            <h2 id="open-h">Your goals</h2>
            {all.failed && <ErrorState title="Your goals didn't load." body="Some may be missing. Reload the page to try again." />}
            {!all.failed && g.riding.length === 0 && <EmptyState icon="ribbon" title="No riding goals yet" body="Set one below. Something small you can reach this week is a good start." />}
            <GoalList goals={g.riding} names={names} label="Open goals" />
            {all.goals.some((x) => x.from === "older") && <p className="text-[15px] text-muted">Change or share your counted goals on <Link href="/goals">Goals</Link>.</p>}
          </section>
          {(g.other.length > 0 || g.otherDone.length > 0) && (
            <section aria-labelledby="other-h" className="grid content-start gap-3">
              <h2 id="other-h">Goals in your other apps</h2>
              <GoalList goals={g.other} names={names} label="Goals in your other apps" />
              <DoneList goals={g.otherDone} label="Done in your other apps" />
            </section>
          )}
          <Card>
            <h2 className="mb-3">Set a goal</h2>
            <GoalForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} units={units}
              types={types.rows.map((t) => ({ key: t.key, label: t.label, detail: t.detail }))} />
          </Card>
          {g.riddenDone.length > 0 && (
            <section aria-labelledby="done-h" className="grid gap-3">
              <h2 id="done-h">Done</h2>
              <DoneList goals={g.riddenDone} label="Goals done" />
            </section>
          )}
        </div>
        {badges && <BadgeList rows={badges.rows} failed={badges.failed} tz={tz} />}
      </div>
    </>
  );
}
