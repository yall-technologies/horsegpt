import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listDlq, listFailedNotices, listJobs } from "../server/read-graph";
import { replayDlqAction } from "../services/replay-dlq-action";
import { FailedNotices } from "./failed-notices";
import { failedJobName, failedJobReason, jobStatus } from "../domain/job-words";
import { TimedJobs } from "./timed-jobs";
import { StudioReasonForm } from "./studio-reason-form";

export const dlqMetadata: Metadata = { title: "Failed jobs" };

export async function DlqPage() {
  await requireStudioAdmin();
  const [rows, notices, canResend, jobs, tz] = await Promise.all([listDlq(), listFailedNotices(), readLiveFlag("notice_resend"), listJobs(), getTz()]);
  return (
    <>
      <PageHeader title="Failed jobs" sub="Run a failed job again after you write a reason." />
      <FailedNotices rows={notices.rows} canResend={canResend} />
      {rows.rows.length === 0 && notices.rows.length > 0 ? null : rows.rows.length === 0 ? <EmptyState icon="clock" title="Nothing has failed" body="A job that fails shows here, so you can run it again." />
        : (
          <ul className="grid gap-3">
            {rows.rows.map((r) => (
              <li key={r.dlq_uuid} className="min-w-0 rounded-[12px] border border-line p-4">
                <p className="long-text font-semibold">{failedJobName(r.dedupe_key)} · {jobStatus(r.status)}</p>
                <p className="text-[15px] text-muted">{failedJobReason(r.error)}</p>
                <details className="mb-3">
                  <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">Show the computer&rsquo;s own words</summary>
                  <p className="long-text text-[14px] text-muted">{r.dedupe_key}</p>
                  {r.error && <p className="long-text text-[14px] text-muted">{r.error}</p>}
                </details>
                <StudioReasonForm action={replayDlqAction} hidden={{ id: r.dlq_uuid }} submit="Run again" />
              </li>
            ))}
          </ul>
        )}
      <TimedJobs rows={jobs.rows} failed={jobs.state === "error"} now={jobs.readAt} tz={tz} />
    </>
  );
}
