import type { Metadata } from "next";
import Link from "next/link";
import { HorseFilter } from "../components/ride/horse-filter";
import { ProgressBar } from "../components/ride/progress-bar";
import { SessionList } from "../components/ride/session-list";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon, type IconName } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getUnits } from "../data/units";
import { listGoals } from "../data/rider-goals";
import { loadRidePrefs } from "../data/prefs";
import { restLine, restStreak } from "../domain/streaks";
import { listLogs } from "../data/rides";
import { distWords, goalProgress, minutesWords, mondayOf, weekStreak, ymdAdd } from "../domain/ride-core";
import { getTz } from "@core/config/tz";

const HISTORY_DAYS = 400;
const ALL_LOGS = 2000;
const RECENT = 30;
const OPEN_GOALS = 3;

export const rideHomeMetadata: Metadata = { title: "Riding and training" };

const PLACES: [string, string, string, IconName][] = [
  ["/ride/routes", "Routes", "Your GPS rides drawn out, with distance and gaits.", "pin"],
  ["/ride/progress", "Progress", "Sessions, minutes and distance by week.", "today"],
  ["/ride/goals", "Goals and badges", "Set a goal, keep a streak, earn badges.", "ribbon"],
  ["/ride/plans", "Training plans", "Build a week of exercises and put it on the calendar.", "calendar"],
  ["/ride/fitness", "Rider fitness", "Core, legs and cardio programs for riders.", "user"],
  ["/ride/safety", "Safety check-in", "People you pick see where you are and get a fall alert.", "shield"],
];

export async function RideHomePage({ searchParams }: { searchParams: Promise<{ horse?: string; deleted?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const [prefs, horses, units, all, goals] = await Promise.all([loadRidePrefs(), listHorses(), getUnits(), listLogs({ from: ymdAdd(today, -HISTORY_DAYS), limit: ALL_LOGS }), listGoals()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const horseId = sp.horse && names.has(sp.horse) ? sp.horse : "";
  const shown = (horseId ? all.rows.filter((l) => l.animal_id === horseId) : all.rows).slice(0, RECENT);
  const week = all.rows.filter((l) => l.on_date >= mondayOf(today) && l.kind !== "rest");
  const days = restStreak(all.rows, today, prefs.restDays), weeks = weekStreak(all.rows, today);
  const open = goals.rows.filter((g) => !g.done_at).slice(0, OPEN_GOALS);
  const opts = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));

  return (
    <>
      <PageHeader title="Riding and training" sub="Track rides with GPS, log sessions, follow a plan and see your progress."
        action={<ButtonLink href="/ride/track" variant="primary" icon="pin">Track a ride</ButtonLink>} />
      {sp.deleted && <p role="status" className="notice mb-4">Session deleted.</p>}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Card>
          <h2 className="text-[16px] text-muted">This week</h2>
          <p className="num mt-1 text-[28px] font-bold">{week.length} {week.length === 1 ? "session" : "sessions"}</p>
          <p className="text-[15px] text-muted">{minutesWords(week.reduce((s, l) => s + (l.minutes ?? 0), 0))} · {distWords(week.reduce((s, l) => s + (l.distance_m ?? 0), 0), units)}</p>
        </Card>
        <Card>
          <h2 className="text-[16px] text-muted">Streak</h2>
          <p className="num mt-1 text-[28px] font-bold">{days} {days === 1 ? "day" : "days"}</p>
          <p className="text-[15px] text-muted">{weeks} {weeks === 1 ? "week" : "weeks"} in a row with a session</p>
          <p className="text-[14px] text-muted">{restLine(prefs.restDays)}</p>
        </Card>
        <Card className="grid content-start gap-2">
          <h2 className="text-[16px] text-muted">Log something</h2>
          <ButtonLink href="/ride/log" variant="secondary" icon="plus" size="sm">Log a session by hand</ButtonLink>
          <ButtonLink href="/ride/safety" variant="secondary" icon="shield" size="sm">Safety check-in</ButtonLink>
        </Card>
      </div>

      {open.length > 0 && (
        <section aria-labelledby="goals-h" className="mb-6 grid gap-3">
          <div className="flex items-end justify-between gap-3"><h2 id="goals-h">Your goals</h2><Link href="/ride/goals">All goals</Link></div>
          <ul className="grid gap-3 md:grid-cols-3">
            {open.map((g) => {
              const p = goalProgress(g, all.rows, today, units);
              return (
                <li key={g.id}><Card className="grid gap-2">
                  <p className="font-semibold long-text">{g.title}</p>
                  {p ? <ProgressBar pct={p.pct} label={g.title} words={p.words} met={p.met} /> : <p className="text-[15px] text-muted">Mark it done on the Goals page when you get there.</p>}
                </Card></li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="sessions-h" className="mb-8 grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="sessions-h">Recent sessions</h2>
          <HorseFilter horses={opts} current={horseId} path="/ride" />
        </div>
        {all.failed && all.rows.length === 0 ? (
          <ErrorState title="Your sessions didn't load." body="It may be a weak signal. Reload the page to try again." />
        ) : shown.length === 0 ? (
          <EmptyState icon="horse" title={horseId ? "No sessions on this horse yet" : "No rides logged yet"}
            body="Track your next ride with GPS, or log one you already did." action={{ label: "Log a session", href: "/ride/log" }} />
        ) : (
          <SessionList rows={shown} names={names} units={units} today={today} />
        )}
      </section>

      <section aria-labelledby="more-h" className="grid gap-3">
        <h2 id="more-h">More in Riding</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {PLACES.map(([href, title, body, icon]) => (
            <li key={href}>
              <Link href={href} className="flex h-full gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={icon} /></span>
                <span className="grid gap-0.5"><span className="font-bold">{title}</span><span className="text-[15px] text-muted">{body}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
