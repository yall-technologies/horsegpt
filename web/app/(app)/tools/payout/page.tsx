import type { Metadata } from "next";
import { payoutCalc } from "@/lib/data/producer";
import { defaultDivisionSplit, defaultPlacePcts, money, parseMoney, parsePct, parsePctList, splitCents } from "@/lib/producer-core";
import { PageHeader } from "@core/ui/page-header";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select, TextInput } from "@/components/care/fields";
import { buttonClass } from "@core/ui/button";
import { percentOf } from "@core/money/split";

export const metadata: Metadata = { title: "Payout calculator" };

type SP = { entries?: string; fee?: string; office?: string; added?: string; payback?: string; divisions?: string; places?: string; div_pcts?: string; place_pcts?: string };

// Payout and purse calculator for any member: entries x fee, office charge, added money, payback,
// divisions and places. The numbers come from the same database functions the show office uses.
export default async function PayoutPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const asked = sp.entries != null && sp.fee != null;
  const entries = Math.max(0, Math.min(5000, Math.round(Number(sp.entries ?? 0)) || 0));
  const fee = parseMoney(sp.fee);
  const office = parseMoney(sp.office);
  const added = parseMoney(sp.added);
  const payback = parsePct(sp.payback, 100);
  const divisions = Math.max(1, Math.min(6, Number(sp.divisions ?? 4) || 1));
  const places = Math.max(1, Math.min(20, Number(sp.places ?? 4) || 1));
  const divPcts = sp.div_pcts ? parsePctList(sp.div_pcts, divisions) : defaultDivisionSplit(divisions);
  const placePcts = sp.place_pcts ? parsePctList(sp.place_pcts, places) : defaultPlacePcts(places);
  let problem: string | null = null;
  if (asked) {
    if (fee == null || fee < 0 || office == null || office < 0 || added == null || added < 0) problem = "Fees and added money should be dollar amounts, like 50.";
    else if (office > fee) problem = "The office charge can't be more than the entry fee.";
    else if (payback == null) problem = "Payback should be a percent from 0 to 100.";
    else if (!divPcts) problem = `The division split needs ${divisions} percents that add up to 100.`;
    else if (!placePcts) problem = `The place split needs ${places} percents that add up to 100.`;
  }
  const r = asked && !problem ? await payoutCalc(entries, fee!, office!, added!, payback!) : null;
  const shares = r?.ok ? splitCents(Number(r.data.purse_cents), divPcts!) : [];
  return (
    <div className="mx-auto grid max-w-[860px] gap-5">
      <PageHeader title="Payout calculator" sub="Work out the purse, each division's share and what each place pays. Checks the NBHA payout rule too." />
      <Card>
        <form method="get" className="grid gap-4" aria-label="Payout numbers">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Field label="Entries" htmlFor="pc-n"><TextInput id="pc-n" name="entries" inputMode="numeric" required defaultValue={sp.entries ?? ""} placeholder="120" /></Field>
            <Field label="Entry fee ($)" htmlFor="pc-fee"><TextInput id="pc-fee" name="fee" inputMode="decimal" required defaultValue={sp.fee ?? ""} placeholder="50" /></Field>
            <Field label="Office charge ($)" htmlFor="pc-office"><TextInput id="pc-office" name="office" inputMode="decimal" defaultValue={sp.office ?? ""} placeholder="10" /></Field>
            <Field label="Added money ($)" htmlFor="pc-added"><TextInput id="pc-added" name="added" inputMode="decimal" defaultValue={sp.added ?? ""} placeholder="0" /></Field>
            <Field label="Payback (%)" htmlFor="pc-pay"><TextInput id="pc-pay" name="payback" inputMode="decimal" defaultValue={sp.payback ?? "100"} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Field label="Divisions" htmlFor="pc-div"><Select id="pc-div" name="divisions" defaultValue={String(divisions)}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n === 1 ? "One (no divisions)" : `${n}D`}</option>)}</Select></Field>
            <Field label="Places paid per division" htmlFor="pc-pl"><TextInput id="pc-pl" name="places" inputMode="numeric" defaultValue={String(places)} /></Field>
            <Field label="Division split (%)" htmlFor="pc-dp"><TextInput id="pc-dp" name="div_pcts" defaultValue={sp.div_pcts ?? ""} placeholder={defaultDivisionSplit(divisions).join(", ")} /></Field>
            <Field label="Place split (%)" htmlFor="pc-pp"><TextInput id="pc-pp" name="place_pcts" defaultValue={sp.place_pcts ?? ""} placeholder={defaultPlacePcts(places).join(", ")} /></Field>
          </div>
          <button type="submit" className={buttonClass("primary", "md", "justify-self-start")}>Work it out</button>
        </form>
      </Card>

      {problem && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-4 py-3 font-semibold">{problem}</p>}
      {r && !r.ok && <ErrorState title="The calculator isn't answering right now" body={r.error} />}
      {r?.ok && (
        <section aria-labelledby="pc-res" className="grid gap-4">
          <h2 id="pc-res">The money</h2>
          <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {[["Entry fees taken", money(r.data.gross_cents)], ["Office keeps", money(r.data.office_cents)], ["Added", money(added)], ["Purse", money(r.data.purse_cents)]].map(([k, v]) => (
              <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="text-[22px] font-bold num" data-testid={k === "Purse" ? "purse" : undefined}>{v}</dd></div>
            ))}
          </dl>
          {r.data.nbha == null ? null : r.data.nbha
            ? <p className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 font-semibold">Meets the NBHA payout rule.</p>
            : <p className="rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3 font-semibold">Outside the NBHA payout rule: at least 75% of each fee to the jackpot and at most 25% office, or 70/30 with $1,000 or more added.</p>}
          <div className="grid gap-3 md:grid-cols-2">
            {shares.map((s, i) => (
              <div key={i} tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
                <table className="w-full border-collapse text-left text-[15.5px]">
                  <caption className="bg-side px-3 py-2 text-left font-semibold">{divisions > 1 ? `${i + 1}D` : "Payout"}: {money(s)} ({divPcts![i]}%)</caption>
                  <thead className="text-[14px]"><tr><th scope="col" className="px-3 py-2">Place</th><th scope="col" className="px-3 py-2">Share</th><th scope="col" className="px-3 py-2 text-right">Pays</th></tr></thead>
                  <tbody>
                    {placePcts!.map((p, j) => (
                      <tr key={j} className="border-t border-line"><td className="px-3 py-2 num">{j + 1}</td><td className="px-3 py-2 num">{p}%</td><td className="px-3 py-2 text-right num">{money(percentOf(s, p))}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
          <p className="text-[15px] text-muted">Ties share the money of the places they cover. Cents that round off stay with 1D.</p>
        </section>
      )}
    </div>
  );
}
