import { EmptyState } from "@core/ui/empty-state";
import { longDate } from "@/lib/care-dates";
import { waitingClaims } from "../../data/admin-video";
import { answerClaimAction } from "../../actions/admin-claim-answer";
import { ReasonForm } from "./reason-form";
import { CARD, LoadFailed } from "./parts";

const DAY_LENGTH = 10;

export async function ClaimsTab() {
  const { rows, failed } = await waitingClaims();
  if (failed) return <LoadFailed />;
  if (!rows.length) return <EmptyState icon="check" title="No claims waiting" body="A claim waits here when the names on the draw don't match the member and horse." />;
  return (
    <ul className="grid gap-3">
      {rows.map((c) => (
        <li key={c.id} className={CARD}>
          <h2 className="long-text text-[17px]">{c.event_name}, draw {c.draw_no}</h2>
          <p className="long-text text-[15px]">On the draw: {c.horse_name ?? "no horse named"}, {c.rider_name ?? "no rider named"}.</p>
          <p className="long-text text-[15px]">Claimed by {c.claimer ?? "a member"} for {c.claimed_horse ?? "a horse no longer listed"} on {longDate(c.claimed_at.slice(0, DAY_LENGTH))}.</p>
          <ReasonForm action={answerClaimAction} hidden={{ clip: c.id }} done="The claim is answered. The member has been told."
            buttons={[{ label: "Yes, it's theirs", value: "yes" }, { label: "No", value: "no", variant: "danger" }]} />
          <p className="text-[14px] text-muted">If you say no, the member reads your reason.</p>
        </li>
      ))}
    </ul>
  );
}
