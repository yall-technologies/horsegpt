import type { ReactNode } from "react";
import type { DisputePack } from "@features/plans-billing";
import { disputeReason, disputeStatus } from "@features/plans-billing";
import { day, num, usd, when } from "./bits";

type Fact = [label: string, value: ReactNode];

function Facts({ title, rows }: { title: string; rows: Fact[] }) {
  return (
    <section className="grid gap-2">
      <h2 className="text-[17px]">{title}</h2>
      <dl className="grid gap-x-4 gap-y-1.5 rounded-[16px] border border-line bg-card p-4 sm:grid-cols-[200px_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents"><dt className="text-muted">{label}</dt><dd className="long-text min-w-0">{value || "Not recorded"}</dd></div>
        ))}
      </dl>
    </section>
  );
}

/** Every record behind one disputed charge, in the order Stripe asks for it. */
export function DisputeFacts({ pack: p }: { pack: DisputePack }) {
  return (
    <div className="grid gap-5">
      <Facts title="The dispute" rows={[
        ["Amount", usd(p.dispute.amount_cents)], ["Why", disputeReason(p.dispute.reason)], ["Status", disputeStatus(p.dispute.status)],
        ["Opened", when(p.dispute.opened_at)], ["Answer by", when(p.dispute.respond_by)], ["Stripe dispute", p.dispute.reference],
        ["Stripe charge", p.dispute.charge], ["Stripe payment", p.dispute.payment_intent],
      ]} />
      {p.buyer && <Facts title="The buyer" rows={[
        ["Name", p.buyer.name], ["Email", p.buyer.email], ["Member number", num(p.buyer.member_no)], ["Joined", when(p.buyer.joined_at)],
        ["Last signed in", when(p.buyer.last_sign_in_at)],
      ]} />}
      {p.sale && <Facts title="What they bought" rows={[
        ["Item", p.sale.what], ["Paid", `${usd(p.sale.amount_cents)}, ${when(p.sale.paid_at)}`], ["Reference", p.sale.reference],
        ["Covers", p.sale.covers_from ? `${day(p.sale.covers_from)} to ${day(p.sale.covers_to)}` : null],
        ["Receipt", p.sale.receipt_url && <a href={p.sale.receipt_url} target="_blank" rel="noreferrer">Open the receipt</a>],
      ]} />}
      {p.consent && <Facts title="What they agreed to" rows={[
        ["Agreed", when(p.consent.agreed_at)], ["Wording", p.consent.text], ["Wording version", p.consent.version], ["Fingerprint", p.consent.text_hash],
      ]} />}
      {p.use && <Facts title="Use after paying" rows={[
        [p.use.what, num(p.use.count)], ["First", when(p.use.first_at)], ["Last", when(p.use.last_at)],
      ]} />}
      {p.cancel && <Facts title="Cancelling" rows={[["Asked to cancel", when(p.cancel.asked_at)], ["Ended", when(p.cancel.ended_at)]]} />}
      {p.refunds.length > 0 && <Facts title="Refunds" rows={p.refunds.map((r) => [when(r.at), `${usd(r.amount_cents)}, ${r.status}`])} />}
      {p.support.length > 0 && <Facts title="Plan questions to support" rows={p.support.map((t) => [`Ticket ${t.ticket_no}`, `Sent ${when(t.opened_at)}, first answer ${when(t.first_reply_at)}`])} />}
    </div>
  );
}
