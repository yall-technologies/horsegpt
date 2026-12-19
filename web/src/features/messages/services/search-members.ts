import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { Person } from "../domain/messages-data-shared";

export async function searchMembers(q: string): Promise<Loaded<Person>> {
  const sb = await supabaseServer();
  type Row = { user_id: string; member_no: number | string; display_name: string; roles: string[] | null; city: string | null; residence_state: string | null;
    public_handle?: string | null; full_name?: string | null; is_test?: boolean };
  // member_search_handles also matches handles and names test accounts in full; the older member_search is the fallback until it is switched on.
  let r = await loadRows<Row>(sb.rpc("member_search_handles", { p_q: q, p_limit: 20 }));
  if (r.state === "missing") r = await loadRows<Row>(sb.rpc("member_search", { p_q: q, p_limit: 20 }));
  return {
    ...r,
    rows: r.rows.map((p) => ({
      user_id: p.user_id, display_name: p.full_name ? `${p.full_name} (test account)` : p.display_name,
      context: [p.public_handle ? `@${p.public_handle}` : null, p.roles?.slice(0, 2).join(", "), [p.city, p.residence_state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || null,
    })),
  };
}
