import { Badge, Card } from "@core/ui";
import { whenText } from "@/lib/booking-core";
import { inOrder, watchState, type JobWatchRow, type WatchState } from "../domain/job-words";

const SAYS: Record<WatchState, string> = {
  none: "No timed job has been checked yet.",
  silent: "The check itself has stopped, so this list may be out of date.",
  stopped: "Some timed jobs have left work undone.",
  fine: "No timed job has fallen behind.",
};

export function TimedJobs({ rows, failed, now, tz }: { rows: JobWatchRow[]; failed: boolean; now: number; tz: string }) {
  return (
    <section aria-labelledby="timed-jobs" className="mt-8">
      <h2 id="timed-jobs" className="text-[20px] font-semibold">Timed jobs</h2>
      <p className="mt-1 text-[15px] text-muted">{failed ? "The timed jobs didn't load. Try again." : SAYS[watchState(rows, now)]}</p>
      <ul className="mt-3 grid gap-3">
        {inOrder(rows).map((r) => (
          <li key={r.id}>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{r.label}</p>
                <Badge tone={r.state === "ok" ? "ok" : "danger"}>{r.state === "ok" ? "On time" : "Stopped"}</Badge>
              </div>
              <p className="mt-1 text-[14px] text-muted">
                {r.waiting_since ? <>Work waiting since: {whenText(r.waiting_since, tz)}</> : "Nothing is waiting."}
              </p>
            </Card>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[14px] text-muted">A job with nothing to do always shows on time. The nightly rebuild of the search index isn&apos;t watched.</p>
    </section>
  );
}
