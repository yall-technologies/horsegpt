import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type RuleRow = {
  id: string; state: string; work_kind: string; starts_on: string; week_after: number | null; day_after: number | null; double_after: number | null; seventh_day: boolean; times: number; double_times: number; note: string | null;
  source_name: string; source_url: string; checked_on: string | null; active: boolean;
};
export type KindRow = { id: string; label: string; help: string | null; who: string; keep_words: string | null; source_url: string | null; sort_order: number; active: boolean };
/** Every overtime rule and every paper on the list, on or off, for Admin. */
export async function loadRules() {
  const { sb } = await db();
  const [rules, kinds] = await Promise.all([
    loadRows<RuleRow>(sb.from("crew_pay_rules").select("id,state,work_kind,starts_on,week_after,day_after,double_after,seventh_day,times,double_times,note,source_name,source_url,checked_on,active").order("state").order("work_kind").order("starts_on")),
    loadRows<KindRow>(sb.from("crew_paper_kinds").select("id,label,help,who,keep_words,source_url,sort_order,active").order("sort_order")),
  ]);
  return { rules: rules.rows, kinds: kinds.rows, failed: rules.state !== "ok" || kinds.state !== "ok" };
}
