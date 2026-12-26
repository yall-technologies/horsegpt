import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@core/ui/confirm-button";
import { LogPlanItem, PlanCalendarButton } from "../components/ride/plan-actions";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import { getPlan, planCalendarCount } from "../data/plans";
import { listLogs } from "../data/rides";
import { minutesWords, mondayOf, ymdAdd } from "../domain/ride-core";
import { EXERCISE_BY_KEY, WEEKDAYS } from "../config/ride-exercises";
import { getTz } from "@core/config/tz";
import { deletePlanAction } from "../actions/delete-plan";
import { planActiveAction } from "../actions/plan-active";
import { DAYS_PER_WEEK } from "../domain/measures";
import { MS_PER_DAY } from "@core/config/units";

const WEEK_LOGS = 500;

export const planMetadata: Metadata = { title: "Training plan" };

export async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ made?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const plan = await getPlan(id);
  if (!plan) notFound();
  const tz = await getTz();
  const today = todayIn(tz);
  const first = mondayOf(plan.starts_on);
  const end = ymdAdd(first, plan.weeks * DAYS_PER_WEEK - 1);
  const thisMon = today < first ? first : today > end ? ymdAdd(first, (plan.weeks - 1) * DAYS_PER_WEEK) : mondayOf(today);
  const weekNo = Math.floor((Date.parse(thisMon) - Date.parse(first)) / (DAYS_PER_WEEK * MS_PER_DAY)) + 1;
  const [horse, logs, onCal] = await Promise.all([
    plan.animal_id ? getHorse(plan.animal_id) : null, listLogs({ from: thisMon, limit: WEEK_LOGS }), planCalendarCount(plan.id),
  ]);
  const loggedOn = new Set(logs.rows.map((l) => `${l.on_date}|${l.what}`));
  const total = plan.items.reduce((s, it) => s + it.minutes, 0);
  return (
    <>
      <PageHeader title={plan.title}
        sub={[horse ? callName(horse) : null, `${plan.weeks} weeks, ${longDate(first)} to ${longDate(end)}`, `${minutesWords(total)} a week`].filter(Boolean).join(" · ")} />
      {sp.made && <p role="status" className="mb-4 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2"><span className="font-semibold">Saved. </span>Your plan is ready. Put it on your calendar, then log each session as you do it.</p>}
      {plan.goal && <p className="mb-4"><span className="font-semibold">Goal: </span>{plan.goal}</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="week-h" className="grid content-start gap-3">
          <h2 id="week-h">{today < first ? "First week" : today > end ? "Last week" : `This week (week ${weekNo} of ${plan.weeks})`}</h2>
          <ul className="grid gap-2" aria-label="This week's plan">
            {WEEKDAYS.map((day, d) => {
              const date = ymdAdd(thisMon, d);
              const its = plan.items.map((it, i) => ({ it, i })).filter((x) => x.it.day === d);
              return (
                <li key={day} className={`grid gap-2 rounded-[14px] border p-3 ${date === today ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
                  <p className="font-semibold">{day}, {longDate(date)}{date === today && <span className="sr-only"> (today)</span>}{date === today && <Badge tone="teal" className="ml-2">Today</Badge>}</p>
                  {its.length === 0 ? <p className="text-[15px] text-muted">Day off</p> : its.map(({ it, i }) => {
                    const ex = EXERCISE_BY_KEY.get(it.exercise);
                    const what = `${ex?.title} (${plan.title})`;
                    const done = loggedOn.has(`${date}|${what}`) || (date === today && loggedOn.has(`${today}|${what}`));
                    return (
                      <div key={i} className="flex flex-wrap items-start justify-between gap-2 border-t border-line pt-2 first:border-0 first:pt-0">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold long-text">{ex?.title ?? it.exercise}{it.minutes ? <span className="font-normal text-muted"> · {it.minutes} min</span> : null}</p>
                          {ex && <p className="text-[15px] text-muted">{ex.how}</p>}
                        </div>
                        {done ? <Badge tone="ok">Logged</Badge> : date <= today ? <LogPlanItem planId={plan.id} item={i} date={date} label={`${ex?.title ?? "exercise"} on ${day}`} /> : null}
                      </div>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        </section>
        <div className="grid content-start gap-4">
          <Card className="grid gap-2">
            <h2>Calendar</h2>
            <p className="text-[15px] text-muted">Adds each exercise as a weekly entry on your calendar for the {plan.weeks} weeks of the plan.</p>
            <PlanCalendarButton planId={plan.id} already={onCal} />
          </Card>
          <Card className="grid gap-3">
            <h2>Plan</h2>
            <form action={planActiveAction}>
              <input type="hidden" name="id" value={plan.id} /><input type="hidden" name="active" value={plan.active ? "0" : "1"} />
              <button type="submit" className="btn btn-secondary">{plan.active ? "Pause this plan" : "Start this plan again"}</button>
            </form>
            <form action={deletePlanAction}>
              <input type="hidden" name="id" value={plan.id} />
              <ConfirmButton label="Delete plan" confirmLabel="Tap again to delete" className="btn btn-danger" />
            </form>
            <p className="text-[14px] text-muted">Deleting the plan keeps the sessions you already logged.</p>
          </Card>
        </div>
      </div>
      <p className="mt-6"><Link href="/ride/plans">All plans</Link></p>
    </>
  );
}
