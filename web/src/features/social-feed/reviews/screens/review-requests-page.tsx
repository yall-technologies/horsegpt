import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { myReviewRequests } from "../review-data";
import { AnswerReviewShare } from "../review-share-forms";
import { LoadFailed } from "../../posts/states";

export const reviewRequestsMetadata: Metadata = { title: "Share your reviews?" };

// SO-26: reviews you wrote that the member wants to share as a post. Nothing posts without your yes.
export async function ReviewRequestsScreen() {
  const list = await myReviewRequests();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Share your reviews?" sub="Members you reviewed would like to share what you wrote as a post, with you tagged." />
      {list.state === "missing" ? <EmptyState icon="newsfeed" title="This isn't switched on yet" body="Nothing to do now." />
        : list.state === "error" ? <LoadFailed what="these requests" href="/feed/review-requests" />
        : list.rows.length === 0 ? <EmptyState icon="newsfeed" title="Nothing waiting" body="When a member asks to share your review, it shows here." />
        : (
          <ul className="grid gap-3" aria-label="Review share requests">
            {list.rows.map((r) => (
              <li key={r.review_id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                <p className="font-semibold">{r.seller_name ?? "A member"} · {r.rating} out of 5</p>
                {r.body && <p className="long-text">&ldquo;{r.body}&rdquo;</p>}
                <AnswerReviewShare reviewId={r.review_id} />
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
