import "server-only";
import { memberNames } from "@/lib/data/member-names";
import { getMe } from "@core/supabase/server";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { COLS, type KeyAsk } from "./rows";

/** Partner key asks waiting for staff. Null for anyone who isn't an admin. */
export async function loadAsks() {
  const [{ sb }, me] = await Promise.all([db(), getMe()]);
  if (!me?.isAdmin) return null;
  const asks = await loadRows<KeyAsk>(sb.from("open_ag_key_asks").select(COLS.ask).eq("status", "asked").order("created_at").limit(LIST.waiting));
  return { asks: asks.rows, names: await memberNames(asks.rows.map((a) => a.owner_id)), failed: asks.state === "error" };
}
