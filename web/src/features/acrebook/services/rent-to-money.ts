import "server-only";
import { db } from "@core/data/db";
import { saveRow } from "@core/data/rows";
import { FIELD } from "../config/limits";

const KIND = "other";
/** Files rent the member paid as an expense of theirs or the land's farm, once. False when it was already there or can't be added. */
export async function rentToMoney(rent: string, c: { cents: number; on: string }): Promise<boolean> {
  const { sb } = await db();
  const { data } = await sb.from("acrebook_rents").select("label,expense_id,acrebook_parcels(farm_id),acrebook_leases(side)").eq("id", rent).maybeSingle();
  const at = data as { label: string; expense_id: string | null; acrebook_parcels: { farm_id: string | null } | null; acrebook_leases: { side: string } | null } | null;
  if (!at || at.expense_id || at.acrebook_leases?.side !== "in") return false;
  const made = await saveRow("expenses", null, { kind: KIND, amount_cents: c.cents, spent_on: c.on, barn_id: at.acrebook_parcels?.farm_id ?? null, notes: at.label.slice(0, FIELD.note) });
  return made.ok && (await saveRow("acrebook_rents", rent, { expense_id: made.id })).ok;
}
