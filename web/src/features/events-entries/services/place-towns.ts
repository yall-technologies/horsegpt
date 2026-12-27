import "server-only";
import { liveNumbers } from "@core/policy/live";
import { findPlace } from "@/lib/weather";
import { must, type Svc } from "../data/service";

const ASK_GAP_MS = 1100; // the free map search allows one question a second
const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

/** Finds the towns of coming events that aren't on the map yet, a few at a time and slowly. */
export async function placeTowns(svc: Svc): Promise<number> {
  const { events_places_per_read } = await liveNumbers(["events_places_per_read"]);
  const towns = await must<{ city: string; state: string }[]>(svc.rpc("event_places_wanted", { p_limit: events_places_per_read }));
  let placed = 0;
  for (const [i, t] of towns.entries()) {
    if (i) await wait(ASK_GAP_MS);
    try {
      const at = await findPlace(`${t.city}, ${t.state}`);
      placed += await must<number>(svc.rpc("event_place_found", { p_city: t.city, p_state: t.state, p_lat: at?.lat ?? null, p_lng: at?.lon ?? null }));
    } catch (e) {
      console.error("[events] placeTowns stopped", e instanceof Error ? e.message : e);
      break; // the map search is down: these towns are asked for again next time
    }
  }
  return placed;
}
