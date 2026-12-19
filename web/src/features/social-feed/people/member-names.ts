import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { memberHandles } from "./handles";

export type Named = { id: string; name: string; handle: string | null };

// Display names and handles for a few members, as the signed-in person may see them ("Member" when hidden).
export async function memberNames(ids: string[]): Promise<Map<string, Named>> {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return new Map();
  const sb = await supabaseServer();
  const [cards, h] = await Promise.all([
    Promise.all(uniq.map((u) => loadRows<{ user_id: string; display_name: string }>(sb.rpc("member_card", { p_user: u })))),
    memberHandles(uniq),
  ]);
  const n = new Map(cards.flatMap((c) => c.rows.map((x) => [x.user_id, x.display_name] as const)));
  return new Map(uniq.map((u) => [u, { id: u, name: n.get(u) ?? "Member", handle: h.get(u) ?? null }]));
}
