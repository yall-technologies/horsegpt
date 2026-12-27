import "server-only";
import { todayIn } from "@/lib/care-dates";
import { landRights } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { fieldNames } from "./field-names";
import { COLS, type Water, type WaterLog } from "./rows";

/** The wells, ditches, ponds and pivots, with their logs. */
export async function loadWater() {
  const [{ sb }, fields, tz, rights] = await Promise.all([db(), fieldNames(), getTz(), landRights()]);
  const [waters, logs] = await Promise.all([
    loadRows<Water>(sb.from("hayfield_waters").select(COLS.water).order("name").limit(LIST.waters)),
    loadRows<WaterLog>(sb.from("hayfield_water_logs").select(COLS.log).order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(LIST.lots)),
  ]);
  return { waters: waters.rows.map((w) => ({ ...w, mayEdit: rights.may(w) })), logs: logs.rows, failed: waters.state === "error" || logs.state === "error", fields, today: todayIn(tz) };
}
