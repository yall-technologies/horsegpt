import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import type { RunDetail } from "../../domain/run-types";
import { AudiencePicker } from "./audience-picker";
import { CoachInvite } from "./coach-invite";
import type { RunData } from "./load-run";
import { ReportForm } from "./report-form";
import { ShareBar } from "./share-bar";

/** Who sees the run, sending it on, and telling staff about it. */
export function Sharing({ run, data }: { run: RunDetail; data: RunData }) {
  const { switches } = data;
  return (
    <>
      {(run.mine || run.parent) && (
        <AudiencePicker logId={run.log_id} value={run.audience} canShare={!run.mine || data.shareOk} hasHorse={Boolean(run.animal_id)} held={run.audience_held} everyoneOn={switches.everyone} />
      )}
      <ShareBar logId={run.log_id} />
      <div className="flex flex-wrap gap-2">
        {switches.compare && run.best_log && <ButtonLink href={`/video/compare?a=${run.log_id}&b=${run.best_log}`}>{run.mine ? "Compare to my best" : "Compare with the best run"}</ButtonLink>}
        {run.mine && switches.reels && <ButtonLink href={`/video/reels?run=${run.log_id}`} icon="video">Make a reel</ButtonLink>}
      </div>
      {run.animal_id && (
        <p><Link href={`/horses/${run.animal_id}`} className="inline-flex min-h-11 items-center">{run.following ? "You follow this horse. Open its page" : "Open this horse’s page to follow it"}</Link></p>
      )}
      {run.mine ? <CoachInvite logId={run.log_id} /> : <ReportForm logId={run.log_id} />}
    </>
  );
}
