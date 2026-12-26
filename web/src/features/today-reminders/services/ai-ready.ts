import "server-only";
import { assertAiAllowed } from "@core/ai";
import { slots } from "@core/ai/models";

/** Is there an AI to ask right now: not stopped in Admin, under the monthly limit, and at least one working account. */
export async function aiReady(): Promise<boolean> {
  try {
    await assertAiAllowed();
    return (await slots("fast")).length > 0;
  } catch { return false; }
}
