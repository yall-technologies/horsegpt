import { longDate } from "@/lib/care-dates";
import { stateName } from "@/lib/travel/states";
import { APHIS_STATE_RULES_URL } from "@/lib/travel/trip";
import type { TravelRule } from "../domain/lists";
import { ruleIsStale } from "../domain/papers";

const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}<span className="sr-only"> (opens in a new tab)</span></a>;

/** What each state on the trip asks for, who says so and when we last looked. A state we haven't read says so. */
export function StateRules({ states, rules, today, staleDays }: { states: string[]; rules: TravelRule[]; today: string; staleDays: number }) {
  return (
    <section aria-label="What each state asks for" className="grid gap-3">
      {states.map((s) => {
        const r = rules.find((x) => x.state === s);
        return (
          <div key={s} className="rounded-[16px] border border-line bg-card p-4">
            <h3 className="text-[17px]">{stateName(s)}</h3>
            {r ? (
              <>
                <p>{[r.cogginsMonths ? `Coggins within ${r.cogginsMonths} months.` : "", r.certificateDays ? `Health certificate within ${r.certificateDays} days.` : "", r.permit ? "Entry permit needed." : ""].filter(Boolean).join(" ")}</p>
                {r.note && <p className="long-text">{r.note}</p>}
                <p className="text-[15px] text-muted">{r.source?.url ? <Out href={r.source.url}>{r.source.label}</Out> : r.source?.label}{r.source?.checkedOn ? `, read ${longDate(r.source.checkedOn)}.` : "."}</p>
                {ruleIsStale(r.source?.checkedOn, today, staleDays) && <p className="font-semibold">We haven&apos;t looked at this rule in a while. Check with the state before you haul.</p>}
              </>
            ) : <p>We haven&apos;t read this state&apos;s rule yet, so the check goes by the usual US rule. Look it up before you haul.</p>}
          </div>
        );
      })}
      <p className="text-[15px] text-muted">States change these rules, and a show or barn can ask for more. The state has the last word: <Out href={APHIS_STATE_RULES_URL}>USDA APHIS list of every state&apos;s rules</Out>.</p>
    </section>
  );
}
