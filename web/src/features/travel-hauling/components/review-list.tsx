import { longDate, ymdIn } from "@/lib/care-dates";
import type { Review } from "../data/reviews";
import { StarsShow } from "./stars";

export function ReviewList({ reviews, tz, action }: { reviews: Review[]; tz: string; action?: (r: Review) => React.ReactNode }) {
  return (
    <ul className="grid gap-3">
      {reviews.map((r) => (
        <li key={r.id} className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
          <StarsShow stars={r.stars} />
          {r.body && <p className="long-text whitespace-pre-line">{r.body}</p>}
          <p className="text-[15px] text-muted">{r.mine ? "You" : r.by_name ?? "A member"}, {longDate(ymdIn(r.created_at, tz))}</p>
          {action?.(r)}
        </li>
      ))}
    </ul>
  );
}
