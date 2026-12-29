import "server-only";
import { db } from "@core/data/db";
import { liveText } from "@core/policy/live";
import { numberList } from "@/lib/number-list";
import { healthSwitches } from "@features/horse-health/server";

/** How long a care sheet link may work, in hours. Empty when links are off, or when this member may not see the horse's health records: the database makes a link only for somebody who may. */
export async function sheetHours(horse: string): Promise<number[]> {
  const { sb } = await db();
  const [on, hours, may] = await Promise.all([healthSwitches(), liveText("health_share_choices").then(numberList), sb.rpc("can_see_horse", { p_animal: horse, p_area: "health" })]);
  if (may.error) console.error("[barn] may share:", may.error.message);
  return on.links && may.data === true ? hours : [];
}
