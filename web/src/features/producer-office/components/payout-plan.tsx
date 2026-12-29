import { liveText } from "@core/policy/live";
import { money } from "@/lib/producer-core";
import type { Klass } from "@/lib/data/producer";
import { payoutPlan, payoutRules, type PayoutRule } from "../data/payout-reads";
import { officePct, placeDollars } from "../domain/payout-money";
import { linkClass } from "./section";

// The rule the database checks the office charge against when a class has none of its own.
const FALLBACK_RULE = "nbha_4d";
const warnClass = "rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]";

/** What a class pays right now, with the rule's limits on the office charge. */
export async function PayoutPlan({ k, ruleOk }: { k: Klass; ruleOk: boolean | null }) {
  const [plan, rules] = await Promise.all([payoutPlan(k.id), payoutRules()]);
  const chosen = rules.rows.find((r) => r.id === k.payout_rule_id);
  const limit = chosen ?? rules.rows.find((r) => r.key === FALLBACK_RULE);
  const pct = officePct(Number(k.entry_fee_cents), Number(k.office_fee_cents));
  const flyer = limit?.flyer_office_pct != null && pct !== null && pct > Number(limit.flyer_office_pct)
    ? (await liveText("producer_flyer_office_line")).replace("{n}", String(limit.flyer_office_pct)) : "";
  const places = Math.max(0, ...plan.rows.map((r) => r.pcts.length));
  const name = chosen?.name ?? "NBHA";
  return (
    <div className="grid gap-2">
      {ruleOk === false && limit && <OfficeWarning rule={limit} name={name} />}
      {ruleOk === true && <p className="text-[15px] text-muted"><span>The office charge is within the limit of </span>{name}.</p>}
      {flyer && <p className={warnClass}><strong>Put this line on your flyer: </strong>{flyer}</p>}
      <h4 className="font-semibold">What this class pays right now</h4>
      {plan.failed ? <p role="alert" className="text-[15px]">The payout can&apos;t be worked out right now. Try again in a minute.</p>
        : !plan.rows.length ? <p className="text-[15px] text-muted">Nothing to pay yet.</p> : (
          <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line">
            <table className="w-full border-collapse text-left text-[15.5px]">
              <caption className="sr-only">What {k.name} pays right now</caption>
              <thead className="bg-side text-[14px]">
                <tr><th scope="col" className="px-3 py-2">Division</th><th scope="col" className="px-3 py-2">Purse</th>
                  {Array.from({ length: places }, (_, i) => <th key={i} scope="col" className="whitespace-nowrap px-3 py-2">Place {i + 1}</th>)}</tr>
              </thead>
              <tbody>
                {plan.rows.map((r) => {
                  const each = placeDollars(Number(r.purse_cents), r.pcts.map(Number));
                  return (
                    <tr key={r.division} className="border-t border-line">
                      <th scope="row" className="px-3 py-2">{r.division}</th>
                      <td className="px-3 py-2 num font-semibold">{money(r.purse_cents)}</td>
                      {Array.from({ length: places }, (_, i) => <td key={i} className="px-3 py-2 num">{each[i] === undefined ? "" : money(each[i])}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      {k.payout_by !== "rule" && <p className="text-[15px] text-muted">You type your own split when you finalize. This shows a plain split to plan with.</p>}
      {chosen?.note && <p className="text-[15px] text-muted">{chosen.note}</p>}
      {chosen?.source_url && <p><a href={chosen.source_url} target="_blank" rel="noreferrer" className={`${linkClass} inline-flex min-h-11 items-center`}>Where this rule comes from<span className="sr-only">: {chosen.name}</span></a></p>}
    </div>
  );
}

function OfficeWarning({ rule, name }: { rule: PayoutRule; name: string }) {
  return (
    <p className={warnClass}>
      <strong>{name}: </strong><span>the office charge is over the limit. It can be up to </span>{Number(rule.max_office_pct)}% <span>of the entry fee</span>
      {rule.big_added_cents != null && rule.big_max_office_pct != null && <>, <span>or up to </span>{Number(rule.big_max_office_pct)}% <span>when the added money is at least </span>{money(rule.big_added_cents)}</>}.
    </p>
  );
}
