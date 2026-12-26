import { Badge } from "@core/ui";
import { whenWords } from "@core/admin/when";
import { MS_PER_SECOND } from "../config/limits";
import { exitWords, RULE_PAGES_SLUG } from "../domain/run-words";
import type { ImportJob } from "../server/read-scrapers";
import { ImportJobForm } from "./import-job-form";
import { LookAgainForm } from "./look-again-form";

/** One import: whether it is on, how its last run went, and the form to change it. */
export function ImportJobCard({ job, lastRan, due }: { job: ImportJob; lastRan: string | undefined; due: number | null }) {
  const runs = job.slug === RULE_PAGES_SLUG;
  return (
    <li className="grid gap-3 rounded-[12px] border border-line p-3 break-words">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[19px]">{job.label}</h2>
        <Badge tone={job.enabled ? "ok" : "neutral"}>{job.enabled ? "On" : "Off"}</Badge>
      </div>
      <p>{lastRan ? `Last ran ${whenWords(lastRan)} · ${exitWords(job.last_exit)}` : "Has never run"}</p>
      <p className="text-muted">Pages for each run: {job.rate_per_minute}. Seconds to wait for a page: {job.timeout_ms / MS_PER_SECOND}.</p>
      {!runs && <p className="text-muted">Nothing runs this job yet.</p>}
      <ImportJobForm job={job} />
      {runs && (
        <>
          <p>{due === null ? "The number of pages due couldn't load." : `Pages due now: ${due}. The next hourly run looks at them.`}</p>
          <LookAgainForm />
        </>
      )}
    </li>
  );
}
