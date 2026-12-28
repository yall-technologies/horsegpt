import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { PageHeader } from "@core/ui/page-header";
import { ReviewResult } from "./review-result";
import { SaveCareForm } from "./save-care-form";
import { careRecordForReview } from "@/lib/data/care-looks";
import { getReview } from "../data/reviews";
import { signedUrls } from "../data/signed-urls";
import { longDate, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { KINDS } from "../domain/kinds";

const QUESTION_SHOWN = 80;

export const lookMetadata: Metadata = { title: "AI look" };

// One saved look: the AI's answer, the pictures it saw (and the video, when you may play it), and the
// next steps: coaching page for a saved ride, "save to care records" for hoof, saddle, body and gait.
export async function LookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const review = await getReview(id);
  if (!review) notFound();
  const info = KINDS[review.kind];
  const [urls, tz, careId] = await Promise.all([
    signedUrls([...review.result.frames.map((f) => f.path), ...(review.result.video_path ? [review.result.video_path] : [])]),
    getTz(),
    info.careKind && review.mine ? careRecordForReview(review.id, info.careKind.kind) : Promise.resolve(null),
  ]);
  const when = longDate(ymdIn(review.createdAt, tz));
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title={info.title} sub={<>{review.horseName ?? "No horse picked"} · {when}{review.result.discipline ? ` · ${review.result.discipline}` : ""}</>}
        action={review.trainingLogId ? <ButtonLink href={`/video/${review.trainingLogId}`} variant="primary" icon="chat">Open coaching page</ButtonLink> : undefined}>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge tone="teal">AI look</Badge>
          {review.question && <Badge>Asked about: {review.question.slice(0, QUESTION_SHOWN)}</Badge>}
        </div>
      </PageHeader>
      <div className="grid max-w-[1000px] gap-5">
        <ReviewResult review={review} urls={urls} />
        {info.careKind && review.mine && review.animalId && (
          <section aria-labelledby="keep" className="grid gap-2 rounded-[16px] border border-line bg-card p-4 md:p-5">
            <h2 id="keep" className="text-[18px]">Keep it on {review.horseName}&apos;s record</h2>
            <p className="text-[15px] text-muted">Adds a {info.careKind.label.toLowerCase()} entry to the horse&apos;s care records, so your {info.careKind.area === "farrier" ? "farrier" : "vet"} and team can see it.</p>
            <SaveCareForm reviewId={review.id} label={`Save to ${review.horseName}'s care records`} already={Boolean(careId)} />
          </section>
        )}
        {review.kind === "ride" && !review.trainingLogId && review.mine && (
          <p className="text-[15px] text-muted">This ride wasn&apos;t saved to the training log. To share it with a coach, start a new ride feedback with &quot;Save this video to the training log&quot; ticked.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={review.kind === "markings" ? "/video/identify" : `/video/new/${review.kind}${review.animalId ? `?horse=${review.animalId}` : ""}`} icon="plus">Do another</ButtonLink>
          <ButtonLink href="/video" variant="ghost">All looks</ButtonLink>
        </div>
        <p className="text-[14px] text-muted">AI can be wrong. Use this as a second pair of eyes, not a replacement for your vet, farrier, saddle fitter or coach.</p>
      </div>
    </>
  );
}
