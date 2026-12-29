import "server-only";
import { liveNumbers } from "@core/policy/live";
import type { Preset } from "./model-route";
import type { AiJob } from "./pool";
import { slots, type Slot } from "./models";
import { accountSaidNo, mayMoveOn, takeNext } from "./failover";

// The one order every AI job follows, whatever the model: best first, skipping an account that just ran out of credits,
// up to the Admin setting ai_max_tries. The caller stops at the first good answer and calls slot.failed on an error; an
// error that isn't the AI's fault (failover.ts, mayMoveOn) ends the line there.
export async function* trySlots(route: Preset, job: AiJob, fits: (slot: Slot) => boolean = () => true): AsyncGenerator<{ slot: Slot }> {
  const { ai_max_tries: max } = await liveNumbers(["ai_max_tries"] as const);
  const line = (await slots(route, job)).filter(fits);
  const saidNo = new Set<string>();
  let tried = 0, over = false;
  for (let slot = takeNext(line, saidNo); slot && tried < max && !over; slot = takeNext(line, saidNo)) {
    if (slot.rests?.()) continue;
    tried += 1;
    const { seat, failed } = slot;
    yield { slot: { ...slot, failed: (e) => { if (accountSaidNo(e)) saidNo.add(seat); if (!mayMoveOn(e)) over = true; failed?.(e); } } };
  }
}
