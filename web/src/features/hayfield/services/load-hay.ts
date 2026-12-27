import "server-only";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { fieldNames } from "./field-names";
import { COLS, type HayLot } from "./rows";
import { loadRules } from "./load-rules";

/** Every cutting the member can see, newest first. */
export async function loadHay() {
  const [{ sb }, rules, fields, tz] = await Promise.all([db(), loadRules(), fieldNames(), getTz()]);
  const lots = await loadRows<HayLot>(sb.from("hayfield_lots").select(COLS.lot).order("created_at", { ascending: false }).limit(LIST.lots));
  return { lots: lots.rows, failed: lots.state === "error", fields, rules, today: todayIn(tz) };
}
