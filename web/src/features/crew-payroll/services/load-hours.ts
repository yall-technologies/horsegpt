import "server-only";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import type { Book } from "@features/money";
import type { HourRow } from "./rows";

/** The barn clock for a stretch of days, by person. `through` is the last day; the number of days is the one a pay run starts with. */
export async function loadHours(book: Book, through: string | undefined) {
  const [{ sb }, tz, n] = await Promise.all([db(), getTz(), liveNumbers(["crewpay_run_days"] as const)]);
  const today = todayIn(tz), last = isYmd(through) && through <= today ? through : today, first = addDays(last, 1 - n.crewpay_run_days);
  const r = await loadRows<HourRow>(sb.rpc("crew_hours", { p_barn: book.barnId, p_from: first, p_through: last, p_tz: tz }));
  const people = new Map<string, HourRow[]>();
  for (const h of r.rows) { const key = h.crew_id ?? h.name; people.set(key, [...(people.get(key) ?? []), h]); }
  return { tz, today, first, last, before: addDays(first, -1), after: last < today ? [addDays(last, n.crewpay_run_days), today].sort()[0] : null, people: [...people.entries()], failed: r.state !== "ok" };
}
