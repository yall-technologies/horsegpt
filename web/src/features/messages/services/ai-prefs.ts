import "server-only";
import { call } from "./call";

// My Catch me up choice (horsegpt.dm_ai_prefs): the Admin default until I pick.
export async function aiPrefs(): Promise<{ summariesOn: boolean }> {
  const r = await call<{ summaries_on: boolean }[]>("dm_ai_prefs", {});
  return { summariesOn: Boolean(r.ok && r.data[0]?.summaries_on) };
}
