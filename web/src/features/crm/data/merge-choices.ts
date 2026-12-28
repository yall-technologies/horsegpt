import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type Other = { id: string; name: string; phone: string | null; email: string | null };
export const OTHERS_SHOWN = 100;

/** People who can be folded into this one: only the ones without a HorseGPT account. */
export async function mergeChoices(page: string, keep: string, find: string) {
  const { sb } = await db();
  const all = sb.from("crm_people").select("id,name,phone,email").eq("page_id", page).is("member_id", null).is("hidden_at", null).neq("id", keep);
  const some = find ? all.ilike("name", `%${find.replace(/[\\%_]/g, "\\$&")}%`) : all;
  return loadRows<Other>(some.order("name").limit(OTHERS_SHOWN));
}
