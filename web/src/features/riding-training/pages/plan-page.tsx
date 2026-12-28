import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import { PlanProgress } from "../components/plans/progress-card";
import { PlanSide } from "../components/plans/plan-side";
import { WeekList } from "../components/plans/week-list";
import { listCheckIns } from "../data/checkins";
import { loadPlanLists } from "../data/plan-lists";
import { getPlan, planCalendarCount } from "../data/plans";
import { listLogs } from "../data/rides";
import { DAYS_PER_WEEK } from "../domain/measures";
import { findExercise, itemTitle } from "../domain/plan-items";
import { weekStates } from "../domain/plan-progress";
import { minutesWords, mondayOf, ymdAdd } from "../domain/ride-words";
import { MS_PER_DAY } from "@core/config/units";

const PLAN_LOGS = 2000;

export const planMetadata: Metadata = { title: "Training plan" };

export async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ made?: string; w?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const plan = await getPlan(id);
  if (!plan) notFound();
  const today = todayIn(await getTz());
  const first = mondayOf(plan.starts_on);
  const end = ymdAdd(first, plan.weeks * DAYS_PER_WEEK - 1);
  const nowWeek = Math.min(plan.weeks, Math.max(1, Math.floor((Date.parse(mondayOf(today)) - Date.parse(first)) / (DAYS_PER_WEEK * MS_PER_DAY)) + 1));
  const asked = Number(sp.w);
  const week = Number.isInteger(asked) && asked >= 1 && asked <= plan.weeks ? asked : nowWeek;
  const [horse, lists, checks, logs, onCal, { userId }] = await Promise.all([
    plan.animal_id ? getHorse(plan.animal_id) : null, loadPlanLists(true), listCheckIns(plan.id), listLogs({ from: first, limit: PLAN_LOGS }), planCalendarCount(plan.id), db(),
  ]);
  const mine = plan.user_id === userId;
  const items = plan.items.map((it) => ({ ...it, title: itemTitle(it, lists.exercises, lists.sessions), how: findExercise(it.exercise, lists.exercises)?.detail.how ?? null }));
  const states = weekStates(plan, items.map((it) => it.title), checks.rows, logs.rows);
  const total = items.reduce((s, it) => s + (it.minutes || 0), 0);
  const failed = lists.failed || checks.failed || logs.failed;
  const who = plan.subject === "rider" ? (mine ? "For you" : "Rider plan") : horse ? callName(horse) : null;
  return (
    <>
      <PageHeader title={plan.title}
        sub={[who, `${plan.weeks} ${plan.weeks === 1 ? "week" : "weeks"}, ${longDate(first)} to ${longDate(end)}`, `${minutesWords(total)} a week`].filter(Boolean).join(" · ")} />
      {sp.made && <p role="status" className="mb-4 rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2"><span className="font-semibold">Saved. </span>Your plan is ready. Put it on your calendar, then mark each session as you do it.</p>}
      {plan.goal && <p className="mb-4"><span className="font-semibold">Goal: </span>{plan.goal}</p>}
      {failed ? <ErrorState title="Your plan didn't fully load." body="Reload the page to try again." /> : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="week-h" className="grid content-start gap-3">
            <h2 id="week-h">{week === nowWeek && today >= first && today <= end ? `This week (week ${week} of ${plan.weeks})` : `Week ${week} of ${plan.weeks}`}</h2>
            <WeekList planId={plan.id} week={week} monday={ymdAdd(first, (week - 1) * DAYS_PER_WEEK)} today={today} items={items} states={states[week - 1] ?? []} mine={mine} />
          </section>
          <div className="grid content-start gap-4">
            <PlanProgress planId={plan.id} weeks={states} shown={week} />
            {mine && <PlanSide plan={plan} onCalendar={onCal} />}
          </div>
        </div>
      )}
      <p className="mt-6"><Link href="/ride/plans">All plans</Link></p>
    </>
  );
}
