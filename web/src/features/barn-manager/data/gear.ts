import "server-only";
import { liveNumbers } from "@core/policy/live";
import { listGear } from "@/lib/data/gear";
import { needsAttention, TACK_KINDS } from "../domain/gear";
import { machines } from "./machines";
import { allRepairs, openRepairs } from "./repairs";
import { stockMore } from "./stock";

/** Everything the gear page shows, from the same reads as the screens it links to. */
export async function gearHome(barn: string, today: string) {
  const [tools, repairs, open, gear, stock, { barn_service_days }] = await Promise.all([machines(barn), allRepairs(barn), openRepairs(barn), listGear(), stockMore(barn), liveNumbers(["barn_service_days"])]);
  return {
    /** False when a list didn't load, so the page never says all is well on half the facts. */
    whole: [tools, repairs, gear].every((r) => r.state !== "error"),
    attention: needsAttention({ machines: tools.rows, repairs: open, items: gear.rows }, today, barn_service_days),
    counts: { machines: tools.rows.length, tack: gear.rows.filter((g) => TACK_KINDS.has(g.kind)).length, repairs: open.length, stock: stock.length },
  };
}
