import { clock } from "@/lib/events-core";
import type { RunTimes } from "../domain/splits";

/** The timer's extras for one run on the live board. Shows nothing when there is nothing. */
export function Splits({ run, tz, onCourse }: { run: RunTimes | undefined; tz: string; onCourse?: boolean }) {
  const since = onCourse && run?.startedAt ? `On course since ${clock(run.startedAt, tz)}` : null;
  if (!since && !run?.splits.length) return null;
  return (
    <span className="block text-[13.5px] font-normal text-muted num">
      {since && <span className="block">{since}</span>}
      {run?.splits.map((s) => <span key={s.no} className="mr-3 inline-block">Split {s.no} {s.seconds.toFixed(3)}</span>)}
    </span>
  );
}
