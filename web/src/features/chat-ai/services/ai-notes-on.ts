import "server-only";
import { liveNumbers } from "@core/policy/live";
import { getSwitches } from "@core/switches/get-switches";

/** Whether members can keep notes for the AI: the memory switch is on and Admin lets the AI read some letters of them. */
export async function aiNotesOn(): Promise<boolean> {
  const [switches, { ai_memory_max_chars: max }] = await Promise.all([getSwitches(), liveNumbers(["ai_memory_max_chars"])]);
  return switches.memory && max > 0;
}
