import "server-only";
import { todayIn } from "@/lib/care-dates";
import { landRights, mineOnly } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { fieldNames } from "./field-names";
import { COLS, type HayLot } from "./rows";
import { loadRules } from "./load-rules";

/** Every cutting the member can see, newest first. */
export async function loadHay() {
  const [{ sb }, rules, fields, tz, rights, mine] = await Promise.all([db(), loadRules(), fieldNames(), getTz(), landRights(), mineOnly()]);
  const lots = await loadRows<HayLot>(sb.from("hayfield_lots").select(COLS.lot).or(mine).order("created_at", { ascending: false }).limit(LIST.lots));
  return { lots: lots.rows.map((l) => ({ ...l, mayEdit: rights.may(l), mine: l.owner_id === rights.me })), failed: lots.state === "error", fields, rules, today: todayIn(tz) };
}
