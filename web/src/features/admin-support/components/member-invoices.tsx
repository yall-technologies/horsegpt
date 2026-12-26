import { ErrorState } from "@core/ui";
import { dollars, refundState } from "../domain/staff-people";
import { memberInvoices } from "../server/staff";
import { refundRequestAction } from "../services/refund-request-action";
import { NotOnYet, Section, day } from "./bits";
import { ReasonForm } from "./reason-form";

const BILL_WORD: Record<string, string> = { paid: "Paid", failed: "Payment failed", open: "Not paid yet", void: "Canceled", uncollectible: "Written off" };

export async function MemberInvoices({ memberId }: { memberId: string }) {
  const { invoices, refunds } = await memberInvoices(memberId);
  const states = [invoices.state, refunds.state];
  return (
    <Section id="bills" title="Bills and refunds" sub="Asking for a refund moves no money. The Owner finishes it in Stripe.">
      {states.includes("error") ? <ErrorState title="Bills didn't load" body="Reload to try again." />
        : states.includes("missing") ? <NotOnYet what="Bills" />
        : invoices.rows.length === 0 ? <p className="text-muted">This member has no bills.</p>
        : (
          <ul className="grid gap-2">
            {invoices.rows.map((i) => {
              const s = refundState(i.id, i.gross_cents, refunds.rows);
              return (
                <li key={i.id} className="grid gap-1 rounded-[12px] border border-line bg-card px-3 py-2 text-[15px]">
                  <p className="font-semibold tabular-nums">{dollars(i.gross_cents)}, {BILL_WORD[i.status] ?? "Status not known"}, {day(i.paid_at ?? i.created_at)}</p>
                  {s.sent > 0 && <p>Refunded or on its way: {dollars(s.sent)}</p>}
                  {s.asked > 0 && <p className="font-semibold">Refund asked for: {dollars(s.asked)}. The money has not moved until the Owner finishes it in Stripe.</p>}
                  {i.status === "paid" && s.left > 0 && (
                    <details>
                      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Ask for a refund</summary>
                      <ReasonForm action={refundRequestAction} hidden={{ invoice: i.id }} idPrefix={`refund-${i.id}`} reasonLabel="Why (saved in the audit log)"
                        buttons={[{ value: "ask", label: "Ask for a refund", variant: "primary", confirm: "Tap again to ask" }]}>
                        <div className="field">
                          <label htmlFor={`refund-${i.id}-amount`}>Amount in dollars, up to {dollars(s.left)}</label>
                          <input id={`refund-${i.id}-amount`} name="amount" className="input min-h-11" inputMode="decimal" maxLength={14} required />
                        </div>
                      </ReasonForm>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </Section>
  );
}
