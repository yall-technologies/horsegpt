import Link from "next/link";
import { classPurse, eventClasses, eventLedger } from "@/lib/data/producer";
import { LEDGER_KINDS, label, money, whenIn } from "@/lib/producer-core";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { addLedgerAction } from "../../../office-actions-event";
import { PayRiders } from "@features/producer-office/server";

export async function MoneySection({ eventId, tz }: { eventId: string; tz: string }) {
  const [ledger, classes] = await Promise.all([eventLedger(eventId), eventClasses(eventId)]);
  const purses = await Promise.all(classes.rows.map((c) => classPurse(c.id)));
  const sum = (k: (typeof LEDGER_KINDS)[number][0][]) => ledger.rows.filter((l) => k.includes(l.kind as never)).reduce((a, l) => a + Number(l.amount_cents), 0);
  const taken = sum(["cash_in", "check_in", "card_external"]);
  const out = sum(["payout", "refund", "expense"]);
  const net = ledger.rows.reduce((a, l) => a + Number(l.amount_cents), 0);
  return (
    <div className="grid gap-6">
      <PayRiders eventId={eventId} tz={tz} />
      <section aria-labelledby="lg-h" className="grid gap-3">
        <h2 id="lg-h">Office money book</h2>
        <p className="text-[15.5px] text-muted">Cash, checks and card payments taken on your own reader, and money paid out. Lines can&apos;t be edited; add a correction instead. HorseGPT doesn&apos;t process payments.</p>
        <dl className="grid grid-cols-3 gap-2" aria-label="Totals">
          {[["Taken in", money(taken)], ["Paid out", money(Math.abs(out))], ["Office balance", money(net)]].map(([k, v]) => (
            <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="text-[20px] font-bold num" data-testid={k === "Office balance" ? "ledger-net" : undefined}>{v}</dd></div>
          ))}
        </dl>
        <Card>
          <OfficeForm action={addLedgerAction} hidden={{ event: eventId }} submit="Add to the book" label="Add a money line">
            <div className="grid gap-3 md:grid-cols-4">
              <Field label="Kind" htmlFor="lg-kind"><Select id="lg-kind" name="kind" defaultValue="cash_in">{LEDGER_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              <Field label="Amount ($)" htmlFor="lg-amt"><TextInput id="lg-amt" name="amount" inputMode="decimal" required /></Field>
              <Field label="Who (optional)" htmlFor="lg-who"><TextInput id="lg-who" name="payer" maxLength={120} /></Field>
              <Field label="Note (optional)" htmlFor="lg-note"><TextInput id="lg-note" name="note" maxLength={500} /></Field>
            </div>
          </OfficeForm>
        </Card>
        {ledger.state === "error" ? <ErrorState title="The money book can't be read right now" body="Lines you added are safe. Try again in a minute." />
          : !ledger.rows.length ? <p className="text-[15.5px] text-muted">No money lines yet.</p> : (
            <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
              <table className="w-full border-collapse text-left text-[15.5px]">
                <caption className="sr-only">Money lines, newest first</caption>
                <thead className="bg-side text-[14px]"><tr><th scope="col" className="px-3 py-2">When</th><th scope="col" className="px-3 py-2">Kind</th><th scope="col" className="px-3 py-2">Who / note</th><th scope="col" className="px-3 py-2 text-right">Amount</th></tr></thead>
                <tbody>
                  {ledger.rows.map((l) => (
                    <tr key={l.id} className="border-t border-line">
                      <td className="px-3 py-2 num">{whenIn(l.recorded_at, tz)}</td>
                      <td className="px-3 py-2">{label(LEDGER_KINDS, l.kind)}</td>
                      <td className="px-3 py-2">{[l.payer_name, l.note].filter(Boolean).join(" · ")}</td>
                      <td className="px-3 py-2 text-right num">{money(l.amount_cents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </section>

      <section aria-labelledby="pu-h" className="grid gap-3">
        <h2 id="pu-h">Purses by class</h2>
        {!classes.rows.length ? <p className="text-[15.5px] text-muted">No classes yet.</p> : (
          <ul className="grid gap-2">
            {classes.rows.map((c, i) => {
              const p = purses[i];
              return (
                <li key={c.id} className="rounded-[12px] border border-line bg-card px-3 py-2">
                  <p><strong>{c.name}</strong>: {p ? <>{p.entries} entries, {money(p.gross_cents)} fees, {money(p.office_cents)} office, {money(p.added_cents)} added, purse <strong className="num">{money(p.purse_cents)}</strong>.
                    {p.nbha_rule_ok === false ? " Outside the NBHA payout rule." : p.nbha_rule_ok ? " Meets the NBHA payout rule." : ""}</> : "Purse not available."}</p>
                  {p && <p className="text-[15px]"><Link className="underline" href={`/tools/payout?${new URLSearchParams({ entries: String(p.entries), fee: String(c.entry_fee_cents / 100), office: String(c.office_fee_cents / 100), added: String(c.added_money_cents / 100), payback: String(c.payback_pct ?? 100), divisions: String(c.division_count), places: String(c.places_paid ?? 4) })}`}>Open {c.name} in the payout calculator</Link></p>}
                </li>
              );
            })}
          </ul>
        )}
        <p><Link href="/tools/payout" className="underline">Try other numbers in the payout calculator</Link>.</p>
      </section>
    </div>
  );
}
