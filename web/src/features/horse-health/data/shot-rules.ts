import "server-only";
import type { ShotRules } from "@/lib/shots-view";
import { healthLists } from "./lists";
import { healthNumbers } from "./numbers";

/** What the shots, Coggins and deworming views go by. */
export async function shotRules(): Promise<ShotRules> {
  const [lists, n] = await Promise.all([healthLists(), healthNumbers()]);
  return {
    vaccines: lists.vaccines, vaccineSoonDays: n.health_due_vaccine_days, cogginsSoonDays: n.health_due_coggins_days, cogginsMonths: n.daysheet_coggins_months,
    eggs: { low: n.health_egg_low, high: n.health_egg_high, recheckDays: n.health_egg_recheck_days, goodPercent: n.health_egg_less_percent },
  };
}
