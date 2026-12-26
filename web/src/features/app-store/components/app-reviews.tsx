import { ErrorState } from "@core/ui/error-state";
import { readReviews } from "../services/app-reviews";
import { ReportAppForm } from "./report-form";
import { ReviewForm } from "./review-form";
import { Stars } from "./stars";

/** Stars, the member's own review, then what others said. */
export async function AppReviews({ app, canWrite }: { app: string; canWrite: boolean }) {
  const { rating, reviews } = await readReviews(app);
  const mine = reviews.rows.find((r) => r.mine) ?? null;
  const others = reviews.rows.filter((r) => !r.mine);
  return (
    <section aria-labelledby="reviews-h" className="grid gap-3">
      <h2 id="reviews-h">Reviews</h2>
      {rating && <p className="flex flex-wrap items-center gap-2"><Stars value={Number(rating.stars)} /><span className="num font-semibold">{Number(rating.stars).toFixed(1)}</span><span className="text-muted"><span className="num">{rating.reviews}</span> <span>{Number(rating.reviews) === 1 ? "review" : "reviews"}</span></span></p>}
      {reviews.state !== "ok" ? <ErrorState title="The reviews didn&rsquo;t load" body="Reload the page to try again." /> : (
        <>
          {canWrite && <ReviewForm key={mine?.updated_at ?? "new"} app={app} mine={mine} />}
          {others.length === 0 ? <p className="text-muted">{mine ? "Nobody else has reviewed it yet." : "No reviews yet."}</p> : (
            <ul className="grid gap-3">
              {others.map((r) => (
                <li key={r.id} className="grid gap-1.5 rounded-[16px] border border-line bg-card p-4">
                  <p className="flex flex-wrap items-center gap-2"><span className="long-text font-semibold">{r.name ?? "A member"}</span><Stars value={r.stars} /></p>
                  {r.words && <p className="long-text whitespace-pre-wrap">{r.words}</p>}
                  <ReportAppForm kind="review" id={r.id} label="Report this review" />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
