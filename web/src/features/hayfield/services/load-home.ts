import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { landRights, mineOnly } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { fieldState } from "../domain/grass";
import { COLS, type Field, type Grazing, type HayLot, type Job, type Water } from "./rows";
import { loadRules } from "./load-rules";

/** Everything the HayField home shows: fields with what they can be used for, jobs still to do, hay on hand and the next water turns. */
export async function loadHome() {
  const [{ sb, userId }, tz, rules, rights, mine] = await Promise.all([db(), getTz(), loadRules(), landRights(), mineOnly()]);
  const today = todayIn(tz);
  if (!userId) return null;
  const [fields, jobs, grazing, lots, waters] = await Promise.all([
    loadRows<Field>(sb.from("hayfield_fields").select(COLS.field).eq("status", "active").order("name").limit(LIST.fields)),
    loadRows<Job>(sb.from("hayfield_jobs").select(COLS.job).or(`done_on.is.null,keep_off_until.gt.${today},hay_wait_until.gt.${today}`).order("planned_on").limit(LIST.jobs)),
    loadRows<Grazing>(sb.from("hayfield_grazing").select(COLS.grazing).order("in_on", { ascending: false }).limit(LIST.grazing)),
    loadRows<HayLot>(sb.from("hayfield_lots").select(COLS.lot).or(mine).eq("status", "stored").is("gone_on", null).limit(LIST.lots)),
    loadRows<Water>(sb.from("hayfield_waters").select(COLS.water).not("next_turn_on", "is", null).order("next_turn_on").limit(LIST.waters)),
  ]);
  const states = new Map(fields.rows.map((f) => [f.id, fieldState(grazing.rows.filter((g) => g.field_id === f.id), jobs.rows.filter((j) => j.field_id === f.id), f.rest_days ?? rules.restDays, today, addDays)]));
  return {
    today, rules, fields: fields.rows, states, todo: jobs.rows.filter((j) => !j.done_on), lots: lots.rows, waters: waters.rows,
    mayEdit: new Set(fields.rows.filter(rights.may).map((f) => f.id)),
    failed: [fields, jobs, grazing, lots, waters].some((r) => r.state === "error"),
  };
}
export type Home = NonNullable<Awaited<ReturnType<typeof loadHome>>>;
