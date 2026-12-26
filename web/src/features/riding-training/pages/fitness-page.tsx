import type { Metadata } from "next";
import Link from "next/link";
import { FitnessLog } from "../components/ride/fitness-log";
import { ProgressBar } from "../components/ride/progress-bar";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { shortDate, todayIn } from "@/lib/care-dates";
import { listLogs } from "../data/rides";
import { FITNESS_BY_KEY, FITNESS_PROGRAMS, fitnessWhat } from "../config/ride-exercises";
import { getTz } from "@core/config/tz";

import { need } from "@core/data/need";

const SESSIONS_PER_WEEK = 3;
const ALL_LOGS = 2000;

export const fitnessMetadata: Metadata = { title: "Rider fitness" };

export async function FitnessPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const logs = await listLogs({ limit: ALL_LOGS });
  const fit = logs.rows.filter((l) => l.kind === "fitness");
  const doneOn = new Map<string, string>();
  for (const l of fit) if (l.what && !doneOn.has(l.what)) doneOn.set(l.what, l.on_date);
  const prog = FITNESS_BY_KEY.get(sp.p ?? "") ?? FITNESS_PROGRAMS.find((p) => p.sessions.some((s) => doneOn.has(fitnessWhat(p, s)))) ?? need(FITNESS_PROGRAMS[0], "fitness programs");
  const done = prog.sessions.filter((s) => doneOn.has(fitnessWhat(prog, s))).length;
  const next = prog.sessions.find((s) => !doneOn.has(fitnessWhat(prog, s)));
  return (
    <>
      <PageHeader title="Rider fitness" sub="Three 4-week programs, 3 short sessions a week, no gym needed. Stop if anything hurts, and check with your doctor if you have an injury." />
      <nav aria-label="Programs" className="mb-5 flex flex-wrap gap-2">
        {FITNESS_PROGRAMS.map((p) => (
          <Link key={p.key} href={`/ride/fitness?p=${p.key}`} aria-current={p.key === prog.key ? "page" : undefined}
            className={`inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline ${p.key === prog.key ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>
            {p.title}
          </Link>
        ))}
      </nav>
      <Card className="mb-4 grid gap-3">
        <h2>{prog.title}</h2>
        <p className="text-muted">{prog.why}</p>
        <ProgressBar pct={Math.round((done / prog.sessions.length) * 100)} label={`${prog.title} progress`} words={`${done} of ${prog.sessions.length} sessions done`} met={done === prog.sessions.length} />
      </Card>
      <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label={`${prog.title} sessions`}>
        {prog.sessions.map((s) => {
          const when = doneOn.get(fitnessWhat(prog, s));
          return (
            <li key={s.day} className={`grid content-start gap-2 rounded-[16px] border p-4 ${next?.day === s.day ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">Day {s.day}: {s.title}</p>
                {when ? <Badge tone="ok">Done {shortDate(when, today)}</Badge> : next?.day === s.day ? <Badge tone="teal">Up next</Badge> : null}
              </div>
              <p className="text-[15px] text-muted">Week {Math.ceil(s.day / SESSIONS_PER_WEEK)} · about {s.minutes} min</p>
              <ul className="list-disc pl-5 text-[15px]">{s.moves.map((m) => <li key={m}>{m}</li>)}</ul>
              <FitnessLog program={prog.key} day={s.day} label={`${prog.title} day ${s.day}`} done={Boolean(when)} />
            </li>
          );
        })}
      </ol>
      {fit.length > 0 && <p className="mt-5 text-muted">{fit.length} fitness {fit.length === 1 ? "session" : "sessions"} logged in all. They count toward your streak and badges.</p>}
    </>
  );
}
