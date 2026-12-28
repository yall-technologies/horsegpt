import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { listComments } from "../../data/comments";
import { reviewsForLog } from "../../data/reviews";
import { videoRules, videoSwitches } from "../../data/rules";
import { signedUrls } from "../../data/signed-urls";
import type { VideoLog } from "../../data/video-logs";
import { RunPlayer } from "../player/run-player";
import { ReviewResult } from "../review-result";
import { voicePaths } from "./player-bits";

/** A plain ride video (no timed run): play it, comment on it, and see the AI feedback when there is some. */
export async function LegacyRide({ log, videoPath }: { log: VideoLog; videoPath: string }) {
  const [comments, reviews, rules, switches] = await Promise.all([listComments(log.id), reviewsForLog(log.id), videoRules(), videoSwitches()]);
  const review = reviews[0] ?? null;
  const urls = await signedUrls([videoPath, ...voicePaths(comments.rows), ...(review ? review.result.frames.map((f) => f.path) : [])]);
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title={`${log.horseName ?? "Ride"}: ${log.kind === "run" ? "run" : "ride"} video`}
        sub={<>{longDate(log.onDate)}{log.what ? ` · ${log.what}` : ""}{log.mine ? "" : " · shared with you"}</>} />
      {comments.failed && <div className="mb-4"><ErrorState title="Comments didn't load." body="Reload the page to try again." /></div>}
      <RunPlayer key={log.id} logId={log.id} videoUrl={urls[videoPath] ?? null} comments={comments.rows} voiceUrls={urls} canDelete={log.mine} canComment speeds={rules.speeds}
        voiceSeconds={switches.voice ? rules.voiceSeconds : null} canAskFrame={false} audienceNote="People this horse's training is shared with can see these comments." run={null} />
      <section aria-labelledby="ai" className="mt-8 grid max-w-[1000px] gap-4">
        <h2 id="ai" className="text-[21px]">AI feedback</h2>
        {review ? (
          <ReviewResult review={{ ...review, result: { ...review.result, video_path: null } }} urls={urls} />
        ) : (
          <div className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
            <p>No AI feedback on this video yet.</p>
            {log.mine && <div><ButtonLink href={`/video/new/ride${log.animalId ? `?horse=${log.animalId}` : ""}`} icon="video">Get AI feedback on a ride</ButtonLink></div>}
          </div>
        )}
      </section>
    </>
  );
}
