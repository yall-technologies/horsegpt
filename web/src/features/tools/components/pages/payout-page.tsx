import type { Metadata } from "next";
import { payoutCalc } from "@/lib/data/producer";
import { defaultDivisionSplit, defaultPlacePcts, money, parseMoney, parsePct, parsePctList } from "@/lib/producer-core";
import { PageHeader } from "@core/ui/page-header";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select, TextInput } from "@/components/care/fields";
import { buttonClass } from "@core/ui/button";
import { divisionMoney, nbhaPlan } from "../../domain/payout";
import { loadToolsRules } from "../../services/load-tools-rules";
import { DivisionTables } from "../payout/division-tables";
import { SidePotCard } from "../payout/side-pot-card";

export const payoutMetadata: Metadata = { title: "Payout calculator" };

type SP = { entries?: string; fee?: string; office?: string; added?: string; payback?: string; divisions?: string; places?: string; div_pcts?: string; place_pcts?: string; style?: string };

const MOST = { entries: 5000, divisions: 6, places: 20 };
const USUAL = { divisions: 4, places: 4 };
const CHOICES = Array.from({ length: MOST.divisions }, (_, i) => i + 1);
const within = (v: string | undefined, start: number, most: number) => Math.max(1, Math.min(most, Math.round(Number(v ?? start)) || 1));

// Payout and purse calculator for any member: entries x fee, office charge, added money, payback,
// divisions and places. The purse comes from the same database function the show office uses.
export async function PayoutPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rules = await loadToolsRules();
  const asked = sp.entries != null && sp.fee != null;
  const nbhaStyle = sp.style === "nbha";
  const entries = Math.max(0, Math.min(MOST.entries, Math.round(Number(sp.entries ?? 0)) || 0));
  const fee = parseMoney(sp.fee);
  const office = parseMoney(sp.office);
  const added = parseMoney(sp.added);
  const payback = parsePct(sp.payback, 100);
  const divisions = within(sp.divisions, USUAL.divisions, MOST.divisions);
  const places = within(sp.places, USUAL.places, MOST.places);
  const plan = nbhaStyle ? nbhaPlan(rules.nbha, divisions, entries) : null;
  const divPcts = plan?.divisionPcts ?? (sp.div_pcts ? parsePctList(sp.div_pcts, divisions) : defaultDivisionSplit(divisions));
  const placePcts = plan?.placePcts ?? (sp.place_pcts ? parsePctList(sp.place_pcts, places) : defaultPlacePcts(places));
  let problem: string | null = null;
  if (asked) {
    if (fee == null || fee < 0 || office == null || office < 0 || added == null || added < 0) problem = "Fees and added money should be dollar amounts, like 50.";
    else if (office > fee) problem = "The office charge can't be more than the entry fee.";
    else if (payback == null) problem = "Payback should be a percent from 0 to 100.";
    else if (nbhaStyle && !plan) problem = "NBHA standard is for 3D, 4D and 5D. Pick one of those, or use your own split.";
    else if (!divPcts) problem = "The division split needs one percent for each division, adding up to 100.";
    else if (!placePcts) problem = "The place split needs one percent for each place paid, adding up to 100.";
  }
  const r = asked && !problem ? await payoutCalc(entries, fee!, office!, added!, payback!) : null;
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
          <Field label="Split style" htmlFor="pc-style" hint="NBHA standard fills in the division shares and places paid for 3D, 4D and 5D. For 5D you type the places.">
            <Select id="pc-style" name="style" defaultValue={nbhaStyle ? "nbha" : "own"}>
              <option value="own">My own split</option>
              <option value="nbha">NBHA standard</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-4">
            <Field label="Divisions" htmlFor="pc-div"><Select id="pc-div" name="divisions" defaultValue={String(divisions)}>{CHOICES.map((n) => <option key={n} value={n}>{n === 1 ? "One (no divisions)" : `${n}D`}</option>)}</Select></Field>
            <Field label="Places paid per division" htmlFor="pc-pl"><TextInput id="pc-pl" name="places" inputMode="numeric" defaultValue={String(places)} /></Field>
            <Field label="Division split (%)" htmlFor="pc-dp"><TextInput id="pc-dp" name="div_pcts" defaultValue={sp.div_pcts ?? ""} placeholder={defaultDivisionSplit(divisions).join(", ")} /></Field>
            <Field label="Place split (%)" htmlFor="pc-pp"><TextInput id="pc-pp" name="place_pcts" defaultValue={sp.place_pcts ?? ""} placeholder={defaultPlacePcts(places).join(", ")} /></Field>
          </div>
          <button type="submit" className={buttonClass("primary", "md", "justify-self-start")}>Work it out</button>
        </form>
      </Card>

      <div aria-live="polite">
        {problem && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-4 py-3 font-semibold">{problem}</p>}
        {r && !r.ok && <ErrorState title="The calculator isn't answering right now" body={r.error} />}
      </div>
      {r?.ok && divPcts && placePcts && (
        <section aria-labelledby="pc-res" className="grid gap-4">
          <h2 id="pc-res">The money</h2>
          <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {[["Entry fees taken", money(r.data.gross_cents)], ["Office keeps", money(r.data.office_cents)], ["Added", money(added)], ["Purse", money(r.data.purse_cents)]].map(([k, v]) => (
              <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="text-[22px] font-bold num" data-testid={k === "Purse" ? "purse" : undefined}>{v}</dd></div>
            ))}
          </dl>
          {r.data.nbha == null ? null : r.data.nbha
            ? <p className="rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold">Meets the NBHA payout rule.</p>
            : <p className="rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3 font-semibold">Outside the NBHA payout rule: at least 75% of each fee to the jackpot and at most 25% office, or 70/30 with $1,000 or more added.</p>}
          {plan && (
            <div className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15px]" data-testid="nbha-plan">
              <p><span>NBHA standard division shares (%):</span> <span>{plan.divisionPcts.join(", ")}</span></p>
              {plan.placePcts
                ? <p><span>NBHA standard places for this many entries (%):</span> <span>{plan.placePcts.join(", ")}</span></p>
                : <p>There is no standard places table for 5D here, so the places you typed are used.</p>}
              <p className="text-muted">The split boxes you typed are not used where the standard fills them in.</p>
            </div>
          )}
          <DivisionTables divisions={divisionMoney(Number(r.data.purse_cents), divPcts, placePcts)} />
          <p className="text-[15px] text-muted">Ties share the money of the places they cover. Cents that round off stay with 1D and 1st place.</p>
        </section>
      )}
      <SidePotCard />
    </div>
  );
}
