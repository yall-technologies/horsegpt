import "server-only";
import { horseLabel } from "@/lib/data/breeding";
import { ErrorState } from "@core/ui/error-state";
import { loadMyStallions } from "../services/load-my-stallions";
import { HomeRow } from "./home-row";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Every stallion I own, manage or stand, with his season so far. */
export async function HomeStallions() {
  const s = await loadMyStallions();
  return (
    <section aria-labelledby="stal-h" className="grid gap-3">
      <h2 id="stal-h">My stallions</h2>
      {s.state === "error" ? <ErrorState title="Your stallions can't be read right now" body="Try again in a minute." />
        : !s.rows.length ? <p className="text-[15px] text-muted">No stallions yet. A horse in My horses marked as a stallion shows here with his bookings, seasons, rights and semen. So does one you manage or stand for someone else.</p>
        : (
          <ul className="grid gap-2 md:grid-cols-2">
            {s.rows.map((h) => (
              <li key={h.id}><HomeRow href={`/breeding/stallion/${h.id}`} title={horseLabel(h)}
                sub={[count(h.booked, "booking"), h.waiting ? `${h.waiting} waiting for an answer` : null, h.is_mine ? null : "you work for him"].filter(Boolean).join(" · ")} /></li>
            ))}
          </ul>
        )}
    </section>
  );
}
