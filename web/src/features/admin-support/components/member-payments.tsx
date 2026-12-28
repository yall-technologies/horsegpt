import { ErrorState } from "@core/ui";
import { memberPayments, type MemberPayment } from "../server/member-payments";
import { refundAction } from "../services/refund-action";
import { Section, day } from "./bits";
import { ReasonForm } from "./reason-form";

const DOLLAR = 100;
const KIND = { plan: "Plan", ticket: "Event ticket", lesson: "Lesson or video", gift: "Fundraiser gift" };
const STATUS: Record<string, string> = {
  requested: "Refund sent, no answer from Stripe yet", pending: "Refund on its way", succeeded: "Refunded", failed: "Refund failed", canceled: "Refund stopped",
};
const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / DOLLAR);

/** What this member paid, with a refund button on each, so support never needs the database or Stripe's own screen. */
export async function MemberPayments({ userId }: { userId: string }) {
  const paid = await memberPayments(userId);
  return (
    <Section id="payments" title="Payments and refunds" sub="Plans, event tickets, lessons and gifts paid by card.">
      {paid.state === "error" ? <ErrorState title="Payments didn't load" body="Reload to try again." />
        : paid.rows.length === 0 ? <p className="text-muted">Nothing paid yet.</p>
        : <ul className="grid gap-3">{paid.rows.map((p) => <Payment key={`${p.kind}-${p.id}`} p={p} />)}</ul>}
    </Section>
  );
}

function Payment({ p }: { p: MemberPayment }) {
  const open = p.refund_status === "requested" ? p.refund_id : null;
  return (
    <li className="grid gap-2 rounded-[12px] border border-line px-3 py-3 text-[15px]">
      <p className="flex flex-wrap items-baseline gap-x-3"><span className="font-semibold long-text">{p.title}</span><span className="ml-auto font-semibold tabular-nums">{money(p.paid_cents, p.currency)}</span></p>
      <p className="text-muted">{KIND[p.kind]} · {day(p.paid_at)}{p.refund_status ? ` · ${STATUS[p.refund_status] ?? p.refund_status}` : ""}{p.left_cents > 0 && p.left_cents < p.paid_cents ? ` ${money(p.paid_cents - p.left_cents, p.currency)} so far` : ""}</p>
      {open ? (
        <ReasonForm action={refundAction} hidden={{ open }} buttons={[{ value: "again", label: "Check again" }]} />
      ) : p.can_refund ? (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal">Give money back</summary>
          <ReasonForm action={refundAction} hidden={p.kind === "plan" ? { kind: p.kind, id: p.id } : { kind: p.kind, id: p.id, amount: String(p.left_cents / DOLLAR) }}
            buttons={[{ value: "refund", label: "Refund", variant: "danger", confirm: "Tap again to refund" }]}>
            {p.kind === "plan" ? (
              <div className="field">
                <label htmlFor={`amount-${p.id}`}>How much, in dollars</label>
                <input id={`amount-${p.id}`} name="amount" className="input" inputMode="decimal" required defaultValue={(p.left_cents / DOLLAR).toFixed(2)} />
                <span className="hint">Up to {money(p.left_cents, p.currency)}.</span>
              </div>
            ) : <p>Gives back all of it: {money(p.left_cents, p.currency)}.</p>}
          </ReasonForm>
        </details>
      ) : null}
    </li>
  );
}
