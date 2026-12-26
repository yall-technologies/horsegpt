import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { CoachPlayer } from "./coach-player";
import { ReviewResult } from "./review-result";
import { listComments } from "../data/comments";
import { reviewsForLog } from "../data/reviews";
import { signedUrls } from "../data/signed-urls";
import { getVideoLog } from "../data/video-logs";
import { longDate } from "@/lib/care-dates";

export const runMetadata: Metadata = { title: "Ride video coaching" };

// Remote coaching on one ride video (a training log with a video): the rider and anyone the horse's
// training is shared with can play it, comment at a moment and draw on a paused frame. The AI feedback,
// when there is some, is on the same page.
export async function RunPage({ params }: { params: Promise<{ logId: string }> }) {
  const { logId } = await params;
  const log = await getVideoLog(logId);
  if (!log || !log.videoPath) notFound();
  const [comments, reviews] = await Promise.all([listComments(log.id), reviewsForLog(log.id)]);
  const review = reviews[0] ?? null;
  const urls = await signedUrls([log.videoPath, ...(review ? review.result.frames.map((f) => f.path) : [])]);
  const videoUrl = urls[log.videoPath] ?? null;
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title={`${log.horseName ?? "Ride"}: ${log.kind === "run" ? "run" : "ride"} video`}
        sub={<>{longDate(log.onDate)}{log.what ? ` · ${log.what}` : ""}{log.mine ? "" : " · shared with you"}</>} />
      {comments.failed && <div className="mb-4"><ErrorState title="Comments didn't load." body="Reload the page to try again." /></div>}
      <CoachPlayer logId={log.id} videoUrl={videoUrl} comments={comments.rows} canDelete={log.mine} />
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
