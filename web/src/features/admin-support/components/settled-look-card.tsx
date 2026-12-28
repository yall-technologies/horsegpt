import Link from "next/link";
import { REASON_LABEL } from "@features/trust-safety";
import { Badge, Card } from "@core/ui";
import { REPORTED_KIND } from "../domain/reported-kind";
import type { SettledLook } from "../server/fair-decisions";
import { when } from "./bits";

/** One second look staff already answered: what the member asked, what was decided, by whom and why. */
export function SettledLookCard({ look }: { look: SettledLook }) {
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{REPORTED_KIND[look.target_kind] ?? look.target_kind}</Badge>
        <span className="text-[17px] font-semibold long-text">{look.owner_name ?? "Not recorded"}</span>
        {look.target_kind === "post" && <Link href={`/feed/${look.target_id}`} className="inline-flex min-h-11 items-center">Open the post</Link>}
        <Badge tone={look.put_back ? "ok" : "neutral"}>{look.put_back ? "Put back" : "Kept hidden"}</Badge>
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-[15px] sm:grid-cols-[max-content_1fr]">
        <dt className="font-semibold">Reported for</dt><dd>{REASON_LABEL[look.reason] ?? look.reason}</dd>
        <dt className="font-semibold">Member says</dt><dd className="whitespace-pre-wrap long-text">{look.ask_note ?? "No reason given"}</dd>
        <dt className="font-semibold">Decided by</dt><dd>{look.decided_by_name ?? "Not recorded"}</dd>
        <dt className="font-semibold">Why</dt><dd className="whitespace-pre-wrap long-text">{look.staff_note ?? "No reason given"}</dd>
        <dt className="font-semibold">Settled</dt><dd className="tabular-nums">{when(look.decided_at)}</dd>
      </dl>
    </Card>
  );
}
