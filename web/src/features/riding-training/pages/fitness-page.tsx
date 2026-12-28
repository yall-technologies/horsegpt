import type { Metadata } from "next";
import Link from "next/link";
import { FitnessLog } from "../components/ride/fitness-log";
import { ProgressBar } from "../components/ride/progress-bar";
import { Workload } from "../components/plans/workload";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { shortDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { rideList } from "../data/lists";
import { listLogs } from "../data/rides";
import { getUnits } from "../data/units";
import { fitnessWhat } from "../domain/fitness";

const SESSIONS_PER_WEEK = 3;
const ALL_LOGS = 2000;

export const fitnessMetadata: Metadata = { title: "Fitness" };

export async function FitnessPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const [sp, tz, programs, logs, horses, units] = await Promise.all([searchParams, getTz(), rideList("fitness_program"), listLogs({ limit: ALL_LOGS }), listHorses(), getUnits()]);
  const today = todayIn(tz);
  const fit = logs.rows.filter((l) => l.kind === "fitness");
  const doneOn = new Map<string, string>();
  for (const l of fit) if (l.what && !doneOn.has(l.what)) doneOn.set(l.what, l.on_date);
  const list = programs.rows.map((p) => ({ key: p.key, label: p.label, why: p.detail.why ?? "", sessions: p.detail.sessions ?? [] }));
  const prog = list.find((p) => p.key === sp.p) ?? list.find((p) => p.sessions.some((s) => doneOn.has(fitnessWhat(p.label, s)))) ?? list[0];
  const done = prog?.sessions.filter((s) => doneOn.has(fitnessWhat(prog.label, s))).length ?? 0;
  const next = prog?.sessions.find((s) => !doneOn.has(fitnessWhat(prog.label, s)));
  return (
    <>
      <PageHeader title="Fitness" sub="Your horse's recent work, and short workouts for you. Stop if anything hurts, and check with your doctor if you have an injury." />
      {logs.failed ? <ErrorState title="Your log didn't load." body="Reload the page to try again." /> : (
        <Workload logs={logs.rows} names={new Map(horses.rows.map((h) => [h.id, callName(h)]))} today={today} units={units} />
      )}
      <h2 className="mb-3 mt-8">Rider fitness</h2>
      {programs.failed || logs.failed ? <ErrorState title="The programs didn't load." body="Reload the page to try again." /> : !prog ? (
        <EmptyState icon="calendar" title="No programs right now" body="You can still log your own workouts on the Log page." action={{ label: "Log a workout", href: "/ride/log" }} />
      ) : (
        <>
          <nav aria-label="Programs" className="mb-5 flex flex-wrap gap-2">
            {list.map((p) => (
              <Link key={p.key} href={`/ride/fitness?p=${p.key}`} aria-current={p.key === prog.key ? "page" : undefined}
                className={`inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline ${p.key === prog.key ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>
                {p.label}
              </Link>
            ))}
          </nav>
          <Card className="mb-4 grid gap-3">
            <h3>{prog.label}</h3>
            <p className="text-muted">{prog.why}</p>
            <ProgressBar pct={prog.sessions.length ? Math.round((done / prog.sessions.length) * 100) : 0} label={`${prog.label} progress`} words={`${done} of ${prog.sessions.length} sessions done`} met={done > 0 && done === prog.sessions.length} />
          </Card>
          <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label={`${prog.label} sessions`}>
            {prog.sessions.map((s) => {
              const when = doneOn.get(fitnessWhat(prog.label, s));
              return (
                <li key={s.day} className={`grid content-start gap-2 rounded-[16px] border p-4 ${next?.day === s.day ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold">Day {s.day}: {s.title}</p>
                    {when ? <Badge tone="ok">Done {shortDate(when, today)}</Badge> : next?.day === s.day ? <Badge tone="teal">Up next</Badge> : null}
                  </div>
                  <p className="text-[15px] text-muted">Week {Math.ceil(s.day / SESSIONS_PER_WEEK)} · about {s.minutes} min</p>
                  <ul className="list-disc pl-5 text-[15px]">{s.moves.map((m) => <li key={m}>{m}</li>)}</ul>
                  <FitnessLog program={prog.key} day={s.day} label={`${prog.label} day ${s.day}`} done={Boolean(when)} />
                </li>
              );
            })}
          </ol>
        </>
      )}
      {fit.length > 0 && <p className="mt-5 text-muted">{fit.length} fitness {fit.length === 1 ? "session" : "sessions"} logged in all. They count toward your streak and badges.</p>}
    </>
  );
}
