import { SectionTitle } from "@/components/learn/parts";
import { LoadFailed } from "@/components/social/states";
import type { Course } from "@/lib/data/learn";
import { courseHref } from "@/lib/learn-core";
import { QuickForm } from "./quick-form";
import { ReportItem } from "./report-item";
import { When } from "./when";
import { removeReview, replyReview, saveReview } from "../actions/teach";
import { courseReviews, type Review } from "../data/together";
import { plural } from "../domain/program";

const STARS = [1, 2, 3, 4, 5];
const BODY_MAX = 1000;

function One({ review }: { review: Review }) {
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <p className="font-semibold">{plural(review.stars, "star")} · {review.mine ? "You" : review.author_name} <span className="font-normal text-muted">· <When iso={review.created_at} time={false} /></span></p>
      {review.body && <p className="whitespace-pre-line long-text">{review.body}</p>}
      {review.reply && <p className="whitespace-pre-line rounded-[12px] border border-line bg-side p-3 long-text"><span className="block font-semibold">The teacher replied</span>{review.reply}</p>}
      {review.can_reply && (
        <QuickForm action={replyReview} hidden={{ review_id: review.id }} label="Save reply" variant="secondary" size="sm" keep>
          <div className="field"><label htmlFor={`reply-${review.id}`}>Your reply as the teacher</label>
            <textarea id={`reply-${review.id}`} name="reply" rows={2} maxLength={BODY_MAX} className="input resize-y py-3" defaultValue={review.reply ?? ""} /></div>
        </QuickForm>
      )}
      {!review.mine && <ReportItem kind="review" id={review.id} what="this review" />}
    </li>
  );
}

export async function CourseReviews({ course }: { course: Course }) {
  const reviews = await courseReviews(course.id);
  if (reviews.state === "missing") return null;
  if (reviews.state === "error") return <LoadFailed what="the reviews" href={courseHref(course.slug)} />;
  const rows = reviews.rows;
  if (!rows.length && course.mine) return null;
  const mine = rows.find((r) => r.mine);
  const average = rows.length ? (rows.reduce((sum, r) => sum + r.stars, 0) / rows.length).toFixed(1) : null;
  return (
    <section id="reviews" aria-labelledby="reviews-h" className="grid gap-3">
      <SectionTitle icon="book"><span id="reviews-h">Reviews</span></SectionTitle>
      <p className="text-muted">{average ? `${average} of 5 stars from ${plural(rows.length, "review")}` : "No reviews yet. Yours can be the first."}</p>
      {rows.length > 0 && <ul className="grid gap-3">{rows.map((r) => <One key={r.id} review={r} />)}</ul>}
      {!course.mine && (
        <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <h3 className="font-bold">{mine ? "Change your review" : "Write a review"}</h3>
          <p className="text-[15px] text-muted">Finish at least one lesson first.</p>
          <QuickForm key={mine?.id ?? "new"} action={saveReview} hidden={{ course_id: course.id }} label={mine ? "Save review" : "Post review"} variant="secondary" keep>
            <fieldset className="grid gap-1">
              <legend className="mb-1 font-semibold">How many stars?</legend>
              <div className="flex flex-wrap gap-2">
                {STARS.map((n) => (
                  <label key={n} className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-line px-3 font-semibold">
                    <input type="radio" name="stars" value={n} defaultChecked={mine?.stars === n} className="h-6 w-6 accent-[var(--color-teal)]" />{plural(n, "star")}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="field"><label htmlFor={`review-${course.id}`}>What did you think? (optional)</label>
              <textarea id={`review-${course.id}`} name="body" rows={3} maxLength={BODY_MAX} className="input resize-y py-3" defaultValue={mine?.body ?? ""} /></div>
          </QuickForm>
          {mine && <QuickForm action={removeReview} hidden={{ course_id: course.id }} label="Remove my review" confirm="Tap again to remove" variant="ghost" size="sm" />}
        </div>
      )}
    </section>
  );
}
