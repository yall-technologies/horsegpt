import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { liveNumbers } from "@core/policy/live";
import type { Book } from "@features/money";
import { LIST } from "../config/limits";
import { COLS, type Run, type RunLine } from "./rows";

export type NamedLine = RunLine & { money_crew: { name: string } | null };
/** The pay run asked for, or the open one, with a line for each person, and the ones already paid. */
export async function loadRun(book: Book, asked: string | undefined) {
  const [{ sb }, tz, n] = await Promise.all([db(), getTz(), liveNumbers(["crewpay_run_days", "crewpay_shown"] as const)]);
  const mine = sb.from("crew_runs").select(COLS.run);
  const runs = await loadRows<Run>((book.barnId ? mine.eq("barn_id", book.barnId) : mine.is("barn_id", null).eq("created_by", book.ownerId)).order("through_on", { ascending: false }).limit(n.crewpay_shown));
  const open = runs.rows.find((r) => r.status !== "paid"), run = isUuid(asked) ? runs.rows.find((r) => r.id === asked) : open;
  const lines = run ? await loadRows<NamedLine>(sb.from("crew_run_lines").select(`${COLS.line},money_crew(name)`).eq("run_id", run.id).limit(LIST.lines)) : { rows: [], state: "ok" as const };
  const today = todayIn(tz), paid = runs.rows.filter((r) => r.status === "paid");
  const from = paid[0] && paid[0].through_on < today ? addDays(paid[0].through_on, 1) : addDays(today, 1 - n.crewpay_run_days);
  return { today, from, run, open, paid, lost: Boolean(asked) && !run, lines: lines.rows.sort((a, b) => (a.money_crew?.name ?? "").localeCompare(b.money_crew?.name ?? "")), failed: runs.state !== "ok" || lines.state !== "ok" };
}
