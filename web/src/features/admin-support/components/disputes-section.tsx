import Link from "next/link";
import { Badge } from "@core/ui";
import { disputeReason, disputeStatus } from "@features/plans-billing";
import { listDisputes } from "@features/plans-billing/server";
import { DataTable, Section, day, td, usd } from "./bits";

/** Disputed card charges on Admin Plans. Those that need an answer come first. */
export async function DisputesSection() {
  const { rows, error } = await listDisputes();
  return (
    <Section id="disputes" title="Disputed charges">
      {error ? <p role="alert" className="error-box">{error}</p>
        : rows.length === 0 ? <p className="text-muted">Nobody has disputed a charge.</p>
        : (
          <DataTable caption="Disputed charges" head={["Buyer", "Amount", "Why", "Status", "Answer by", ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>{r.buyer_name ?? "Not matched to a member"}</td>
                <td className={`${td} tabular-nums`}>{usd(r.amount_cents)}</td>
                <td className={td}>{disputeReason(r.reason)}</td>
                <td className={td}><Badge tone={r.status === "needs_response" ? "warn" : r.status === "won" ? "ok" : "neutral"}>{disputeStatus(r.status)}</Badge></td>
                <td className={`${td} tabular-nums`}>{day(r.respond_by)}</td>
                <td className={td}><Link href={`/admin/plans/disputes/${r.id}`} className="inline-flex min-h-11 items-center font-semibold">Open evidence<span className="sr-only"> for {r.buyer_name ?? r.stripe_ref}</span></Link></td>
              </tr>
            ))}
          </DataTable>
        )}
    </Section>
  );
}
