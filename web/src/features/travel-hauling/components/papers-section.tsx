import Link from "next/link";
import { PaperForm } from "@/components/travel/paper-form";
import { callName, listHorses } from "@/lib/data/care";
import { latestPapers, type Trip } from "@/lib/data/travel";
import { APHIS_STATE_RULES_URL } from "@/lib/travel/trip";
import { stateName } from "@/lib/travel/states";
import { entryRules } from "../data/entry-rules";
import { outbreakOrders } from "../data/outbreak-orders";
import { generalPaperDays } from "../data/settings";
import { outbreakApplies, tripOutbreak, withOrders, type Need } from "../domain/outbreak";
import { noNumber, strictest, type EntryRule } from "../domain/papers";
import { OutbreakNotice } from "./outbreak-notice";
import { PaperLine } from "./paper-line";
import { StateRule } from "./state-rule";

/** The days, whose rule they are, and which states' own pages give no number. The usual number is never shown as a state's own. */
function needWords(what: string, need: Need, usual: number, without: string[], known: Map<string, EntryRule>): string | null {
  if (!need) return null;
  const theirs = need.states.filter((s) => !without.includes(s));
  const said = theirs.length ? `${what}: within ${need.days} days (${theirs.map(stateName).join(", ")}).` : `${what}: within ${need.days} days, the usual number.`;
  const silent = without.filter((s) => known.has(s));
  if (!silent.length) return said;
  return `${said} ${silent.map(stateName).join(", ")} ${silent.length === 1 ? "gives" : "give"} no number we could find, so we use the usual ${usual} days there. Ask before you go.`;
}

/** Every horse's Coggins and health certificate against every state on the way, there and back. */
export async function PapersSection({ trip }: { trip: Trip }) {
  const away = trip.toStates.filter((s) => s !== trip.fromState);
  // Coming home crosses the line again, so the home state's rule counts too.
  const states = away.length && trip.fromState ? [...away, trip.fromState] : away;
  const inState = [trip.fromState ?? trip.toStates[0] ?? ""], cogginsStates = states.length ? states : inState;
  const [rules, general, papers, horses, outbreaks] = await Promise.all([entryRules(states), generalPaperDays(), latestPapers(trip.animalIds), listHorses(), outbreakOrders()]);
  const outbreak = tripOutbreak(outbreaks.orders, cogginsStates.filter(Boolean), trip.leaveOn);
  // When the orders didn't load, nothing gets a green tick.
  const callFirst = outbreaks.failed || outbreakApplies(outbreak);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const coggins = strictest(cogginsStates, rules.rules, "cogginsDays", general.coggins);
  const certificate = withOrders(strictest(states, rules.rules, "certificateDays", general.certificate), outbreak.orders);
  const missing = { coggins: noNumber(states, rules.rules, "cogginsDays"), certificate: noNumber(states, rules.rules, "certificateDays").filter((s) => !outbreak.orders.some((o) => o.state === s && o.certificateDays)) };
  const checked = states.map((s) => rules.rules.get(s)).filter((r): r is EntryRule => Boolean(r));
  const unknown = states.filter((s) => !rules.rules.has(s));
  return (
    <section aria-labelledby="papers-h" className="grid gap-3">
      <h2 id="papers-h" className="text-[20px]">Papers needed</h2>
      {(papers.failed || rules.failed || outbreaks.failed) && <p role="alert" className="error-box">Some papers or state rules didn&rsquo;t load. Reload the page before you count on this.</p>}
      <div className="grid gap-1 rounded-[16px] border border-line bg-side p-4">
        <p>{states.length ? "You cross a state line, so each horse needs a Coggins test and most states ask for a health certificate." : "You stay in one state. Shows and barns still ask for a Coggins test."}</p>
        {states.length > 0 && <p className="text-[15px]">{[needWords("Coggins", coggins, general.coggins, missing.coggins, rules.rules), needWords("Health certificate", certificate, general.certificate, missing.certificate, rules.rules)].filter(Boolean).join(" ")}</p>}
        {unknown.length > 0 && <p className="text-[15px]">We have no checked rule for {unknown.map(stateName).join(", ")}, so this uses the usual ones. Ask that state&rsquo;s animal health office.</p>}
      </div>
      <OutbreakNotice trip={outbreak} />
      {trip.animalIds.length === 0 ? <p className="text-muted">Pick horses with Edit trip and their papers show here.</p> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {trip.animalIds.map((a) => (
            <li key={a} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4">
              <h3 className="long-text text-[17px]">{names.get(a) ?? "A horse no longer on your list"}</h3>
              {!papers.failed && (
                <ul className="grid gap-1.5">
                  <PaperLine label="Coggins" paper={papers.byHorse.get(a)?.coggins} need={coggins} trip={trip} outbreak={callFirst} />
                  <PaperLine label="Health certificate" paper={papers.byHorse.get(a)?.cvi} need={certificate} trip={trip} outbreak={callFirst} />
                </ul>
              )}
              <PaperForm tripId={trip.id} horseId={a} horseName={names.get(a) ?? "this horse"} />
            </li>
          ))}
        </ul>
      )}
      {checked.length > 0 && <ul className="grid gap-2">{checked.map((r) => <li key={r.state}><StateRule rule={r} /></li>)}</ul>}
      <p className="text-[15px] text-muted">States change their rules, sometimes overnight in a disease outbreak. Check before you load: <Link href="/travel/entry-rules" className="font-semibold">all state rules</Link>, or <a href={APHIS_STATE_RULES_URL} target="_blank" rel="noopener noreferrer" className="font-semibold">USDA&rsquo;s page<span className="sr-only"> (opens in a new tab)</span></a>.</p>
    </section>
  );
}
