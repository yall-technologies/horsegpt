import "server-only";
import { db, loaded, savedError, type Saved } from "@core/data/db";

export async function myBudget(year: number): Promise<{ cents: number | null; failed: boolean }> {
  const { sb, userId } = await db();
  const { data, error } = await sb.from("event_season_budgets").select("budget_cents").eq("user_id", userId ?? "").eq("year", year).limit(1);
  const r = loaded(data as { budget_cents: number }[] | null, error, "myBudget");
  const row = r.rows[0];
  return { cents: row ? Number(row.budget_cents) : null, failed: r.failed };
}
/** Sets the year's budget, or clears it with null. */
export async function writeBudget(year: number, cents: number | null): Promise<Saved<number>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const t = sb.from("event_season_budgets");
  // Only these two columns: members have no right to write the others on a new row.
  const { error } = cents === null ? await t.delete().eq("user_id", userId).eq("year", year) : await t.upsert({ year, budget_cents: cents }, { onConflict: "user_id,year" });
  return error ? savedError(error, "writeBudget") : { ok: true, id: year };
}
