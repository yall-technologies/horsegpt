import { ActionButton } from "@/components/travel/action-button";
import { REASON_LABEL } from "@features/trust-safety";
import { Badge, Card } from "@core/ui";
import { decideReviewReportAction } from "../actions/decide-review-report";
import type { ReportedReview } from "../data/reviews";
import { StarsShow } from "./stars";

/** Staff only: one reported review, why it was reported, and the two answers. */
export function ReportedReviewCard({ r }: { r: ReportedReview }) {
  const fields = { kind: r.kind, review: r.review_id };
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap gap-2">{r.urgent && <Badge tone="warn">Urgent</Badge>}{r.reasons.map((x) => <Badge key={x}>{REASON_LABEL[x] ?? x}</Badge>)}</div>
      <h3 className="long-text text-[17px]">{r.kind === "haul" ? "Haul review" : "Stop review"}</h3>
      <p className="long-text text-muted">{r.by_name ?? "A member"} about {r.about_name ?? "a member"}</p>
      <StarsShow stars={r.stars} />
      {r.body && <p className="long-text whitespace-pre-line">{r.body}</p>}
      {r.notes.length > 0 && <ul className="grid gap-1 border-t border-line pt-2">{r.notes.map((n, i) => <li key={i} className="long-text">{n}</li>)}</ul>}
      <div className="flex flex-wrap gap-2">
        <ActionButton action={decideReviewReportAction} hidden={{ ...fields, hide: "1" }} label="Hide the review" busy="Saving…" variant="primary" />
        <ActionButton action={decideReviewReportAction} hidden={{ ...fields, hide: "0" }} label="Leave it up" busy="Saving…" />
      </div>
    </Card>
  );
}
