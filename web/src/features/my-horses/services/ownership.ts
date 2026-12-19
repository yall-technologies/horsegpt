import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Line, Owner } from "../domain/ownership-types";

// Ownership writes: ask for a change, say yes or no, and find a holder to add by @handle or web name.
const REFUSALS: [RegExp, string][] = [
  [/HG_SHARES_TOTAL/, "Shares must add up to 100%."], [/HG_SHARES_LOOP/, "A company can't own itself through other companies."],
  [/HG_SHARES_CHAIN/, "That's more companies in a row than allowed."], [/HG_SHARES_WAITING/, "A change is already waiting for answers."],
  [/HG_NOT_OWNER/, "Only owners can change shares."], [/HG_SHARES_LINES/, "Check each owner's name and percent."],
];
const refusal = (m: string) => REFUSALS.find(([re]) => re.test(m))?.[1] ?? "That didn't save. Try again.";

export async function ownershipTool(tool: "request" | "sign" | "find", i: { kind?: string; id?: string; lines?: Line[]; note?: string; change?: string; yes?: boolean; words?: string }) {
  const sb = await supabaseServer();
  if (tool === "find") {
    const { data } = await sb.rpc("shares_holder_find", { p_words: i.words ?? "" });
    return { ok: true as const, data: ((data ?? []) as { kind: Owner["kind"]; id: string; name: string }[])[0] ?? null };
  }
  const r = tool === "request"
    ? await sb.rpc("shares_request", { p_kind: i.kind, p_id: i.id, p_lines: i.lines ?? [], p_note: i.note ?? null })
    : await sb.rpc("shares_sign", { p_change: i.change, p_yes: Boolean(i.yes) });
  return r.error ? { ok: false as const, error: refusal(r.error.message) } : { ok: true as const, data: r.data };
}
