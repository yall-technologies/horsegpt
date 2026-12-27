import "server-only";
import { todayIn } from "@/lib/care-dates";
import { landRights, mineOnly } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { loadChoices } from "./load-choices";
import { COLS, type Retiree } from "./rows";

/** Retired horses, where each one lives, and what board costs each month. */
export async function loadRetired() {
  const [{ sb, userId }, tz, mine, rights, choices] = await Promise.all([db(), getTz(), mineOnly(), landRights(), loadChoices()]);
  if (!userId) return null;
  const all = await loadRows<Retiree>(sb.from("safehaven_retirees").select(COLS.retiree).or(mine).order("horse_name").limit(LIST.retired));
  const living = all.rows.filter((r) => r.status === "living");
  return { today: todayIn(tz), me: userId, living, before: all.rows.filter((r) => r.status !== "living"), month: living.reduce((t, r) => t + Number(r.month_cents ?? 0), 0), may: rights.may, animals: choices.animals, failed: all.state === "error" };
}
export type Retired = NonNullable<Awaited<ReturnType<typeof loadRetired>>>;
