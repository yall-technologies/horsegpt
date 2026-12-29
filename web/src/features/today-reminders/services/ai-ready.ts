import "server-only";
import { aiReady as coreAiReady, assertAiAllowed } from "@core/ai";

/** Is there an AI to ask right now: not stopped in Admin, under the monthly limit, and at least one working account. */
export async function aiReady(): Promise<boolean> {
  try {
    await assertAiAllowed();
    return await coreAiReady("fast", "facts");
  } catch { return false; }
}
