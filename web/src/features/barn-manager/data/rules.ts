import "server-only";
import { cache } from "react";
import { liveNumbers } from "@core/policy/live";
import { barnRows } from "./rows";

export type BarnRules = {
  id?: string; operation_key: string | null; fence_on: boolean; fence_feet: number | null; overtime_hours: number | null; break_hours: number | null;
  billing_day: number | null; mares_apart: boolean; house_rules: string | null;
};
const COLUMNS = "id,operation_key,fence_on,fence_feet,overtime_hours,break_hours,billing_day,mares_apart,house_rules";
const NONE: BarnRules = { operation_key: null, fence_on: false, fence_feet: null, overtime_hours: null, break_hours: null, billing_day: null, mares_apart: false, house_rules: null };

/** What this barn picked for itself. */
export const barnRules = cache(async (barn: string): Promise<BarnRules> => (await barnRows<BarnRules>("barn_rules", COLUMNS, barn)).rows[0] ?? NONE);

/** The hours lines in force: the barn's own, else the ones Admin set for everybody. */
export const hourLines = cache(async (barn: string) => {
  const [own, all] = await Promise.all([barnRules(barn), liveNumbers(["barn_overtime_hours", "barn_break_hours"])]);
  return { overtime: Number(own.overtime_hours ?? all.barn_overtime_hours), rest: Number(own.break_hours ?? all.barn_break_hours) };
});
