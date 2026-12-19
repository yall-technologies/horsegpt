"use server";
import { isUuid } from "../domain/is-uuid";
import { recapTool } from "../services/recap-tool";

// One finished sentence of my own words while everyone agrees to a recap. Refused by the database otherwise.
export async function recapLineAction(input: { call: string; text: string }): Promise<{ ok: boolean }> {
  if (!isUuid(input.call) || typeof input.text !== "string" || !input.text.trim()) return { ok: false };
  const r = await recapTool("line", input.call, input.text.trim());
  return { ok: r.ok };
}
