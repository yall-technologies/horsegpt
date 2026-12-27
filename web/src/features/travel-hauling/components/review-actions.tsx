import type { Review, ReviewKind } from "../data/reviews";
import type { FormResult } from "../domain/form";
import { ReportReview } from "./report-review";
import { TripRemove } from "./trip-remove";

/** Under a review: its writer deletes it, staff hide it, everyone else reports it. */
export function ReviewActions({ r, kind, staff, drop, fields }: {
  r: Review; kind: ReviewKind; staff: boolean; drop: (s: FormResult, f: FormData) => Promise<FormResult>; fields: Record<string, string>;
}) {
  if (!r.mine && !staff) return <ReportReview kind={kind} id={r.id} />;
  return <TripRemove action={drop} fields={{ review: r.id, ...fields }} label={r.mine ? "Delete my review" : "Hide this review"} confirmLabel="Tap again to do it" />;
}
