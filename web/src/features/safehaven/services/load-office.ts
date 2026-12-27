import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { mineOnly } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { LIST, SETTLED } from "../config/limits";
import { agreementState } from "../domain/case-state";
import { COLS, type Agreement, type Horse, type Named } from "./rows";

/** The rescue's horses, the check-ins coming up, and any adoption agreement waiting for this member's own answer. */
export async function loadOffice() {
  const [{ sb, userId }, tz, mine, rules] = await Promise.all([db(), getTz(), mineOnly(), liveNumbers(["safehaven_soon_days"])]);
  if (!userId) return null;
  const today = todayIn(tz), until = addDays(today, rules.safehaven_soon_days);
  const [horses, fosters, asked] = await Promise.all([
    loadRows<Horse>(sb.from("safehaven_cases").select(COLS.horse).or(mine).order("created_at", { ascending: false }).limit(LIST.horses)),
    loadRows<Named>(sb.from("safehaven_fosters").select("id,name").or(mine).limit(LIST.fosters)),
    loadRows<Agreement>(sb.from("safehaven_agreements").select(COLS.agreement).eq("adopter_id", userId).order("created_at", { ascending: false }).limit(LIST.agreements)),
  ]);
  return {
    today, days: rules.safehaven_soon_days, here: horses.rows.filter((h) => !SETTLED.includes(h.stage)), settled: horses.rows.filter((h) => SETTLED.includes(h.stage)),
    soon: horses.rows.filter((h) => h.next_check_on && !h.check_done_at && h.next_check_on <= until).sort((a, b) => String(a.next_check_on).localeCompare(String(b.next_check_on))),
    fosterOf: new Map(fosters.rows.map((f) => [f.id, f.name])), toAnswer: asked.rows.filter((a) => agreementState(a) === "waiting"), signed: asked.rows.filter((a) => a.answer === "yes"),
    failed: [horses, fosters, asked].some((r) => r.state === "error"),
  };
}
export type Office = NonNullable<Awaited<ReturnType<typeof loadOffice>>>;
