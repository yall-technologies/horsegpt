import { Badge, Card } from "@core/ui";
import { whenText } from "@/lib/booking-core";
import { jobName, jobProblem, watchState, type JobWatchRow, type WatchState } from "../domain/job-words";
import { forgetJobAction } from "../services/forget-job-action";
import { StudioReasonForm } from "./studio-reason-form";

const SAYS: Record<WatchState, string> = {
  none: "No timed job has been checked yet.",
  silent: "The check itself has stopped, so this list may be out of date.",
  stopped: "Some timed jobs need a look.",
  fine: "Every timed job is running on time.",
};

export function TimedJobs({ rows, failed, now, tz }: { rows: JobWatchRow[]; failed: boolean; now: number; tz: string }) {
  const state = watchState(rows, now);
  const when = (iso: string | null) => (iso ? whenText(iso, tz) : "never seen");
  return (
    <section aria-labelledby="timed-jobs" className="mt-8">
      <h2 id="timed-jobs" className="text-[20px] font-semibold">Timed jobs</h2>
      <p className="mt-1 text-[15px] text-muted">{failed ? "The timed jobs didn't load. Try again." : SAYS[state]}</p>
      <ul className="mt-3 grid gap-3">
        {[...rows].sort((a, b) => Number(a.state === "ok") - Number(b.state === "ok")).map((r) => (
          <li key={r.id}>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{jobName(r.job_name)}</p>
                <Badge tone={r.state === "ok" ? "ok" : "danger"}>{r.state === "ok" ? "On time" : "Stopped"}</Badge>
              </div>
              {r.state !== "ok" && <p className="mt-1 text-[15px] text-ink">{jobProblem(r)}</p>}
              <p className="mt-1 text-[14px] text-muted">Last worked: {when(r.last_ok)}</p>
              {r.state === "gone" && <div className="mt-3"><StudioReasonForm action={forgetJobAction} hidden={{ id: r.id }} submit="It's meant to be gone" /></div>}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
