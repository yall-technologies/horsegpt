import "server-only";
import { saveRow } from "@core/data/rows";
import { db } from "@core/data/db";
import { FIELD } from "../config/limits";

const KIND = "other";
/** Files a field job's cost as an expense of the member or the field's farm, and ties it to the job. False when the member can't add one there. */
export async function costToMoney(field: string, job: string, c: { cents: number; on: string; title: string }): Promise<boolean> {
  const { sb } = await db();
  const { data } = await sb.from("hayfield_fields").select("name,farm_id").eq("id", field).maybeSingle();
  const at = data as { name: string; farm_id: string | null } | null;
  if (!at) return false;
  const made = await saveRow("expenses", null, { kind: KIND, amount_cents: c.cents, spent_on: c.on, barn_id: at.farm_id, notes: `${c.title}, ${at.name}`.slice(0, FIELD.note) });
  if (!made.ok) return false;
  return (await saveRow("hayfield_jobs", job, { expense_id: made.id })).ok;
}
