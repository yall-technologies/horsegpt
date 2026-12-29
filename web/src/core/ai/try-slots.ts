import "server-only";
import { liveNumbers } from "@core/policy/live";
import type { Route } from "./model-route";
import type { AiJob } from "./pool";
import { slots, type Slot } from "./models";

// The one order every AI job follows, whatever the model: best first, skipping an account that just ran out of credits,
// up to the Admin setting ai_max_tries. The caller stops at the first good answer and calls slot.failed on an error.
export async function* trySlots(route: Route, job: AiJob): AsyncGenerator<{ slot: Slot; labels: string[] }> {
  const { ai_max_tries: max } = await liveNumbers(["ai_max_tries"] as const);
  const all = await slots(route, job);
  const labels = all.map((s) => s.label);
  let tried = 0;
  for (const slot of all) {
    if (tried >= max) return;
    if (slot.rests?.()) continue;
    tried += 1;
    yield { slot, labels };
  }
}
