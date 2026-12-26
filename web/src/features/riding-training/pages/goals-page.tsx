import type { Metadata } from "next";
import { ConfirmButton } from "@core/ui/confirm-button";
import { GoalForm } from "../components/ride/goal-form";
import { ProgressBar } from "../components/ride/progress-bar";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getUnits } from "../data/units";
import { listGoals } from "../data/rider-goals";
import { listLogs } from "../data/rides";
import { badges, bestDayStreak, dayStreak, goalProgress, weekStreak } from "../domain/ride-core";
import { getTz } from "@core/config/tz";
import { deleteGoalAction } from "../actions/delete-goal";
import { goalDoneAction } from "../actions/goal-done";

const ALL_LOGS = 2000;

export const goalsMetadata: Metadata = { title: "Goals and badges" };

export async function GoalsPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [goals, logs, horses, units] = await Promise.all([listGoals(), listLogs({ limit: ALL_LOGS }), listHorses(), getUnits()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const done = goals.rows.filter((g) => g.done_at);
  const open = goals.rows.filter((g) => !g.done_at);
  const earned = badges(logs.rows, done.length);
  const streak = dayStreak(logs.rows, today), weeks = weekStreak(logs.rows, today), best = bestDayStreak(logs.rows);
  return (
    <>
      <PageHeader title="Goals and badges" sub="Set a goal, keep your streak going, and collect badges as you ride." />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Card><p className="text-[14px] font-semibold text-muted">Current streak</p><p className="num text-[26px] font-bold">{streak} {streak === 1 ? "day" : "days"}</p></Card>
        <Card><p className="text-[14px] font-semibold text-muted">Weeks in a row</p><p className="num text-[26px] font-bold">{weeks}</p></Card>
        <Card><p className="text-[14px] font-semibold text-muted">Longest streak</p><p className="num text-[26px] font-bold">{best} {best === 1 ? "day" : "days"}</p></Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="open-h" className="grid content-start gap-3">
          <h2 id="open-h">Your goals</h2>
          {goals.failed && <ErrorState title="Your goals didn't load." body="Reload the page to try again." />}
          {!goals.failed && open.length === 0 && <p className="text-muted">No goals yet. Set one below: something small you can reach this week is a great start.</p>}
          <ul className="grid gap-3" aria-label="Open goals">
            {open.map((g) => {
              const p = goalProgress(g, logs.rows, today, units);
              return (
                <li key={g.id}>
                  <Card className="grid gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold long-text">{g.title}</p>
                      {g.animal_id && names.get(g.animal_id) && <Badge tone="teal">{names.get(g.animal_id)}</Badge>}
                    </div>
                    {p ? <ProgressBar pct={p.pct} label={g.title} words={p.words} met={p.met} /> : <p className="text-[15px] text-muted">Mark it done when you get there.</p>}
                    {g.ends_on && <p className="text-[14px] text-muted">Finish by {longDate(g.ends_on)}</p>}
                    <div className="flex flex-wrap gap-2">
                      <form action={goalDoneAction}><input type="hidden" name="id" value={g.id} /><input type="hidden" name="done" value="1" />
                        <button type="submit" className="btn btn-secondary"><Icon name="check" />Mark done</button></form>
                      <form action={deleteGoalAction}><input type="hidden" name="id" value={g.id} />
                        <ConfirmButton label="Remove" confirmLabel="Tap again to remove" className="btn btn-secondary" /></form>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
          <Card className="mt-2">
            <h2 className="mb-3">Set a goal</h2>
            <GoalForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} units={units} />
          </Card>
          {done.length > 0 && (
            <>
              <h2 className="mt-3">Done</h2>
              <ul className="grid gap-2" aria-label="Goals done">
                {done.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card p-3">
                    <span><Badge tone="ok"><Icon name="check" size={14} />Done</Badge> <span className="font-semibold long-text">{g.title}</span></span>
                    <form action={goalDoneAction}><input type="hidden" name="id" value={g.id} /><input type="hidden" name="done" value="0" />
                      <button type="submit" className="btn btn-secondary">Not done yet</button></form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section aria-labelledby="badges-h" className="grid content-start gap-3">
          <h2 id="badges-h">Badges</h2>
          <p className="text-muted">{earned.filter((b) => b.earned).length} of {earned.length} earned. They come from your log, so there&apos;s nothing extra to do.</p>
          <ul className="grid grid-cols-2 gap-2" aria-label="Badges">
            {earned.map((b) => (
              <li key={b.key} className={`grid gap-1 rounded-[14px] border p-3 ${b.earned ? "border-gold-line bg-gold-soft" : "border-line bg-card"}`}>
                <span className="flex items-center gap-1.5 font-semibold"><Icon name={b.earned ? "ribbon" : "lock"} size={18} className={b.earned ? "text-gold-ink" : "text-muted"} />{b.title}</span>
                <span className="text-[14px] text-muted">{b.earned ? "Earned" : b.how}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
