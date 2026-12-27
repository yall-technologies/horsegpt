import { ErrorState } from "@core/ui";
import { staffSellerView } from "@features/plans-billing/server";
import { sellerStartOverAction } from "../services/seller-start-over-action";
import { Section, day } from "./bits";
import { ReasonForm } from "./reason-form";

const STATES = {
  none: "Not set up.", started: "Started with Stripe, not finished.", needs: "Stripe needs something more from them.",
  checking: "Stripe is checking their details.", ready: "Cleared by Stripe.", blocked: "Stripe has closed their account.",
};

/** Card payments of a member who sells: where they stand, and the way to let them start over after Stripe closed their account. */
export async function MemberSeller({ userId }: { userId: string }) {
  const v = await staffSellerView(userId);
  if (v && !v.row) return null;
  return (
    <Section id="seller" title="Card payments as a seller">
      {!v ? <ErrorState title="Their card payments didn't load" body="Reload to try again." /> : (
        <div className="grid gap-3">
          <p>{STATES[v.state]}</p>
          {v.stuck && v.on && (
            <div className="grid gap-2 rounded-[12px] border border-line px-3 py-3">
              <p className="text-[15px] text-muted">Starting over sets the closed account aside for good. They sign up with Stripe again themselves, or a linked parent does for a seller under 18. You can&rsquo;t choose who gets paid.</p>
              <ReasonForm action={sellerStartOverAction} hidden={{ user_id: userId }} idPrefix="seller"
                buttons={[{ value: "over", label: "Let them start over", confirm: "Tap again to start over" }]} />
            </div>
          )}
          {v.starts.length > 0 && (
            <div className="grid gap-1">
              <h3 className="text-[16px]">Started over by staff</h3>
              <ul className="grid gap-1 text-[15px]">
                {v.starts.map((s) => <li key={s.at} className="long-text"><span className="tabular-nums">{day(s.at)}</span> · <span data-no-translate>{s.by ?? "Staff"}: {s.reason}</span></li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
