import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { landRights } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { LIST } from "../config/limits";
import { fieldState } from "../domain/grass";
import { COLS, type Field, type Grazing, type HayLot, type Job } from "./rows";
import { loadRules } from "./load-rules";

/** One field with its work, its grazing and the hay it made. Null when it isn't there or isn't the member's to see. */
export async function loadField(id: string) {
  if (!isUuid(id)) return null;
  const [{ sb }, tz, rules, rights] = await Promise.all([db(), getTz(), loadRules(), landRights()]);
  const today = todayIn(tz);
  const [field, jobs, grazing, lots] = await Promise.all([
    loadRows<Field>(sb.from("hayfield_fields").select(COLS.field).eq("id", id).limit(1)),
    loadRows<Job>(sb.from("hayfield_jobs").select(COLS.job).eq("field_id", id).order("done_on", { ascending: false, nullsFirst: true }).order("planned_on").limit(LIST.jobs)),
    loadRows<Grazing>(sb.from("hayfield_grazing").select(COLS.grazing).eq("field_id", id).order("in_on", { ascending: false }).limit(LIST.grazing)),
    loadRows<HayLot>(sb.from("hayfield_lots").select(COLS.lot).eq("field_id", id).order("created_at", { ascending: false }).limit(LIST.lots)),
  ]);
  const f = field.rows[0];
  if (!f) return null;
  return {
    f, mayEdit: rights.may(f), today, rules, jobs: jobs.rows, grazing: grazing.rows, lots: lots.rows,
    state: fieldState(grazing.rows, jobs.rows, f.rest_days ?? rules.restDays, today, addDays),
    failed: [jobs, grazing, lots].some((r) => r.state === "error"),
  };
}
export type OneField = NonNullable<Awaited<ReturnType<typeof loadField>>>;
