import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { pickOne, type AiSendInput } from "../domain/ai-send-spec";
import { searchMembers } from "./search-members";

// Who the chat's draft goes to, from the member's words: a person, one of my groups, or a page I own.
export type AiTarget = { where: AiSendInput["where"]; id: string; name: string };

export async function aiSendTarget(a: Pick<AiSendInput, "to" | "where">): Promise<AiTarget | { error: string }> {
  const sb = await supabaseServer();
  let rows: { id: string; name: string }[] = [];
  if (a.where === "person") {
    const r = await searchMembers(a.to);
    rows = r.rows.map((p) => ({ id: p.user_id, name: p.display_name }));
  } else if (a.where === "group") {
    const r = await loadRows<{ id: string; name: string }>(sb.rpc("my_groups"));
    rows = r.rows.map((g) => ({ id: g.id, name: g.name }));
  } else {
    const { data: u } = await sb.auth.getUser();
    const { data } = u.user ? await sb.from("profiles").select("id, name").eq("owner_id", u.user.id) : { data: [] };
    rows = (data ?? []).map((p) => ({ id: String(p.id), name: String(p.name) }));
  }
  const one = pickOne(rows, a.to);
  const what = a.where === "person" ? "member" : a.where === "group" ? "of your groups" : "of your pages";
  if (one === "many") return { error: `More than one ${what} matches "${a.to}". Say the full name.` };
  if (!one) return { error: `No ${what} matches "${a.to}".` };
  return { where: a.where, id: one.id, name: one.name };
}
