import { Card } from "@core/ui/card";
import type { Job } from "../domain/types";
import { JOB_STATUS, jobDates } from "./job-words";

// The job's days, place, head and who to call.
export function JobFacts({ job, on, loaded, back }: { job: Job; on: number; loaded: number; back: number }) {
  const facts: [string, string][] = [
    ["Status", JOB_STATUS[job.status]], ["Days", jobDates(job)], ["Place", job.place ?? "Not written down"], ["Used for", job.used_for ?? "Not set"],
    ["Head", job.head_wanted ? `${job.head_wanted} wanted, ${on} put on` : `${on} put on`], ["Loaded and back", `${loaded} loaded, ${back} back`], ["Who to call", job.contact ?? "Not written down"],
  ];
  return (
    <Card>
      <dl className="grid gap-3 sm:grid-cols-2">
        {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[14.5px] text-muted">{k}</dt><dd className="font-semibold long-text">{v}</dd></div>)}
      </dl>
      {job.notes && <p className="mt-3 whitespace-pre-wrap long-text">{job.notes}</p>}
    </Card>
  );
}
