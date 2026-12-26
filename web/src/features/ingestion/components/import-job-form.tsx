"use client";
import { useId } from "react";
import { ReasonForm } from "@features/admin-support";
import { MS_PER_SECOND, PAGES, SECONDS } from "../config/limits";
import { setImportJobAction } from "../services/set-import-job-action";
import type { ImportJob } from "../server/read-scrapers";

/** On or off, pages for each run and seconds to wait, saved together with a reason. */
export function ImportJobForm({ job }: { job: ImportJob }) {
  const id = useId();
  return (
    <ReasonForm action={setImportJobAction} hidden={{ slug: job.slug }} idPrefix={id} rows={1}
      buttons={[{ value: "save", label: "Save", variant: "primary" }]}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="field">
          <label htmlFor={`${id}-on`}>This job</label>
          <select id={`${id}-on`} name="enabled" className="input" defaultValue={String(job.enabled)}>
            <option value="true">On</option>
            <option value="false">Off</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-pages`}>Pages for each run</label>
          <input id={`${id}-pages`} name="pages" className="input" type="number" inputMode="numeric" required
            min={PAGES.min} max={PAGES.max} step={1} defaultValue={job.rate_per_minute} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-seconds`}>Seconds to wait for a page</label>
          <input id={`${id}-seconds`} name="seconds" className="input" type="number" inputMode="numeric" required
            min={SECONDS.min} max={SECONDS.max} step={1} defaultValue={Math.round(job.timeout_ms / MS_PER_SECOND)} />
        </div>
      </div>
    </ReasonForm>
  );
}
