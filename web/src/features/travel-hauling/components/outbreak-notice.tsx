import { stateName } from "@/lib/travel/states";
import { outbreakApplies, type TripOutbreak } from "../domain/outbreak";
import { OutbreakOrderWords } from "./outbreak-order";

const ZONE_MAP_URL = "https://www.screwworm.gov";
const list = (states: string[]) => states.map(stateName).join(", ");

/** The outbreak rules on a trip's papers: each state's order, and the states whose order nobody here has read. */
export function OutbreakNotice({ trip: t }: { trip: TripOutbreak }) {
  if (!outbreakApplies(t)) return null;
  return (
    <section aria-labelledby="outbreak-h" className="grid gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4">
      <h3 id="outbreak-h" className="text-[17px]">Outbreak rules for this trip</h3>
      <p>{t.found.length > 0 ? `${t.diseases.join(", ")} has been found in ${list(t.found)}.` : `A state on this trip has rules for ${t.diseases.join(", ")}.`}</p>
      <p>These rules come on top of the usual ones and can change overnight. Call each state&rsquo;s animal health office before you load.</p>
      {t.orders.length > 0 && (
        <ul className="grid gap-3">
          {t.orders.map((o) => <li key={o.id} className="grid gap-1 border-t border-gold-line pt-2"><h4 className="font-semibold">Into {stateName(o.state)} from {list(o.fromStates)}</h4><OutbreakOrderWords order={o} /></li>)}
        </ul>
      )}
      {t.unread.length > 0 && <p className="border-t border-gold-line pt-2 font-semibold">We have no current outbreak rule on file for these states. That doesn&rsquo;t mean there isn&rsquo;t one, so call first: <span className="long-text">{list(t.unread)}</span></p>}
      <p className="text-[15px]">Infested zones change week to week. See the map on <a href={ZONE_MAP_URL} target="_blank" rel="noopener noreferrer" className="font-semibold">screwworm.gov<span className="sr-only"> (opens in a new tab)</span></a>.</p>
    </section>
  );
}
