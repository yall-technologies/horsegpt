import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type ChipAnswer = { found: false } | { found: true; lookup: string; horse: string | null };
const REFUSALS: [RegExp, string][] = [[/HG_BAD_CHIP/, "Type the whole chip number."], [/HG_RATE_LIMIT/, "That's the most lookups for this hour. Try again later."], [/HG_NOT_FOUND/, "The owner was already told."]];
const refusal = (m: string) => REFUSALS.find(([re]) => re.test(m))?.[1] ?? "That didn't work. Try again.";

// Chip lookup (W9): find a horse by microchip, and tell its owner once.
export async function chipTool(tool: "find" | "tell", i: { number?: string; lookup?: string; note?: string }): Promise<{ ok: true; data?: ChipAnswer } | { ok: false; error: string }> {
  const sb = await supabaseServer();
  if (tool === "tell") {
    const { error } = await sb.rpc("chip_tell_owner", { p_lookup: i.lookup, p_note: i.note ?? "" });
    return error ? { ok: false, error: refusal(error.message) } : { ok: true };
  }
  const { data, error } = await sb.rpc("find_by_chip", { p_number: i.number ?? "" });
  return error ? { ok: false, error: refusal(error.message) } : { ok: true, data: data as ChipAnswer };
}
