import { eventLedger, eventReport } from "@/lib/data/producer";
import { money } from "@/lib/producer-core";
import { ErrorState } from "@core/ui/error-state";
import { SettleBars, SettleReport } from "@features/producer-office/server";

export async function ReportSection({ eventId }: { eventId: string }) {
  const [rep, ledger] = await Promise.all([eventReport(eventId), eventLedger(eventId)]);
  if (rep.state === "error") return <ErrorState title="The report can't be made right now" body="Try again in a minute." />;
  const t = rep.rows.reduce((a, r) => ({ entries: a.entries + r.entries, scratched: a.scratched + r.scratched, fees: a.fees + Number(r.fees_cents), purse: a.purse + Number(r.purse_cents), paid: a.paid + Number(r.paid_out_cents) }), { entries: 0, scratched: 0, fees: 0, purse: 0, paid: 0 });
  const net = ledger.rows.reduce((a, l) => a + Number(l.amount_cents), 0);
  return (
    <div className="grid gap-4">
      <SettleReport eventId={eventId} />
      <h2>Event report</h2>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {[["Entries", String(t.entries)], ["Scratched", String(t.scratched)], ["Entry fees", money(t.fees)], ["Paid out (official)", money(t.paid)], ["Office balance", money(net)]].map(([k, v]) => (
          <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="text-[20px] font-bold num">{v}</dd></div>
        ))}
      </dl>
      <SettleBars rows={rep.rows} />
      {!rep.rows.length ? <p className="text-[15.5px] text-muted">No classes yet.</p> : (
        <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
          <table className="w-full border-collapse text-left text-[15.5px]">
            <caption className="sr-only">By class</caption>
            <thead className="bg-side text-[14px]"><tr>{["Class", "Entries", "Riders", "Scratched", "Fees", "Purse", "Paid out"].map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {rep.rows.map((r) => (
                <tr key={r.class_id} className="border-t border-line">
                  <td className="px-3 py-2">{r.class_name}</td><td className="px-3 py-2 num">{r.entries}</td><td className="px-3 py-2 num">{r.riders}</td><td className="px-3 py-2 num">{r.scratched}</td>
                  <td className="px-3 py-2 num">{money(r.fees_cents)}</td><td className="px-3 py-2 num">{money(r.purse_cents)}</td><td className="px-3 py-2 num">{money(r.paid_out_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
